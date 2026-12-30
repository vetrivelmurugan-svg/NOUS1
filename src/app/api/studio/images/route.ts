import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertAndIncrementUsage } from "@/lib/usage";
import { enhanceImagePrompt } from "@/lib/images/enhance-prompt";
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

    // For text-to-image, rewrite any language / short request into a detailed English prompt
    let finalPrompt = body.prompt;
    let promptEnhanced = false;
    if (body.mode === "text-to-image") {
      const enhanced = await enhanceImagePrompt(body.prompt);
      if (enhanced.refused) {
        throw new AppError(
          "Sorry, I cannot generate images for this request.",
          400,
          "UNSAFE_PROMPT"
        );
      }
      finalPrompt = enhanced.prompt;
      promptEnhanced = enhanced.enhanced;
    }

    const output = await generateImageBuffer({
      prompt: finalPrompt,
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

    return NextResponse.json(
      { image: record, enhancedPrompt: promptEnhanced ? finalPrompt : undefined },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

