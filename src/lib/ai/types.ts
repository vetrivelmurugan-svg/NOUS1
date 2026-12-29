export type AIProviderId = "gemini" | "openai" | "anthropic" | "custom";

export type ChatMode =
  | "chat"
  | "learn"
  | "code"
  | "problem"
  | "notebook"
  | "search"
  | "shopping";

export interface AIImageAttachment {
  mimeType: string;
  base64: string;
  filename?: string;
}

export interface AIMessageInput {
  role: "user" | "assistant" | "system";
  content: string;
  images?: AIImageAttachment[];
}

export interface StreamOptions {
  provider?: AIProviderId;
  model?: string;
  systemPrompt: string;
  messages: AIMessageInput[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface ResolvedProvider {
  id: AIProviderId;
  model: string;
}

