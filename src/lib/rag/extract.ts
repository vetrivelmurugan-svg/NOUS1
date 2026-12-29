import JSZip from "jszip";
import mammoth from "mammoth";

export interface ExtractedDocument {
  text: string;
  pageCount: number;
  pages: Array<{ pageNumber: number; text: string }>;
}

function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
  filename: string
): Promise<ExtractedDocument> {
  const lowerName = filename.toLowerCase();

  if (mimeType === "application/pdf" || lowerName.endsWith(".pdf")) {
    // Dynamic import avoids build-time test fixture load issues in pdf-parse
    const pdfParse = (await import("pdf-parse")).default;
    const pages: Array<{ pageNumber: number; text: string }> = [];
    let currentPage = 0;

    const data = await pdfParse(buffer, {
      pagerender: async (pageData: { getTextContent: () => Promise<{ items: Array<{ str?: string }> }> }) => {
        currentPage += 1;
        const content = await pageData.getTextContent();
        const text = cleanText(content.items.map((item) => item.str || "").join(" "));
        pages.push({ pageNumber: currentPage, text });
        return text;
      },
    });

    const fullText = cleanText(data.text || pages.map((p) => p.text).join("\n\n"));
    return {
      text: fullText,
      pageCount: Math.max(1, data.numpages || pages.length),
      pages: pages.length > 0 ? pages : [{ pageNumber: 1, text: fullText }],
    };
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    const result = await mammoth.extractRawText({ buffer });
    const fullText = cleanText(result.value || "");
    // Approximate pages (~3000 chars each)
    const pages = splitApproxPages(fullText, 3000);
    return { text: fullText, pageCount: pages.length, pages };
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
    lowerName.endsWith(".pptx")
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });

    const pages: Array<{ pageNumber: number; text: string }> = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.files[slideFiles[i]].async("text");
      const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
        decodeXmlEntities(m[1])
      );
      const slideText = cleanText(matches.join(" "));
      if (slideText) {
        pages.push({ pageNumber: i + 1, text: slideText });
      }
    }

    const fullText = pages.map((p) => `[Slide ${p.pageNumber}]\n${p.text}`).join("\n\n");
    return {
      text: fullText,
      pageCount: Math.max(1, slideFiles.length),
      pages: pages.length > 0 ? pages : [{ pageNumber: 1, text: fullText }],
    };
  }

  if (
    mimeType.startsWith("text/") ||
    mimeType === "application/json" ||
    /\.(txt|md|csv|json|log)$/i.test(lowerName)
  ) {
    const fullText = cleanText(buffer.toString("utf-8"));
    const pages = splitApproxPages(fullText, 3000);
    return { text: fullText, pageCount: pages.length, pages };
  }

  if (mimeType.startsWith("image/")) {
    return {
      text: `[Uploaded image source: ${filename}. Attach this image in Vision / Studio or configure an LLM with vision support to run OCR and diagram analysis.]`,
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          text: `[Uploaded image source: ${filename}. Visual OCR requires a vision-capable AI provider.]`,
        },
      ],
    };
  }

  return {
    text: "",
    pageCount: 1,
    pages: [{ pageNumber: 1, text: "" }],
  };
}

function splitApproxPages(text: string, charsPerPage: number): Array<{ pageNumber: number; text: string }> {
  if (!text) return [{ pageNumber: 1, text: "" }];
  const pages: Array<{ pageNumber: number; text: string }> = [];
  for (let i = 0; i < text.length; i += charsPerPage) {
    pages.push({
      pageNumber: pages.length + 1,
      text: text.slice(i, i + charsPerPage).trim(),
    });
  }
  return pages;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

