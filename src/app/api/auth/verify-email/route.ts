import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { consumeVerificationToken } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";

const schema = z.object({
  token: z.string().min(10),
});

export async function POST(req: Request) {
  try {
    const { token } = schema.parse(await req.json());
    const consumed = await consumeVerificationToken(token, "EMAIL_VERIFY");
    if (!consumed) {
      throw new AppError("Verification link is invalid or has expired.", 400, "INVALID_TOKEN");
    }

    await prisma.user.update({
      where: { id: consumed.userId },
      data: { emailVerifiedAt: new Date() },
    });

    return NextResponse.json({ ok: true, message: "Email verified successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}

