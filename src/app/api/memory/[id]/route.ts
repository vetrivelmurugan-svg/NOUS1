import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

const patchSchema = z.object({
  value: z.string().trim().min(1).max(500).optional(),
  category: z
    .enum(["language", "learning", "style", "coding", "project", "preference"])
    .optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const existing = await prisma.memoryEntry.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw new AppError("Memory entry not found.", 404, "NOT_FOUND");

    const memory = await prisma.memoryEntry.update({ where: { id }, data: body });
    return NextResponse.json({ memory });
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

    const existing = await prisma.memoryEntry.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) throw new AppError("Memory entry not found.", 404, "NOT_FOUND");

    await prisma.memoryEntry.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

