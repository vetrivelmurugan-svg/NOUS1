import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

const createSchema = z.object({
  type: z
    .enum(["note", "answer", "prompt", "conversation", "document", "image", "research", "learning"])
    .default("note"),
  title: z.string().trim().min(1, "Title is required.").max(180),
  content: z.string().trim().min(1, "Content is required.").max(50000),
  folder: z.string().trim().max(60).default("General"),
  category: z.string().trim().max(60).default("General"),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
  sourceRefId: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() || "";
    const type = url.searchParams.get("type") || "";
    const folder = url.searchParams.get("folder") || "";

    const where: Record<string, unknown> = { userId: user.id };
    if (type && type !== "all") where.type = type;
    if (folder && folder !== "all") where.folder = folder;
    if (q) {
      where.OR = [
        { title: { contains: q } },
        { content: { contains: q } },
        { tagsJson: { contains: q } },
        { category: { contains: q } },
      ];
    }

    const items = await prisma.libraryItem.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createSchema.parse(await req.json());

    const item = await prisma.libraryItem.create({
      data: {
        userId: user.id,
        type: body.type,
        title: body.title,
        content: body.content,
        folder: body.folder,
        category: body.category,
        tagsJson: JSON.stringify(body.tags),
        sourceRefId: body.sourceRefId || null,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

