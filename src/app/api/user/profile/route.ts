import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { isValidTimeZone } from "@/lib/utils";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  preferredLanguage: z.string().trim().min(2).max(32).optional(),
  explanationLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  theme: z.enum(["dark", "light"]).optional(),
  memoryEnabled: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const data = updateSchema.parse(await req.json());

    const safeTz =
      data.timezone && isValidTimeZone(data.timezone) ? data.timezone : undefined;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: data.name,
        timezone: safeTz,
        timeFormat: data.timeFormat,
        preferredLanguage: data.preferredLanguage,
        explanationLevel: data.explanationLevel,
        theme: data.theme,
        memoryEnabled: data.memoryEnabled,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        emailVerifiedAt: true,
        plan: true,
        timezone: true,
        timeFormat: true,
        preferredLanguage: true,
        explanationLevel: true,
        theme: true,
        memoryEnabled: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

