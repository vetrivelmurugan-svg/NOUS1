import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

const createSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z
    .enum(["chat", "learn", "code", "problem", "notebook", "search", "shopping"])
    .optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || "";
    const filter = url.searchParams.get("filter") || "active"; // active | pinned | saved | archived | all

    const where: Record<string, unknown> = { userId: user.id };
    if (filter === "active") where.archived = false;
    else if (filter === "pinned") {
      where.pinned = true;
      where.archived = false;
    } else if (filter === "saved") {
      where.saved = true;
    } else if (filter === "archived") {
      where.archived = true;
    }

    if (q) {
      where.OR = [
        { title: { contains: q } },
        { messages: { some: { content: { contains: q } } } },
      ];
    }

    const conversations = await prisma.conversation.findMany({
      where,
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
      take: 100,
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
        _count: { select: { messages: true } },
      },
    });

    return NextResponse.json({ conversations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createSchema.parse(await req.json().catch(() => ({})));

    const conversation = await prisma.conversation.create({
      data: {
        userId: user.id,
        title: body.title || "New Chat",
        mode: body.mode || "chat",
        provider: body.provider || null,
        model: body.model || null,
      },
    });

    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

