import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { deleteUserFile, saveUserFile } from "@/lib/storage";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new AppError("Please select an image file to upload.", 400, "MISSING_FILE");
    }

    const saved = await saveUserFile({
      userId: user.id,
      folder: "avatars",
      file,
      kind: "image",
      maxBytes: 5 * 1024 * 1024,
    });

    // Clean up prior locally stored avatar
    if (user.avatarUrl?.startsWith("/api/files/")) {
      const oldRel = user.avatarUrl.replace("/api/files/", "");
      if (oldRel.startsWith(`${user.id}/`)) {
        await deleteUserFile(oldRel);
      }
    }

    const avatarUrl = `/api/files/${saved.relativePath}`;
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl },
      select: { id: true, avatarUrl: true },
    });

    return NextResponse.json({ avatarUrl: updated.avatarUrl });
  } catch (error) {
    return handleApiError(error);
  }
}

