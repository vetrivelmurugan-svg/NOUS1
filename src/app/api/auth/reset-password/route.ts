import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { consumeVerificationToken } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { AppError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().min(10, "Reset token is required."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
});

export async function POST(req: Request) {
  try {
    enforceRateLimit(`reset:${getClientIp(req)}`, 10, 15 * 60 * 1000);
    const raw = await req.json().catch(() => {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    });
    const body = schema.parse(raw);

    const consumed = await consumeVerificationToken(body.token, "PASSWORD_RESET");
    if (!consumed) {
      throw new AppError("Invalid or expired password reset link.", 400, "INVALID_TOKEN");
    }

    await prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash: hashPassword(body.password) },
    });

    // Revoke existing sessions after password reset
    await prisma.session.deleteMany({ where: { userId: consumed.userId } });

    return NextResponse.json({ ok: true, message: "Password updated. You can now sign in." });
  } catch (error) {
    return handleApiError(error);
  }
}

