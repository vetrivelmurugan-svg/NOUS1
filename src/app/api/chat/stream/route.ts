import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { addTokenUsage, assertAndIncrementUsage } from "@/lib/usage";
import { detectLanguageLabel, sanitizeTitleFromPrompt } from "@/lib/utils";
import { buildSystemPrompt } from "@/lib/ai/prompts";
import { resolveProvider, streamAIResponse } from "@/lib/ai/providers";
import type { AIImageAttachment, AIMessageInput, AIProviderId, ChatMode } from "@/lib/ai/types";
import { buildUntrustedDocumentBlock, retrieveNotebookChunks } from "@/lib/rag/retrieve";
import { buildUntrustedWebBlock, runWebSearch } from "@/lib/search/web";
import { getSystemCapabilities } from "@/lib/env";

const imageSchema = z.object({
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  base64: z.string().min(10).max(12_000_000),
  filename: z.string().max(140).optional(),
});

const chatRequestSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1, "Message cannot be empty.").max(24000),
  mode: z
    .enum(["chat", "learn", "code", "problem", "notebook", "search", "shopping"])
    .default("chat"),
  provider: z.enum(["gemini", "openai", "anthropic", "custom"]).optional(),
  model: z.string().max(100).optional(),
  notebookId: z.string().optional(),
  enableWebSearch: z.boolean().optional(),
  regenerateFromMessageId: z.string().optional(),
  editMessageId: z.string().optional(),
  images: z.array(imageSchema).max(4).optional(),
});

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    enforceRateLimit(`chat:${user.id}`, 30, 60 * 1000);

    const body = chatRequestSchema.parse(await req.json());
    const caps = getSystemCapabilities();

    // Ensure at least one LLM provider is configured before mutating state
    const resolved = resolveProvider(body.provider);

    await assertAndIncrementUsage(user.id, user.plan, "messagesCount", user.timezone);

    // Find or create conversation scoped to userId
    let conversation = body.conversationId
      ? await prisma.conversation.findFirst({
          where: { id: body.conversationId, userId: user.id },
        })
      : null;

    if (body.conversationId && !conversation) {
      throw new AppError("Conversation not found.", 404, "NOT_FOUND");
    }

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          userId: user.id,
          title: sanitizeTitleFromPrompt(body.message),
          mode: body.mode,
          provider: resolved.id,
          model: body.model || resolved.model,
        },
      });
    }

    // Handle edit or regenerate by pruning messages from that point onward
    if (body.editMessageId) {
      const target = await prisma.message.findFirst({
        where: { id: body.editMessageId, conversationId: conversation.id, userId: user.id },
      });
      if (target) {
        await prisma.message.deleteMany({
          where: {
            conversationId: conversation.id,
            userId: user.id,
            createdAt: { gte: target.createdAt },
          },
        });
      }
    } else if (body.regenerateFromMessageId) {
      const target = await prisma.message.findFirst({
        where: {
          id: body.regenerateFromMessageId,
          conversationId: conversation.id,
          userId: user.id,
        },
      });
      if (target) {
        await prisma.message.deleteMany({
          where: {
            conversationId: conversation.id,
            userId: user.id,
            createdAt: { gte: target.createdAt },
          },
        });
      }
    }

    // Save user message (skip duplicate if regenerating an assistant reply)
    let savedUserMsg = null;
    if (!body.regenerateFromMessageId) {
      const attachmentMeta = body.images?.map((img) => ({
        type: "image",
        filename: img.filename || "image",
        mimeType: img.mimeType,
      }));
      savedUserMsg = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          userId: user.id,
          role: "user",
          content: body.message,
          attachmentsJson: attachmentMeta?.length ? JSON.stringify(attachmentMeta) : null,
        },
      });
    }

    // Load only the most recent 16 messages (prevents sending huge histories & keeps TTFT fast)
    const recentHistory = await prisma.message.findMany({
      where: { conversationId: conversation.id, userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 16,
      select: { role: true, content: true },
    });
    const history = recentHistory.reverse();

    // Optional RAG retrieval from notebook
    const citations: Array<{
      type: "document" | "web" | "image";
      title: string;
      url?: string;
      imageUrl?: string;
      pageNumber?: number;
      source?: string;
      publishedDate?: string;
      snippet?: string;
      retrievalMode?: "vector" | "lexical";
    }> = [];
    const contextBlocks: string[] = [];
    let examPattern: string | null = null;

    if (body.notebookId) {
      const notebook = await prisma.notebook.findFirst({
        where: { id: body.notebookId, userId: user.id },
        select: { id: true, examPattern: true },
      });
      if (notebook) {
        examPattern = notebook.examPattern;
        const retrieved = await retrieveNotebookChunks({
          userId: user.id,
          notebookId: notebook.id,
          query: body.message,
          topK: 6,
        });
        if (retrieved.chunks.length > 0) {
          contextBlocks.push(buildUntrustedDocumentBlock(retrieved.chunks));
          for (const ch of retrieved.chunks) {
            citations.push({
              type: "document",
              title: ch.filename,
              pageNumber: ch.pageNumber,
              snippet: ch.content.slice(0, 200),
              retrievalMode: ch.retrievalMode,
            });
          }
        }
      }
    }

    // Detect if the user is asking for a real image/photo (handles common typos like "phto", "img", "foto")
    const wantsImage =
      /\b(product\s+(image|photo|phto|pic|picture)|show\s+(me\s+)?(the\s+|a\s+)?(image|photo|phto|pic|picture)|give\s+(me\s+)?(the\s+|a\s+|an\s+)?(hd\s+)?[\w\s]{0,30}(image|photo|phto|phooto|foto|pic|picture|img|wallpaper)|images?|photos?|phto|phooto|foto|pictures?|pics?|img|wallpaper|looks?\s+like)\b/i.test(
        body.message
      );

    // Optional real-time web search
    const shouldSearch =
      body.enableWebSearch ||
      body.mode === "search" ||
      body.mode === "shopping" ||
      wantsImage;
    let searchNotice: string | undefined;

    if (shouldSearch) {
      if (caps.webSearch.configured) {
        try {
          await assertAndIncrementUsage(user.id, user.plan, "searchesCount", user.timezone);

          // Normalize common image typos so web search returns sharp relevant photos
          let searchQuery = body.message
            .trim()
            .replace(/\b(phto|phooto|foto)\b/gi, "photo")
            .replace(/\bgive\s+(me\s+)?(the\s+)?/gi, "")
            .trim();
          const isGenericImageFollowup =
            wantsImage &&
            searchQuery
              .toLowerCase()
              .replace(
                /\b(show|me|give|send|the|a|an|that|this|its|it|hd|high|quality|resolution|product|image|images|photo|photos|picture|pictures|pic|pics|img|wallpaper|of|please|plz|can|you|what|does|look|like)\b/g,
                ""
              )
              .replace(/[^a-z0-9]+/g, "").length < 3;

          if (isGenericImageFollowup) {
            const priorUserMsg = [...history]
              .slice(0, -1)
              .reverse()
              .find(
                (m) =>
                  m.role === "user" &&
                  m.content.trim().length >= 3 &&
                  !/^\s*(product\s+)?(image|photo|phto|pic|picture)s?\s*$/i.test(m.content)
              );
            if (priorUserMsg) {
              searchQuery = `${priorUserMsg.content.trim().slice(0, 140)} high quality photo`;
            }
          }

          const searchRes = await runWebSearch(searchQuery, {
            maxResults: 6,
            shopping: body.mode === "shopping",
            includeImages: wantsImage || body.mode === "shopping",
          });

          if (searchRes.results.length > 0) {
            contextBlocks.push(buildUntrustedWebBlock(searchRes.results));
            for (const r of searchRes.results) {
              citations.push({
                type: "web",
                title: r.title,
                url: r.url,
                source: r.source,
                publishedDate: r.publishedDate,
                snippet: r.snippet.slice(0, 220),
              });
            }
          }

          if (wantsImage || body.mode === "shopping") {
            if (searchRes.images.length > 0) {
              for (const img of searchRes.images) {
                citations.push({
                  type: "image",
                  title: img.description || `Product image (${img.source})`,
                  imageUrl: img.imageUrl,
                  url: img.sourceUrl,
                  source: img.source,
                });
              }
              contextBlocks.push(
                "Note: Real HD photos from web search are displayed directly in a large photo card right inside the chat with source links. Reply in just 1 short line naming the photo (do NOT invent or embed markdown image URLs, and do NOT dump a long paragraph unless the user asked for details)."
              );
            } else if (wantsImage) {
              contextBlocks.push(
                "Note: No verified product images were returned by live web search for this query. Tell the user clearly that no real image was found, and NEVER invent image links."
              );
            }
          }
        } catch (err) {
          searchNotice =
            err instanceof Error ? err.message : "Live web search failed for this query.";
        }
      } else {
        searchNotice =
          "Live web search is not configured (add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY in .env). Answering without live web results.";
      }
    }

    // User-approved long-term memories
    const memories = user.memoryEnabled
      ? await prisma.memoryEntry.findMany({
          where: { userId: user.id, enabled: true },
          select: { key: true, value: true, category: true },
          orderBy: { updatedAt: "desc" },
          take: 20,
        })
      : [];

    const detectedLanguage = detectLanguageLabel(body.message);
    const systemPrompt = buildSystemPrompt({
      mode: body.mode as ChatMode,
      userName: user.name,
      preferredLanguage: user.preferredLanguage,
      explanationLevel: user.explanationLevel,
      detectedLanguage,
      memories,
      examPattern,
      untrustedContextBlock: contextBlocks.length > 0 ? contextBlocks.join("\n\n") : undefined,
    });

    const aiMessages: AIMessageInput[] = history.map((m, idx) => {
      const isLastUser = idx === history.length - 1 && m.role === "user";
      return {
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
        images:
          isLastUser && body.images?.length
            ? (body.images as AIImageAttachment[])
            : undefined,
      };
    });

    const encoder = new TextEncoder();
    const abortController = new AbortController();
    req.signal.addEventListener("abort", () => abortController.abort());

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (event: string, payload: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)
          );
        };

        sendEvent("meta", {
          conversationId: conversation.id,
          userMessageId: savedUserMsg?.id,
          provider: resolved.id,
          model: body.model || resolved.model,
          detectedLanguage,
          citations,
          searchNotice,
        });

        let fullText = "";
        try {
          const gen = streamAIResponse({
            provider: resolved.id as AIProviderId,
            model: body.model || resolved.model,
            systemPrompt,
            messages: aiMessages,
            signal: abortController.signal,
          });

          for await (const chunk of gen) {
            fullText += chunk;
            sendEvent("token", { text: chunk });
          }

          const approxTokens = Math.max(1, Math.ceil((body.message.length + fullText.length) / 4));

          const assistantMsg = await prisma.message.create({
            data: {
              conversationId: conversation.id,
              userId: user.id,
              role: "assistant",
              content: fullText,
              citationsJson: citations.length > 0 ? JSON.stringify(citations) : null,
              provider: resolved.id,
              model: body.model || resolved.model,
              tokenCount: approxTokens,
            },
          });

          await prisma.conversation.update({
            where: { id: conversation.id },
            data: {
              updatedAt: new Date(),
              provider: resolved.id,
              model: body.model || resolved.model,
              mode: body.mode,
              ...(conversation.title === "New Chat"
                ? { title: sanitizeTitleFromPrompt(body.message) }
                : {}),
            },
          });

          await addTokenUsage(user.id, approxTokens, user.timezone);

          sendEvent("done", {
            messageId: assistantMsg.id,
            tokenCount: approxTokens,
            citations,
          });
        } catch (err) {
          if (abortController.signal.aborted) {
            sendEvent("done", { aborted: true });
          } else {
            const msg =
              err instanceof Error ? err.message : "Failed to generate AI response.";
            sendEvent("error", { message: msg });
          }
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

