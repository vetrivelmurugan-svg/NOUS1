import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { getPlanLimits } from "@/lib/usage";

const createSchema = z.object({
  title: z.string().trim().min(1, "Notebook title is required.").max(120),
  description: z.string().trim().max(500).optional(),
  subject: z.string().trim().max(80).optional(),
  examPattern: z.string().trim().max(1500).optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const notebooks = await prisma.notebook.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { documents: true, chunks: true } },
      },
    });
    return NextResponse.json({ notebooks });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = createSchema.parse(await req.json());

    const limits = getPlanLimits(user.plan);
    const count = await prisma.notebook.count({ where: { userId: user.id } });
    if (count >= limits.maxNotebooks) {
      throw new AppError(
        `Notebook limit reached for your ${limits.name} plan (${limits.maxNotebooks}).`,
        429,
        "PLAN_LIMIT_REACHED"
      );
    }

    const notebook = await prisma.notebook.create({
      data: {
        userId: user.id,
        title: body.title,
        description: body.description || null,
        subject: body.subject || null,
        examPattern: body.examPattern || null,
      },
      include: { _count: { select: { documents: true, chunks: true } } },
    });

    return NextResponse.json({ notebook }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

