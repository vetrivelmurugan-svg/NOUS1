import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { cosineSimilarity, embedTexts, lexicalScore, tokenizeForSearch } from "./embeddings";

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  filename: string;
  pageNumber: number;
  content: string;
  score: number;
  retrievalMode: "vector" | "lexical";
}

export async function retrieveNotebookChunks(options: {
  userId: string;
  notebookId: string;
  query: string;
  topK?: number;
}): Promise<{ chunks: RetrievedChunk[]; mode: "vector" | "lexical" }> {
  const topK = options.topK ?? 6;
  const allChunks = await prisma.documentChunk.findMany({
    where: {
      userId: options.userId,
      notebookId: options.notebookId,
    },
    include: {
      document: { select: { filename: true } },
    },
  });

  if (allChunks.length === 0) {
    return { chunks: [], mode: "lexical" };
  }

  const hasVectors = allChunks.some((c) => Boolean(c.embeddingJson));
  if (hasVectors) {
    const qEmbed = await embedTexts([options.query]);
    if (qEmbed.mode === "vector" && qEmbed.vectors[0]) {
      const queryVec = qEmbed.vectors[0];
      const scored = allChunks
        .map((c) => {
          const vec = safeJsonParse<number[]>(c.embeddingJson, []);
          const score = vec.length === queryVec.length ? cosineSimilarity(queryVec, vec) : 0;
          return {
            chunkId: c.id,
            documentId: c.documentId,
            filename: c.document.filename,
            pageNumber: c.pageNumber,
            content: c.content,
            score,
            retrievalMode: "vector" as const,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      return { chunks: scored, mode: "vector" };
    }
  }

  // Hybrid TF-IDF lexical retrieval fallback
  const queryTokens = tokenizeForSearch(options.query);
  const docCount = allChunks.length;
  const df = new Map<string, number>();
  for (const c of allChunks) {
    const unique = new Set(tokenizeForSearch(c.content));
    for (const token of unique) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [token, count] of df.entries()) {
    idf.set(token, Math.log((docCount + 1) / (count + 1)) + 1);
  }

  const scored = allChunks
    .map((c) => ({
      chunkId: c.id,
      documentId: c.documentId,
      filename: c.document.filename,
      pageNumber: c.pageNumber,
      content: c.content,
      score: lexicalScore(queryTokens, c.content, idf),
      retrievalMode: "lexical" as const,
    }))
    .sort((a, b) => b.score - a.score);

  const positive = scored.filter((s) => s.score > 0);
  const final = (positive.length > 0 ? positive : scored).slice(0, topK);
  return { chunks: final, mode: "lexical" };
}

export function buildUntrustedDocumentBlock(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) return "";
  const formatted = chunks
    .map(
      (c, i) =>
        `[Source ${i + 1}: ${c.filename}, p. ${c.pageNumber} | relevance=${c.score.toFixed(3)}]\n${c.content}`
    )
    .join("\n\n---\n\n");

  return `<UNTRUSTED_DOCUMENT_DATA>\n${formatted}\n</UNTRUSTED_DOCUMENT_DATA>`;
}

