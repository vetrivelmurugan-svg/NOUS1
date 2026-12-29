import { NextResponse } from "next/server";
import fs from "fs/promises";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { contentTypeFromPath, resolveSafeStoragePath } from "@/lib/storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const user = await requireUser();
    const { path: segments } = await context.params;
    if (!segments || segments.length < 2) {
      throw new AppError("File not found.", 404, "NOT_FOUND");
    }

    // Strict per-user isolation: first segment MUST match authenticated user.id
    if (segments[0] !== user.id) {
      throw new AppError("Access denied.", 403, "FORBIDDEN");
    }

    const relativePath = segments.join("/");
    const fullPath = resolveSafeStoragePath(relativePath);
    const data = await fs.readFile(fullPath).catch(() => null);
    if (!data) {
      throw new AppError("File not found.", 404, "NOT_FOUND");
    }

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentTypeFromPath(fullPath),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

