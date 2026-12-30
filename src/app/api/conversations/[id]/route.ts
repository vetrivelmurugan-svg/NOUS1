import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  saved: z.boolean().optional(),
  folder: z.string().trim().max(60).nullable().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const url = new URL(req.url);
    const limitRaw = Number(url.searchParams.get("limit") || 40);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 100) : 40;
    const before = url.searchParams.get("before");
    const beforeDate = before ? new Date(before) : null;
    const validBefore = beforeDate && !Number.isNaN(beforeDate.getTime()) ? beforeDate : null;

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId: user.id },
      select: {
        id: true,
        title: true,
        mode: true,
        provider: true,
        model: true,
        pinned: true,
        archived: true,
        saved: true,
        folder: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!conversation) {
      throw new AppError("Conversation not found.", 404, "NOT_FOUND");
    }

    const msgRows = await prisma.message.findMany({
      where: {
        conversationId: id,
        userId: user.id,
        ...(validBefore ? { createdAt: { lt: validBefore } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      select: {
        id: true,
        role: true,
        content: true,
        attachmentsJson: true,
        citationsJson: true,
        provider: true,
        model: true,
        tokenCount: true,
        createdAt: true,
      },
    });

    const hasMoreMessages = msgRows.length > limit;
    const pageMessages = (hasMoreMessages ? msgRows.slice(0, limit) : msgRows).reverse();
    const nextBefore =
      hasMoreMessages && pageMessages.length > 0
        ? pageMessages[0].createdAt.toISOString()
        : null;

    return NextResponse.json({
      conversation: { ...conversation, messages: pageMessages },
      hasMoreMessages,
      nextBefore,
    });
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
    const data = patchSchema.parse(await req.json());

    const existing = await prisma.conversation.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Conversation not found.", 404, "NOT_FOUND");
    }

    const conversation = await prisma.conversation.update({
      where: { id },
      data,
    });

    return NextResponse.json({ conversation });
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

    const existing = await prisma.conversation.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Conversation not found.", 404, "NOT_FOUND");
    }

    await prisma.conversation.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

