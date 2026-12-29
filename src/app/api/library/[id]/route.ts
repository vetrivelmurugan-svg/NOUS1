import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  content: z.string().trim().min(1).max(50000).optional(),
  folder: z.string().trim().max(60).optional(),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const existing = await prisma.libraryItem.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw new AppError("Library item not found.", 404, "NOT_FOUND");

    const item = await prisma.libraryItem.update({
      where: { id },
      data: {
        title: body.title,
        content: body.content,
        folder: body.folder,
        category: body.category,
        tagsJson: body.tags ? JSON.stringify(body.tags) : undefined,
      },
    });

    return NextResponse.json({ item });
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

    const existing = await prisma.libraryItem.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw new AppError("Library item not found.", 404, "NOT_FOUND");

    await prisma.libraryItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

