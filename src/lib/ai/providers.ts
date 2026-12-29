import { AppError } from "@/lib/errors";
import { getSystemCapabilities } from "@/lib/env";
import type { AIProviderId, ResolvedProvider, StreamOptions } from "./types";

export function resolveProvider(requested?: string | null): ResolvedProvider {
  const caps = getSystemCapabilities();
  const normalized = requested?.toLowerCase() as AIProviderId | undefined;

  if (normalized) {
    const match = caps.llm.providers.find((p) => p.id === normalized && p.configured);
    if (match) {
      return { id: match.id, model: match.model };
    }
    if (["gemini", "openai", "anthropic", "custom"].includes(normalized)) {
      throw new AppError(
        `The selected AI provider (${normalized}) is not configured. Add its API key in .env to enable it.`,
        503,
        "PROVIDER_NOT_CONFIGURED"
      );
    }
  }

  if (caps.llm.activeProvider) {
    const active = caps.llm.providers.find((p) => p.id === caps.llm.activeProvider)!;
    return { id: active.id, model: active.model };
  }

  throw new AppError(
    "No AI LLM provider is configured yet. Add GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, or CUSTOM_LLM_BASE_URL (e.g., Ollama) to your .env file and restart the server.",
    503,
    "NO_AI_PROVIDER"
  );
}

export async function* streamAIResponse(
  options: StreamOptions
): AsyncGenerator<string, { provider: AIProviderId; model: string }, unknown> {
  const resolved = resolveProvider(options.provider);
  const model = options.model || resolved.model;

  if (resolved.id === "gemini") {
    yield* streamGemini({ ...options, model });
  } else if (resolved.id === "openai") {
    yield* streamOpenAICompat({
      ...options,
      model,
      baseUrl: "https://api.openai.com/v1",
      apiKey: process.env.OPENAI_API_KEY!.trim(),
    });
  } else if (resolved.id === "anthropic") {
    yield* streamAnthropic({ ...options, model });
  } else {
    const baseUrl = process.env.CUSTOM_LLM_BASE_URL!.trim().replace(/\/$/, "");
    const apiKey = process.env.CUSTOM_LLM_API_KEY?.trim() || "ollama";
    yield* streamOpenAICompat({ ...options, model, baseUrl, apiKey });
  }

  return { provider: resolved.id, model };
}

export async function generateCompletion(
  options: Omit<StreamOptions, "signal">
): Promise<{ text: string; provider: AIProviderId; model: string }> {
  const resolved = resolveProvider(options.provider);
  let text = "";
  const gen = streamAIResponse({ ...options, provider: resolved.id, model: options.model || resolved.model });
  for await (const chunk of gen) {
    text += chunk;
  }
  return { text, provider: resolved.id, model: options.model || resolved.model };
}

async function* readSSELines(response: Response): AsyncGenerator<string> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          const data = line.slice(5).trim();
          if (data && data !== "[DONE]") {
            yield data;
          }
        }
      }
    }
    if (buffer.startsWith("data:")) {
      const data = buffer.slice(5).trim();
      if (data && data !== "[DONE]") yield data;
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamGemini(
  options: StreamOptions & { model: string }
): AsyncGenerator<string> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    options.model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const contents = options.messages
    .filter((m) => m.role !== "system")
    .map((m) => {
      const parts: Array<Record<string, unknown>> = [];
      if (m.content) {
        parts.push({ text: m.content });
      }
      if (m.images?.length) {
        for (const img of m.images) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64,
            },
          });
        }
      }
      if (parts.length === 0) parts.push({ text: " " });
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts,
      };
    });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: options.signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: options.systemPrompt }],
      },
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.6,
        maxOutputTokens: options.maxTokens ?? 4096,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[GEMINI ERROR]", res.status, body.slice(0, 400));
    throw new AppError(
      `Gemini API error (${res.status}). Verify GEMINI_API_KEY and model "${options.model}".`,
      502,
      "AI_PROVIDER_ERROR"
    );
  }

  for await (const data of readSSELines(res)) {
    try {
      const json = JSON.parse(data) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const parts = json.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part.text) yield part.text;
      }
    } catch {
      // Ignore malformed SSE chunks
    }
  }
}

async function* streamOpenAICompat(
  options: StreamOptions & { model: string; baseUrl: string; apiKey: string }
): AsyncGenerator<string> {
  const url = `${options.baseUrl}/chat/completions`;
  const messages = [
    { role: "system", content: options.systemPrompt },
    ...options.messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        if (m.images?.length && m.role === "user") {
          return {
            role: "user",
            content: [
              { type: "text", text: m.content || "Describe this image." },
              ...m.images.map((img) => ({
                type: "image_url",
                image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
              })),
            ],
          };
        }
        return { role: m.role, content: m.content };
      }),
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
    },
    signal: options.signal,
    body: JSON.stringify({
      model: options.model,
      messages,
      stream: true,
      temperature: options.temperature ?? 0.6,
      max_tokens: options.maxTokens ?? 4096,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[OPENAI-COMPAT ERROR]", res.status, body.slice(0, 400));
    throw new AppError(
      `AI provider error (${res.status}) from ${options.baseUrl}. Check API key and model "${options.model}".`,
      502,
      "AI_PROVIDER_ERROR"
    );
  }

  for await (const data of readSSELines(res)) {
    try {
      const json = JSON.parse(data) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    } catch {
      // Ignore malformed chunk
    }
  }
}

async function* streamAnthropic(
  options: StreamOptions & { model: string }
): AsyncGenerator<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY!.trim();
  const messages = options.messages
    .filter((m) => m.role !== "system")
    .map((m) => {
      if (m.images?.length && m.role === "user") {
        return {
          role: "user",
          content: [
            ...m.images.map((img) => ({
              type: "image",
              source: {
                type: "base64",
                media_type: img.mimeType,
                data: img.base64,
              },
            })),
            { type: "text", text: m.content || "Describe this image." },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: options.signal,
    body: JSON.stringify({
      model: options.model,
      system: options.systemPrompt,
      messages,
      max_tokens: options.maxTokens ?? 4096,
      temperature: options.temperature ?? 0.6,
      stream: true,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[ANTHROPIC ERROR]", res.status, body.slice(0, 400));
    throw new AppError(
      `Anthropic API error (${res.status}). Check ANTHROPIC_API_KEY and model "${options.model}".`,
      502,
      "AI_PROVIDER_ERROR"
    );
  }

  for await (const data of readSSELines(res)) {
    try {
      const json = JSON.parse(data) as {
        type?: string;
        delta?: { type?: string; text?: string };
      };
      if (json.type === "content_block_delta" && json.delta?.text) {
        yield json.delta.text;
      }
    } catch {
      // Ignore malformed chunk
    }
  }
}

