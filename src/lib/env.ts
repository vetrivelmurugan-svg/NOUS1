export interface SystemCapabilities {
  llm: {
    configured: boolean;
    activeProvider: "gemini" | "openai" | "anthropic" | "custom" | null;
    providers: Array<{
      id: "gemini" | "openai" | "anthropic" | "custom";
      name: string;
      configured: boolean;
      model: string;
      supportsVision: boolean;
      supportsEmbeddings: boolean;
      supportsImages: boolean;
    }>;
  };
  embeddings: {
    configured: boolean;
    provider: "gemini" | "openai" | "lexical";
    model: string;
  };
  imageGen: {
    configured: boolean;
    provider: "openai" | "gemini" | null;
    model: string | null;
  };
  webSearch: {
    configured: boolean;
    provider: "tavily" | "brave" | "serper" | null;
  };
  googleOAuth: {
    configured: boolean;
  };
  email: {
    configured: boolean;
    provider: "resend" | null;
  };
  billing: {
    configured: boolean;
    provider: "stripe" | null;
  };
}

export function getAppUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getSystemCapabilities(): SystemCapabilities {
  const geminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropicKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const customUrl = Boolean(process.env.CUSTOM_LLM_BASE_URL?.trim());

  const providers: SystemCapabilities["llm"]["providers"] = [
    {
      id: "gemini",
      name: "Google Gemini",
      configured: geminiKey,
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      supportsVision: true,
      supportsEmbeddings: true,
      supportsImages: true,
    },
    {
      id: "openai",
      name: "OpenAI",
      configured: openaiKey,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      supportsVision: true,
      supportsEmbeddings: true,
      supportsImages: true,
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      configured: anthropicKey,
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
      supportsVision: true,
      supportsEmbeddings: false,
      supportsImages: false,
    },
    {
      id: "custom",
      name: "OpenAI-Compatible (Ollama / Groq / OpenRouter)",
      configured: customUrl,
      model: process.env.CUSTOM_LLM_MODEL || "llama3.1",
      supportsVision: false,
      supportsEmbeddings: false,
      supportsImages: false,
    },
  ];

  const preferred = (process.env.DEFAULT_AI_PROVIDER || "auto").toLowerCase();
  let activeProvider: SystemCapabilities["llm"]["activeProvider"] = null;
  if (preferred !== "auto") {
    const match = providers.find((p) => p.id === preferred && p.configured);
    if (match) activeProvider = match.id;
  }
  if (!activeProvider) {
    const first = providers.find((p) => p.configured);
    if (first) activeProvider = first.id;
  }

  const embeddings = geminiKey
    ? {
        configured: true,
        provider: "gemini" as const,
        model: process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004",
      }
    : openaiKey
      ? {
          configured: true,
          provider: "openai" as const,
          model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
        }
      : {
          configured: false,
          provider: "lexical" as const,
          model: "local-tfidf-hybrid",
        };

  const imageGen = openaiKey
    ? {
        configured: true,
        provider: "openai" as const,
        model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
      }
    : geminiKey
      ? {
          configured: true,
          provider: "gemini" as const,
          model: process.env.GEMINI_IMAGE_MODEL || "imagen-3.0-generate-002",
        }
      : {
          configured: false,
          provider: null,
          model: null,
        };

  const webSearch = process.env.TAVILY_API_KEY?.trim()
    ? { configured: true, provider: "tavily" as const }
    : process.env.BRAVE_SEARCH_API_KEY?.trim()
      ? { configured: true, provider: "brave" as const }
      : process.env.SERPER_API_KEY?.trim()
        ? { configured: true, provider: "serper" as const }
        : { configured: false, provider: null };

  const googleOAuth = {
    configured: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
    ),
  };

  const email = {
    configured: Boolean(process.env.RESEND_API_KEY?.trim()),
    provider: process.env.RESEND_API_KEY?.trim() ? ("resend" as const) : null,
  };

  const billing = {
    configured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    provider: process.env.STRIPE_SECRET_KEY?.trim() ? ("stripe" as const) : null,
  };

  return {
    llm: {
      configured: activeProvider !== null,
      activeProvider,
      providers,
    },
    embeddings,
    imageGen,
    webSearch,
    googleOAuth,
    email,
    billing,
  };
}

