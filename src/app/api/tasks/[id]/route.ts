import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  dueDate: z.string().nullable().optional(),
  timeSlot: z.enum(["MORNING", "AFTERNOON", "EVENING", "ANYTIME"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  completed: z.boolean().optional(),
  reminderAt: z.string().nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const raw = await req.json().catch(() => {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    });
    const body = patchSchema.parse(raw);

    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Task not found.", 404, "NOT_FOUND");
    }

    const task = await prisma.task.update({
      where: { id },
      data: {
        title: body.title,
        description: body.description,
        dueDate:
          body.dueDate === undefined ? undefined : body.dueDate ? new Date(body.dueDate) : null,
        timeSlot: body.timeSlot,
        priority: body.priority,
        completed: body.completed,
        completedAt:
          body.completed === undefined ? undefined : body.completed ? new Date() : null,
        reminderAt:
          body.reminderAt === undefined
            ? undefined
            : body.reminderAt
              ? new Date(body.reminderAt)
              : null,
      },
    });

    return NextResponse.json({ task });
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

    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError("Task not found.", 404, "NOT_FOUND");
    }

    await prisma.task.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

