import { AppError } from "@/lib/errors";

export interface ImageGenRequest {
  prompt: string;
  aspectRatio: "1:1" | "16:9" | "9:16" | "4:3" | "3:4";
  sourceImageBase64?: string;
  sourceImageMime?: string;
}

export interface ImageGenOutput {
  buffer: Buffer;
  ext: string;
  provider: "openai" | "gemini";
  model: string;
}

function openAISizeForRatio(ratio: ImageGenRequest["aspectRatio"], model: string): string {
  if (model.includes("dall-e-3")) {
    if (ratio === "16:9" || ratio === "4:3") return "1792x1024";
    if (ratio === "9:16" || ratio === "3:4") return "1024x1792";
    return "1024x1024";
  }
  // gpt-image-1 supported sizes
  if (ratio === "16:9" || ratio === "4:3") return "1536x1024";
  if (ratio === "9:16" || ratio === "3:4") return "1024x1536";
  return "1024x1024";
}

export async function generateImageBuffer(req: ImageGenRequest): Promise<ImageGenOutput> {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
    const size = openAISizeForRatio(req.aspectRatio, model);

    // If source image supplied, use edits endpoint for gpt-image-1
    if (req.sourceImageBase64 && model.includes("gpt-image")) {
      const form = new FormData();
      form.append("model", model);
      form.append("prompt", req.prompt);
      form.append("size", size);
      const srcBuf = Buffer.from(req.sourceImageBase64, "base64");
      form.append(
        "image",
        new Blob([srcBuf], { type: req.sourceImageMime || "image/png" }),
        "source.png"
      );

      const res = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: form,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        console.error("[OPENAI IMAGE EDIT ERROR]", res.status, body.slice(0, 400));
        throw new AppError(
          `Image editing failed (${res.status}). Check OPENAI_API_KEY and image model permissions.`,
          502,
          "IMAGE_GEN_ERROR"
        );
      }

      const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const item = data.data?.[0];
      if (item?.b64_json) {
        return { buffer: Buffer.from(item.b64_json, "base64"), ext: ".png", provider: "openai", model };
      }
      if (item?.url) {
        const imgRes = await fetch(item.url);
        return { buffer: Buffer.from(await imgRes.arrayBuffer()), ext: ".png", provider: "openai", model };
      }
      throw new AppError("OpenAI returned no image data.", 502, "IMAGE_GEN_ERROR");
    }

    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt: req.prompt,
        n: 1,
        size,
        ...(model.includes("dall-e") ? { response_format: "b64_json" } : {}),
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[OPENAI IMAGE ERROR]", res.status, body.slice(0, 400));
      throw new AppError(
        `Image generation failed (${res.status}). Verify OPENAI_API_KEY and "${model}".`,
        502,
        "IMAGE_GEN_ERROR"
      );
    }

    const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
    const item = data.data?.[0];
    if (item?.b64_json) {
      return { buffer: Buffer.from(item.b64_json, "base64"), ext: ".png", provider: "openai", model };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      return { buffer: Buffer.from(await imgRes.arrayBuffer()), ext: ".png", provider: "openai", model };
    }
    throw new AppError("OpenAI returned no image data.", 502, "IMAGE_GEN_ERROR");
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const model = process.env.GEMINI_IMAGE_MODEL || "imagen-3.0-generate-002";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:predict?key=${encodeURIComponent(geminiKey)}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt: req.prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: req.aspectRatio,
        },
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[GEMINI IMAGEN ERROR]", res.status, body.slice(0, 400));
      throw new AppError(
        `Gemini Imagen request failed (${res.status}). Ensure Imagen API access is enabled for GEMINI_API_KEY.`,
        502,
        "IMAGE_GEN_ERROR"
      );
    }

    const data = (await res.json()) as {
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
    };
    const b64 = data.predictions?.[0]?.bytesBase64Encoded;
    if (!b64) {
      throw new AppError("Gemini Imagen returned no image output.", 502, "IMAGE_GEN_ERROR");
    }
    return { buffer: Buffer.from(b64, "base64"), ext: ".png", provider: "gemini", model };
  }

  throw new AppError(
    "No image generation provider is configured. Add OPENAI_API_KEY or GEMINI_API_KEY (with Imagen access) in your .env file.",
    503,
    "IMAGE_PROVIDER_NOT_CONFIGURED"
  );
}

