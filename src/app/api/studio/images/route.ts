import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertAndIncrementUsage } from "@/lib/usage";
import { generateImageBuffer } from "@/lib/images/generate";
import { saveUserBuffer } from "@/lib/storage";

const generateSchema = z.object({
  prompt: z.string().trim().min(3, "Describe the image you want to create.").max(2000),
  mode: z.enum(["text-to-image", "image-to-image", "edit"]).default("text-to-image"),
  aspectRatio: z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]).default("1:1"),
  sourceImageBase64: z.string().optional(),
  sourceImageMime: z.string().optional(),
});

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireUser();
    const images = await prisma.generatedImage.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return NextResponse.json({ images });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    enforceRateLimit(`image:${user.id}`, 10, 60 * 1000);
    const body = generateSchema.parse(await req.json());

    await assertAndIncrementUsage(user.id, user.plan, "imagesCount", user.timezone);

    const output = await generateImageBuffer({
      prompt: body.prompt,
      aspectRatio: body.aspectRatio,
      sourceImageBase64: body.sourceImageBase64,
      sourceImageMime: body.sourceImageMime,
    });

    const relPath = await saveUserBuffer({
      userId: user.id,
      folder: "generated",
      buffer: output.buffer,
      ext: output.ext,
    });

    const record = await prisma.generatedImage.create({
      data: {
        userId: user.id,
        prompt: body.prompt,
        mode: body.mode,
        aspectRatio: body.aspectRatio,
        provider: output.provider,
        model: output.model,
        imagePath: `/api/files/${relPath}`,
        status: "COMPLETED",
      },
    });

    return NextResponse.json({ image: record }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

