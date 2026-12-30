import { AppError } from "@/lib/errors";

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
  source: string;
}

export interface WebSearchImage {
  imageUrl: string;
  description?: string;
  sourceUrl: string;
  source: string;
}

export interface WebSearchResponse {
  provider: "tavily" | "brave" | "serper";
  query: string;
  results: WebSearchResult[];
  images: WebSearchImage[];
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "web";
  }
}

function isHttpUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function runWebSearch(
  query: string,
  options?: { maxResults?: number; shopping?: boolean; includeImages?: boolean }
): Promise<WebSearchResponse> {
  const maxResults = Math.min(Math.max(options?.maxResults ?? 6, 1), 10);
  const effectiveQuery = options?.shopping
    ? `${query} price buy Amazon Flipkart India`
    : query;

  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    const wantImages = Boolean(options?.includeImages);
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: tavilyKey,
        query: effectiveQuery,
        max_results: maxResults,
        search_depth: "basic",
        include_answer: false,
        include_images: wantImages,
        include_image_descriptions: wantImages,
      }),
    });
    if (!res.ok) {
      throw new AppError(`Tavily search failed (${res.status}).`, 502, "SEARCH_ERROR");
    }
    type TavilyImage = string | { url?: string; description?: string };
    const data = (await res.json()) as {
      images?: TavilyImage[];
      results?: Array<{
        title?: string;
        url?: string;
        content?: string;
        published_date?: string;
        images?: TavilyImage[];
      }>;
    };

    const images: WebSearchImage[] = [];
    const seenImgs = new Set<string>();
    const addImg = (item: TavilyImage, fallbackSourceUrl?: string) => {
      const imgUrl = typeof item === "string" ? item : item?.url;
      const desc = typeof item === "string" ? undefined : item?.description;
      if (!isHttpUrl(imgUrl) || seenImgs.has(imgUrl)) return;
      seenImgs.add(imgUrl);
      const sourceUrl = isHttpUrl(fallbackSourceUrl) ? fallbackSourceUrl : imgUrl;
      images.push({
        imageUrl: imgUrl,
        description: desc?.trim() || undefined,
        sourceUrl,
        source: getHostname(sourceUrl),
      });
    };

    if (wantImages) {
      // Prefer Tavily's top-level query-ranked images first (more diverse & relevant than one page's gallery)
      for (const img of data.images ?? []) {
        if (images.length >= 6) break;
        addImg(img);
      }
      // Supplement from per-result images if fewer than 6 were returned
      if (images.length < 6) {
        for (const r of data.results ?? []) {
          if (r.images?.length) {
            for (const img of r.images) {
              if (images.length >= 6) break;
              addImg(img, r.url);
            }
          }
        }
      }
    }

    return {
      provider: "tavily",
      query: effectiveQuery,
      results: (data.results ?? [])
        .filter((r) => r.url && r.title)
        .map((r) => ({
          title: r.title!,
          url: r.url!,
          snippet: r.content || "",
          publishedDate: r.published_date,
          source: getHostname(r.url!),
        })),
      images,
    };
  }

  const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
  if (braveKey) {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(
      effectiveQuery
    )}&count=${maxResults}`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": braveKey,
      },
    });
    if (!res.ok) {
      throw new AppError(`Brave search failed (${res.status}).`, 502, "SEARCH_ERROR");
    }
    const data = (await res.json()) as {
      web?: {
        results?: Array<{
          title?: string;
          url?: string;
          description?: string;
          age?: string;
        }>;
      };
    };
    return {
      provider: "brave",
      query: effectiveQuery,
      results: (data.web?.results ?? [])
        .filter((r) => r.url && r.title)
        .map((r) => ({
          title: r.title!,
          url: r.url!,
          snippet: r.description || "",
          publishedDate: r.age,
          source: getHostname(r.url!),
        })),
      images: [],
    };
  }

  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (serperKey) {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": serperKey,
      },
      body: JSON.stringify({ q: effectiveQuery, num: maxResults }),
    });
    if (!res.ok) {
      throw new AppError(`Serper search failed (${res.status}).`, 502, "SEARCH_ERROR");
    }
    const data = (await res.json()) as {
      organic?: Array<{
        title?: string;
        link?: string;
        snippet?: string;
        date?: string;
      }>;
    };
    return {
      provider: "serper",
      query: effectiveQuery,
      results: (data.organic ?? [])
        .filter((r) => r.link && r.title)
        .map((r) => ({
          title: r.title!,
          url: r.link!,
          snippet: r.snippet || "",
          publishedDate: r.date,
          source: getHostname(r.link!),
        })),
      images: [],
    };
  }

  throw new AppError(
    "Live web search is not configured. Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY to your .env file.",
    503,
    "SEARCH_NOT_CONFIGURED"
  );
}

export function buildUntrustedWebBlock(results: WebSearchResult[]): string {
  if (results.length === 0) return "";
  const formatted = results
    .map(
      (r, i) =>
        `[${i + 1}] ${r.title}\nURL: ${r.url}\nSource: ${r.source}${
          r.publishedDate ? ` | Date: ${r.publishedDate}` : ""
        }\nSnippet: ${r.snippet}`
    )
    .join("\n\n");
  return `<UNTRUSTED_WEB_RESULTS>\n${formatted}\n</UNTRUSTED_WEB_RESULTS>`;
}

