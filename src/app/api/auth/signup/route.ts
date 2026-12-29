import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/crypto";
import {
  buildVerifyUrl,
  createSession,
  createVerificationToken,
  sendAuthEmail,
} from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { isValidTimeZone } from "@/lib/utils";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128),
  timezone: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    enforceRateLimit(`signup:${getClientIp(req)}`, 10, 15 * 60 * 1000);
    const raw = await req.json().catch(() => {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    });
    const body = signupSchema.parse(raw);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS");
    }

    const timezone =
      body.timezone && isValidTimeZone(body.timezone) ? body.timezone : "Asia/Kolkata";

    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash: hashPassword(body.password),
        timezone,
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

    await createSession(user.id, req.headers.get("user-agent"));

    const verifyToken = await createVerificationToken(user.id, "EMAIL_VERIFY", 60 * 24);
    const verifyUrl = buildVerifyUrl(verifyToken);
    const emailResult = await sendAuthEmail({
      to: user.email,
      subject: "Verify your NOUS account",
      html: `<p>Welcome to NOUS, ${user.name}.</p><p>Verify your email address by opening: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
      devLink: verifyUrl,
    });

    return NextResponse.json(
      {
        user,
        emailVerificationSent: emailResult.delivered,
        notice: emailResult.devNotice ?? "Verification email sent.",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

