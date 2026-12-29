import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

const upsertSchema = z.object({
  key: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(500),
  category: z
    .enum(["language", "learning", "style", "coding", "project", "preference"])
    .default("preference"),
  enabled: z.boolean().default(true),
});

export async function GET() {
  try {
    const user = await requireUser();
    const memories = await prisma.memoryEntry.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ memories });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = upsertSchema.parse(await req.json());

    const memory = await prisma.memoryEntry.upsert({
      where: { userId_key: { userId: user.id, key: body.key } },
      create: {
        userId: user.id,
        key: body.key,
        value: body.value,
        category: body.category,
        enabled: body.enabled,
      },
      update: {
        value: body.value,
        category: body.category,
        enabled: body.enabled,
      },
    });

    return NextResponse.json({ memory }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

