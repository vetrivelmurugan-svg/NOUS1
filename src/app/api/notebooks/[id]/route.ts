import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { deleteUserFile } from "@/lib/storage";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  subject: z.string().trim().max(80).nullable().optional(),
  examPattern: z.string().trim().max(1500).nullable().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const notebook = await prisma.notebook.findFirst({
      where: { id, userId: user.id },
      include: {
        documents: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            filename: true,
            mimeType: true,
            sizeBytes: true,
            pageCount: true,
            status: true,
            errorMessage: true,
            summary: true,
            embeddingMode: true,
            createdAt: true,
            _count: { select: { chunks: true } },
          },
        },
        _count: { select: { documents: true, chunks: true } },
      },
    });

    if (!notebook) throw new AppError("Notebook not found.", 404, "NOT_FOUND");
    return NextResponse.json({ notebook });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const existing = await prisma.notebook.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw new AppError("Notebook not found.", 404, "NOT_FOUND");

    const notebook = await prisma.notebook.update({ where: { id }, data: body });
    return NextResponse.json({ notebook });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const notebook = await prisma.notebook.findFirst({
      where: { id, userId: user.id },
      include: { documents: { select: { storagePath: true } } },
    });
    if (!notebook) throw new AppError("Notebook not found.", 404, "NOT_FOUND");

    for (const doc of notebook.documents) {
      await deleteUserFile(doc.storagePath);
    }

    await prisma.notebook.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

