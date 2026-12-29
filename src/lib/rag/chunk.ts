export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  content: string;
}

export function chunkPages(
  pages: Array<{ pageNumber: number; text: string }>,
  chunkSize = 1100,
  overlap = 180
): TextChunk[] {
  const chunks: TextChunk[] = [];
  let index = 0;

  for (const page of pages) {
    const text = page.text.replace(/\s+/g, " ").trim();
    if (!text) continue;

    if (text.length <= chunkSize) {
      chunks.push({
        chunkIndex: index++,
        pageNumber: page.pageNumber,
        content: text,
      });
      continue;
    }

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + chunkSize, text.length);
      // Prefer breaking on sentence or word boundary
      if (end < text.length) {
        const lastPeriod = text.lastIndexOf(". ", end);
        const lastSpace = text.lastIndexOf(" ", end);
        if (lastPeriod > start + chunkSize * 0.55) {
          end = lastPeriod + 1;
        } else if (lastSpace > start + chunkSize * 0.65) {
          end = lastSpace;
        }
      }

      const slice = text.slice(start, end).trim();
      if (slice.length > 20) {
        chunks.push({
          chunkIndex: index++,
          pageNumber: page.pageNumber,
          content: slice,
        });
      }

      if (end >= text.length) break;
      start = Math.max(end - overlap, start + 1);
    }
  }

  return chunks;
}

