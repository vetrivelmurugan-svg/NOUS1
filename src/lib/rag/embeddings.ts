export interface EmbeddingResult {
  vectors: number[][];
  mode: "vector" | "lexical";
  model: string;
}

export async function embedTexts(texts: string[]): Promise<EmbeddingResult> {
  if (texts.length === 0) {
    return { vectors: [], mode: "lexical", model: "local-tfidf-hybrid" };
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004";
      const vectors: number[][] = [];
      for (const text of texts) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:embedContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: `models/${model}`,
              content: { parts: [{ text: text.slice(0, 6000) }] },
            }),
          }
        );
        if (!res.ok) throw new Error(`Gemini embed status ${res.status}`);
        const data = (await res.json()) as { embedding?: { values?: number[] } };
        if (!data.embedding?.values) throw new Error("Missing embedding vector");
        vectors.push(data.embedding.values);
      }
      return { vectors, mode: "vector", model };
    } catch (err) {
      console.warn("[RAG] Gemini embedding unavailable, using lexical fallback:", err);
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const model = process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          input: texts.map((t) => t.slice(0, 6000)),
        }),
      });
      if (!res.ok) throw new Error(`OpenAI embed status ${res.status}`);
      const data = (await res.json()) as {
        data?: Array<{ embedding: number[]; index: number }>;
      };
      const sorted = (data.data ?? []).sort((a, b) => a.index - b.index);
      return { vectors: sorted.map((d) => d.embedding), mode: "vector", model };
    } catch (err) {
      console.warn("[RAG] OpenAI embedding unavailable, using lexical fallback:", err);
    }
  }

  // Honest lexical fallback when no embedding API key is configured
  return { vectors: [], mode: "lexical", model: "local-tfidf-hybrid" };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "what", "when",
  "where", "which", "who", "how", "why", "are", "was", "were", "have", "has",
  "had", "not", "but", "can", "will", "just", "about", "into", "more", "some",
  "than", "then", "them", "they", "been", "also", "very", "such", "there",
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function lexicalScore(queryTokens: string[], content: string, idf: Map<string, number>): number {
  if (queryTokens.length === 0) return 0;
  const docTokens = tokenizeForSearch(content);
  if (docTokens.length === 0) return 0;

  const freq = new Map<string, number>();
  for (const t of docTokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }

  let score = 0;
  for (const qt of queryTokens) {
    const tf = freq.get(qt) ?? 0;
    if (tf > 0) {
      const weight = idf.get(qt) ?? 1;
      score += (1 + Math.log(tf)) * weight;
    }
  }
  return score / Math.sqrt(docTokens.length + 1);
}

