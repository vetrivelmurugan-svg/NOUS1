import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { deleteUserFile } from "@/lib/storage";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  try {
    const user = await requireUser();
    const { id: notebookId, docId } = await context.params;

    const doc = await prisma.document.findFirst({
      where: { id: docId, notebookId, userId: user.id },
      select: { id: true, storagePath: true },
    });
    if (!doc) throw new AppError("Document not found.", 404, "NOT_FOUND");

    await deleteUserFile(doc.storagePath);
    await prisma.document.delete({ where: { id: doc.id } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

