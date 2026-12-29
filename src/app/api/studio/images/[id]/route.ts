import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { deleteUserFile } from "@/lib/storage";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;

    const record = await prisma.generatedImage.findFirst({
      where: { id, userId: user.id },
    });
    if (!record) throw new AppError("Image not found.", 404, "NOT_FOUND");

    if (record.imagePath?.startsWith("/api/files/")) {
      const rel = record.imagePath.replace("/api/files/", "");
      if (rel.startsWith(`${user.id}/`)) {
        await deleteUserFile(rel);
      }
    }

    await prisma.generatedImage.delete({ where: { id: record.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

