import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buildResetUrl, createVerificationToken, sendAuthEmail } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
});

export async function POST(req: Request) {
  try {
    enforceRateLimit(`forgot:${getClientIp(req)}`, 8, 15 * 60 * 1000);
    const raw = await req.json().catch(() => {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    });
    const { email } = schema.parse(raw);

    const emailConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    const user = await prisma.user.findUnique({ where: { email } });
    let delivered = false;
    let notice: string | undefined;

    if (user) {
      const token = await createVerificationToken(user.id, "PASSWORD_RESET", 30);
      const resetUrl = buildResetUrl(token);
      const res = await sendAuthEmail({
        to: user.email,
        subject: "Reset your NOUS password",
        html: `<p>Reset your NOUS password using this link (expires in 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        devLink: resetUrl,
      });
      delivered = res.delivered;
      notice = res.devNotice;
    }

    if (!emailConfigured) {
      return NextResponse.json(
        {
          ok: true,
          emailDelivered: false,
          message:
            "Email delivery is not configured on this server, so no reset email was sent.",
          notice:
            "Configure RESEND_API_KEY and EMAIL_FROM in .env to send real reset emails. In local development, if this account exists, a reset link was written to the server console.",
        },
        { status: 200 }
      );
    }

    // Always return neutral confirmation to prevent email enumeration
    return NextResponse.json({
      ok: true,
      emailDelivered: delivered || !user,
      message: "If an account exists for that email, a password reset link has been sent.",
      notice,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

