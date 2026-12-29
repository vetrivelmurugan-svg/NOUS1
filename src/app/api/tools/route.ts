import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getSystemCapabilities } from "@/lib/env";
import { handleApiError } from "@/lib/errors";

const toggleSchema = z.object({
  pluginId: z.string().min(1).max(60),
  enabled: z.boolean(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const caps = getSystemCapabilities();
    const prefs = await prisma.pluginConfig.findMany({
      where: { userId: user.id },
    });
    const prefMap = new Map(prefs.map((p) => [p.pluginId, p.enabled]));

    const plugins = [
      {
        id: "llm_engine",
        name: "Multi-Provider LLM Engine",
        category: "Core AI",
        description: "Streaming conversations across Gemini, OpenAI, Anthropic Claude, or local Ollama/OpenAI-compatible APIs.",
        status: caps.llm.configured ? "connected" : "not_configured",
        activeDetail: caps.llm.activeProvider
          ? `Active: ${caps.llm.activeProvider}`
          : "Requires GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, or CUSTOM_LLM_BASE_URL",
        permissions: "Sends conversation prompts & enabled user memory to selected provider.",
        envKeys: ["GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "CUSTOM_LLM_BASE_URL"],
        enabled: prefMap.get("llm_engine") ?? true,
      },
      {
        id: "web_search",
        name: "Real-Time Web Search",
        category: "Research",
        description: "Live internet search with verified citations & dates (Tavily, Brave, or Serper).",
        status: caps.webSearch.configured ? "connected" : "not_configured",
        activeDetail: caps.webSearch.provider
          ? `Provider: ${caps.webSearch.provider}`
          : "Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY",
        permissions: "Sends user search query to configured search provider.",
        envKeys: ["TAVILY_API_KEY", "BRAVE_SEARCH_API_KEY", "SERPER_API_KEY"],
        enabled: prefMap.get("web_search") ?? true,
      },
      {
        id: "rag_documents",
        name: "NotebookLM Document RAG",
        category: "Learning & Research",
        description: "Extracts PDF, DOCX, PPTX, and TXT files into searchable chunks with source citations.",
        status: caps.embeddings.configured ? "connected" : "partial",
        activeDetail: caps.embeddings.configured
          ? `Vector embeddings: ${caps.embeddings.provider} (${caps.embeddings.model})`
          : "Hybrid lexical TF-IDF active locally (add GEMINI_API_KEY or OPENAI_API_KEY for vector embeddings)",
        permissions: "Reads only documents uploaded by the authenticated user.",
        envKeys: ["GEMINI_API_KEY", "OPENAI_API_KEY"],
        enabled: prefMap.get("rag_documents") ?? true,
      },
      {
        id: "image_studio",
        name: "Image Generation & Editing",
        category: "Multimodal",
        description: "Text-to-image and image editing using OpenAI gpt-image-1 / dall-e-3 or Gemini Imagen.",
        status: caps.imageGen.configured ? "connected" : "not_configured",
        activeDetail: caps.imageGen.provider
          ? `Provider: ${caps.imageGen.provider} (${caps.imageGen.model})`
          : "Add OPENAI_API_KEY or GEMINI_API_KEY with Imagen access",
        permissions: "Stores generated images in your private user storage folder.",
        envKeys: ["OPENAI_API_KEY", "GEMINI_API_KEY"],
        enabled: prefMap.get("image_studio") ?? true,
      },
      {
        id: "voice_speech",
        name: "Voice Input & Speech Output",
        category: "Multimodal",
        description: "Real-time microphone dictation (Speech-to-Text) and audio playback (Text-to-Speech) using browser Web Speech APIs.",
        status: "browser_native",
        activeDetail: "Available directly in supported browsers (Chrome, Edge, Safari) with zero API key needed.",
        permissions: "Uses microphone only when you click the mic button.",
        envKeys: [],
        enabled: prefMap.get("voice_speech") ?? true,
      },
      {
        id: "google_oauth",
        name: "Google Sign-In (OAuth 2.0)",
        category: "Identity",
        description: "One-click Google authentication linked to isolated user accounts.",
        status: caps.googleOAuth.configured ? "connected" : "not_configured",
        activeDetail: caps.googleOAuth.configured
          ? "Configured via GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET"
          : "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET",
        permissions: "Reads basic email, name, and profile image from Google.",
        envKeys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
        enabled: prefMap.get("google_oauth") ?? true,
      },
      {
        id: "email_delivery",
        name: "Email Verification & Reset (Resend)",
        category: "Notifications",
        description: "Sends real verification and password reset emails through Resend.",
        status: caps.email.configured ? "connected" : "not_configured",
        activeDetail: caps.email.configured
          ? "Connected via Resend"
          : "Add RESEND_API_KEY (dev mode logs links to server console)",
        permissions: "Sends transactional account emails to your registered address.",
        envKeys: ["RESEND_API_KEY", "EMAIL_FROM"],
        enabled: prefMap.get("email_delivery") ?? true,
      },
      {
        id: "stripe_billing",
        name: "Stripe Subscriptions",
        category: "Billing",
        description: "Handles Pro and Premium plan upgrades via Stripe Checkout.",
        status: caps.billing.configured ? "connected" : "not_configured",
        activeDetail: caps.billing.configured
          ? "Stripe API key configured"
          : "Add STRIPE_SECRET_KEY, STRIPE_PRO_PRICE_ID, STRIPE_PREMIUM_PRICE_ID",
        permissions: "No card data touches NOUS servers.",
        envKeys: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
        enabled: prefMap.get("stripe_billing") ?? true,
      },
      {
        id: "code_sandbox",
        name: "Sandboxed Code Execution",
        category: "Developer",
        description: "Remote isolated container execution (intentionally disabled on host server for security).",
        status: "not_configured",
        activeDetail: "Connect a dedicated external sandbox API (e.g., E2B / Judge0) before enabling execution.",
        permissions: "Never runs untrusted code on the production host.",
        envKeys: [],
        enabled: false,
      },
    ];

    return NextResponse.json({ plugins, capabilities: caps });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = toggleSchema.parse(await req.json());

    const config = await prisma.pluginConfig.upsert({
      where: { userId_pluginId: { userId: user.id, pluginId: body.pluginId } },
      create: { userId: user.id, pluginId: body.pluginId, enabled: body.enabled },
      update: { enabled: body.enabled },
    });

    return NextResponse.json({ config });
  } catch (error) {
    return handleApiError(error);
  }
}

