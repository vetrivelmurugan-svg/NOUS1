import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { AppError, handleApiError } from "@/lib/errors";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "New password must be at least 8 characters.").max(128),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const { currentPassword, newPassword } = schema.parse(await req.json());

    const record = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });

    if (!record?.passwordHash) {
      throw new AppError(
        "Your account uses Google sign-in and does not have a local password yet.",
        400,
        "NO_LOCAL_PASSWORD"
      );
    }

    if (!verifyPassword(currentPassword, record.passwordHash)) {
      throw new AppError("Current password is incorrect.", 401, "INVALID_PASSWORD");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return NextResponse.json({ ok: true, message: "Password updated successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}

