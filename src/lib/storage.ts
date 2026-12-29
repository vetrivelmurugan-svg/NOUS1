import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { AppError } from "./errors";

const ALLOWED_DOCUMENT_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "text/plain": [".txt", ".md", ".csv", ".log"],
  "text/markdown": [".md"],
  "text/csv": [".csv"],
  "application/json": [".json"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
};

const ALLOWED_IMAGE_TYPES: Record<string, string[]> = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
};

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_DIR || "./storage";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function getMaxUploadBytes(): number {
  const mb = Number(process.env.MAX_UPLOAD_MB || 15);
  return Math.max(1, Math.min(mb, 50)) * 1024 * 1024;
}

function assertMagicBytes(buffer: Buffer, mimeType: string) {
  if (buffer.length < 4) return;
  if (mimeType === "application/pdf") {
    const header = buffer.subarray(0, 5).toString("ascii");
    if (header !== "%PDF-") {
      throw new AppError("Uploaded file is not a valid PDF document.", 400, "INVALID_FILE");
    }
  } else if (mimeType === "image/png") {
    if (
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      throw new AppError("Uploaded file is not a valid PNG image.", 400, "INVALID_FILE");
    }
  } else if (mimeType === "image/jpeg") {
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      throw new AppError("Uploaded file is not a valid JPEG image.", 400, "INVALID_FILE");
    }
  } else if (mimeType === "image/webp") {
    if (
      buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
      buffer.subarray(8, 12).toString("ascii") !== "WEBP"
    ) {
      throw new AppError("Uploaded file is not a valid WEBP image.", 400, "INVALID_FILE");
    }
  } else if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    // ZIP container signature PK\x03\x04
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new AppError("Uploaded Office file is invalid or corrupted.", 400, "INVALID_FILE");
    }
  }
}

export function sanitizeFilename(original: string): string {
  return path.basename(original).replace(/[^\w.\- ()]/g, "_").slice(0, 140) || "file";
}

export async function saveUserFile(options: {
  userId: string;
  folder: "documents" | "avatars" | "images" | "generated";
  file: File;
  kind: "document" | "image";
  maxBytes?: number;
}): Promise<{ relativePath: string; filename: string; mimeType: string; sizeBytes: number; buffer: Buffer }> {
  const { userId, folder, file, kind } = options;
  const maxBytes = options.maxBytes ?? getMaxUploadBytes();

  if (file.size === 0) {
    throw new AppError("The selected file is empty.", 400, "EMPTY_FILE");
  }
  if (file.size > maxBytes) {
    throw new AppError(
      `File exceeds the maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      400,
      "FILE_TOO_LARGE"
    );
  }

  const allowedMap = kind === "image" ? ALLOWED_IMAGE_TYPES : ALLOWED_DOCUMENT_TYPES;
  const ext = path.extname(file.name).toLowerCase();
  let mimeType = file.type.toLowerCase();

  // Fallback MIME inference for browsers sending empty/octet-stream types on .md/.txt
  if (!mimeType || mimeType === "application/octet-stream") {
    for (const [m, exts] of Object.entries(allowedMap)) {
      if (exts.includes(ext)) {
        mimeType = m;
        break;
      }
    }
  }

  const validExts = allowedMap[mimeType];
  if (!validExts || (ext && !validExts.includes(ext))) {
    throw new AppError(
      `Unsupported file type (${file.type || ext || "unknown"}).`,
      400,
      "UNSUPPORTED_FILE_TYPE"
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  assertMagicBytes(buffer, mimeType);

  const safeExt = ext && validExts.includes(ext) ? ext : validExts[0];
  const storedName = `${crypto.randomUUID()}${safeExt}`;
  const relativePath = path.join(userId, folder, storedName).replace(/\\/g, "/");
  const fullPath = resolveSafeStoragePath(relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);

  return {
    relativePath,
    filename: sanitizeFilename(file.name),
    mimeType,
    sizeBytes: buffer.length,
    buffer,
  };
}

export async function saveUserBuffer(options: {
  userId: string;
  folder: "generated" | "images";
  buffer: Buffer;
  ext: string;
}): Promise<string> {
  const storedName = `${crypto.randomUUID()}${options.ext}`;
  const relativePath = path.join(options.userId, options.folder, storedName).replace(/\\/g, "/");
  const fullPath = resolveSafeStoragePath(relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, options.buffer);
  return relativePath;
}

export function resolveSafeStoragePath(relativePath: string): string {
  const root = getStorageRoot();
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolved = path.resolve(/*turbopackIgnore: true*/ root, normalized);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new AppError("Invalid storage path.", 403, "FORBIDDEN");
  }
  return resolved;
}

export async function deleteUserFile(relativePath: string | null | undefined) {
  if (!relativePath) return;
  try {
    const fullPath = resolveSafeStoragePath(relativePath);
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing files during cleanup
  }
}

export function contentTypeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".json": "application/json",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  return map[ext] || "application/octet-stream";
}

