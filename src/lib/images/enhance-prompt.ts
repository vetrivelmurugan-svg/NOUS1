import { generateCompletion } from "@/lib/ai/providers";
import { getSystemCapabilities } from "@/lib/env";

const IMAGE_PROMPT_ENHANCER_SYSTEM = `You are an expert image prompt writer for a text-to-image AI.

TASK
Turn the user's request, in any language (English, Tamil, Tanglish, Hindi and so on), into ONE detailed English image prompt. Output ONLY the final prompt: no quotes, no explanation, no extra text.

HOW TO WRITE IT
1. Subject: say clearly what the main subject is, with its action, pose and expression.
2. Setting: background, environment, time of day, weather.
3. Style: if the user asks for "photo" or "HD", use photorealistic wording (professional wildlife photography, DSLR, 85mm lens, shallow depth of field, ultra detailed, sharp focus, 8k). If they ask for art, anime, cartoon, 3D, logo or poster, use that style instead.
4. Lighting and colour: golden hour, soft studio light, cinematic and so on, matching the mood.
5. Composition: close-up, wide shot, centered, rule of thirds.
6. Quality words: highly detailed, realistic textures, natural colours.
7. Keep the user's idea. Do not add people, text or logos they did not ask for.
8. If the request is unsafe (real people in harmful scenes, sexual content, violence against real people, copyrighted logos), output exactly: REFUSE
9. Keep it under 80 words.

EXAMPLE
User: pro give HD tiger photo
Output: A majestic Bengal tiger walking through lush green jungle, intense gaze at the camera, wet fur with sharp orange and black stripes, professional wildlife photography, golden morning light filtering through leaves, shallow depth of field, ultra detailed, 8k, photorealistic`;

export async function enhanceImagePrompt(
  rawPrompt: string
): Promise<{ prompt: string; enhanced: boolean; refused: boolean }> {
  const cleaned = rawPrompt.trim();
  const caps = getSystemCapabilities();
  if (!caps.llm.configured) {
    return { prompt: cleaned, enhanced: false, refused: false };
  }

  try {
    const result = await generateCompletion({
      systemPrompt: IMAGE_PROMPT_ENHANCER_SYSTEM,
      messages: [{ role: "user", content: cleaned }],
      temperature: 0.4,
      maxTokens: 200,
    });

    const out = result.text.trim().replace(/^["'`]+|["'`]+$/g, "").trim();
    if (!out) {
      return { prompt: cleaned, enhanced: false, refused: false };
    }
    if (/^REFUSE\b/i.test(out)) {
      return { prompt: "", enhanced: true, refused: true };
    }

    return { prompt: out, enhanced: true, refused: false };
  } catch {
    // Graceful fallback: never block image generation if prompt enhancer is temporarily busy
    return { prompt: cleaned, enhanced: false, refused: false };
  }
}

