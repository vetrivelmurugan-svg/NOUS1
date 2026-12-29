import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { requireUser, revokeCurrentSession } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getStorageRoot } from "@/lib/storage";

export async function DELETE() {
  try {
    const user = await requireUser();
    await revokeCurrentSession();
    await prisma.user.delete({ where: { id: user.id } });

    // Best-effort cleanup of user storage folder
    const userDir = path.resolve(getStorageRoot(), user.id);
    if (userDir.startsWith(getStorageRoot() + path.sep)) {
      await fs.rm(userDir, { recursive: true, force: true }).catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

