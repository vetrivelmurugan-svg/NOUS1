import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import { createSession } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  password: z.string().min(1, "Password is required."),
});

export async function POST(req: Request) {
  try {
    enforceRateLimit(`login:${getClientIp(req)}`, 15, 15 * 60 * 1000);
    const raw = await req.json().catch(() => {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    });
    const body = loginSchema.parse(raw);

    const user = await prisma.user.findUnique({
      where: { email: body.email },
    });

    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    }

    await createSession(user.id, req.headers.get("user-agent"));

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        emailVerifiedAt: user.emailVerifiedAt,
        plan: user.plan,
        timezone: user.timezone,
        timeFormat: user.timeFormat,
        preferredLanguage: user.preferredLanguage,
        explanationLevel: user.explanationLevel,
        theme: user.theme,
        memoryEnabled: user.memoryEnabled,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

