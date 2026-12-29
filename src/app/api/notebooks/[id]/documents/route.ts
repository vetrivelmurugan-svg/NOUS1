import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { assertAndIncrementUsage } from "@/lib/usage";
import { saveUserFile } from "@/lib/storage";
import { extractDocumentText } from "@/lib/rag/extract";
import { chunkPages } from "@/lib/rag/chunk";
import { embedTexts } from "@/lib/rag/embeddings";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id: notebookId } = await context.params;

    const notebook = await prisma.notebook.findFirst({
      where: { id: notebookId, userId: user.id },
      select: { id: true },
    });
    if (!notebook) throw new AppError("Notebook not found.", 404, "NOT_FOUND");

    await assertAndIncrementUsage(user.id, user.plan, "uploadsCount", user.timezone);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError("Please select a document file to upload.", 400, "MISSING_FILE");
    }

    const saved = await saveUserFile({
      userId: user.id,
      folder: "documents",
      file,
      kind: "document",
    });

    const doc = await prisma.document.create({
      data: {
        notebookId,
        userId: user.id,
        filename: saved.filename,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        storagePath: saved.relativePath,
        status: "PROCESSING",
      },
    });

    try {
      const extracted = await extractDocumentText(saved.buffer, saved.mimeType, saved.filename);
      const chunks = chunkPages(extracted.pages);

      // Cap embedding batch size to keep upload latency crisp
      const embedTargets = chunks.slice(0, 60).map((c) => c.content);
      const embeddingResult = await embedTexts(embedTargets);

      if (chunks.length > 0) {
        await prisma.documentChunk.createMany({
          data: chunks.map((chunk, idx) => ({
            documentId: doc.id,
            notebookId,
            userId: user.id,
            chunkIndex: chunk.chunkIndex,
            pageNumber: chunk.pageNumber,
            content: chunk.content,
            embeddingJson:
              embeddingResult.mode === "vector" && embeddingResult.vectors[idx]
                ? JSON.stringify(embeddingResult.vectors[idx])
                : null,
            embeddingModel: embeddingResult.model,
          })),
        });
      }

      const updated = await prisma.document.update({
        where: { id: doc.id },
        data: {
          pageCount: extracted.pageCount,
          extractedText: extracted.text.slice(0, 120_000),
          status: extracted.text.trim().length > 0 ? "READY" : "FAILED",
          errorMessage:
            extracted.text.trim().length > 0
              ? null
              : "No readable text could be extracted from this file (it may be a scanned PDF or unsupported binary).",
          embeddingMode: embeddingResult.mode,
        },
        include: { _count: { select: { chunks: true } } },
      });

      await prisma.notebook.update({
        where: { id: notebookId },
        data: { updatedAt: new Date() },
      });

      return NextResponse.json({ document: updated }, { status: 201 });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to parse uploaded document.";
      const failed = await prisma.document.update({
        where: { id: doc.id },
        data: { status: "FAILED", errorMessage: message },
        include: { _count: { select: { chunks: true } } },
      });
      return NextResponse.json({ document: failed }, { status: 201 });
    }
  } catch (error) {
    return handleApiError(error);
  }
}

