"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUp,
  Bookmark,
  BookOpen,
  Check,
  Code2,
  Copy,
  Edit3,
  Globe,
  GraduationCap,
  ImagePlus,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { useAuth } from "./AuthProvider";
import { useToast } from "./ToastProvider";
import { cn, safeJsonParse } from "@/lib/utils";

type ChatMode = "chat" | "learn" | "code" | "problem" | "notebook" | "search" | "shopping";

interface Citation {
  type?: "document" | "web";
  title: string;
  url?: string;
  pageNumber?: number;
  source?: string;
  publishedDate?: string;
  snippet?: string;
  retrievalMode?: "vector" | "lexical";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: Citation[];
  attachments?: Array<{ type: string; filename: string; mimeType: string }>;
  provider?: string | null;
  model?: string | null;
  createdAt?: string;
}

interface PendingImage {
  id: string;
  filename: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  previewUrl: string;
}

interface Capabilities {
  llm: {
    configured: boolean;
    activeProvider: string | null;
    providers: Array<{ id: string; name: string; configured: boolean; model: string }>;
  };
  webSearch: { configured: boolean; provider: string | null };
}

const MODES: Array<{ id: ChatMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "chat", label: "Chat", icon: Sparkles },
  { id: "learn", label: "Exam Tutor", icon: GraduationCap },
  { id: "code", label: "Code Copilot", icon: Code2 },
  { id: "search", label: "Web Research", icon: Globe },
  { id: "problem", label: "Problem Solver", icon: Lightbulb },
  { id: "shopping", label: "Product Finder", icon: ShoppingBag },
];

const STARTERS = [
  "Explain recursion simply with a real-life example and a Python solution.",
  "Enakku Operating Systems deadlock concept easy Tanglish-la explain pannunga.",
  "Create a 10-mark exam-ready answer for DBMS Normalization (1NF to BCNF).",
  "Compare two budget laptops for coding & college under ₹50,000.",
];

export function ChatWorkspace({
  initialMode = "chat",
  notebookId,
  notebookTitle,
}: {
  initialMode?: ChatMode;
  notebookId?: string;
  notebookTitle?: string;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlConvId = searchParams.get("c");

  const [mode, setMode] = useState<ChatMode>(initialMode);
  const [conversationId, setConversationId] = useState<string | null>(notebookId ? null : urlConvId);
  const [conversationTitle, setConversationTitle] = useState<string>(notebookTitle || "New Chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [enableWebSearch, setEnableWebSearch] = useState(initialMode === "search");
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/system/capabilities")
      .then((r) => r.json())
      .then((data: Capabilities) => {
        setCaps(data);
        if (data.llm.activeProvider) setSelectedProvider(data.llm.activeProvider);
      })
      .catch(() => {});
  }, []);

  const loadConversation = useCallback(
    async (id: string) => {
      setLoadingConv(true);
      setStreamError(null);
      try {
        const res = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
        if (!res.ok) {
          toast("Conversation not found.", "error");
          return;
        }
        const data = (await res.json()) as {
          conversation: {
            id: string;
            title: string;
            mode: ChatMode;
            messages: Array<{
              id: string;
              role: "user" | "assistant" | "system";
              content: string;
              citationsJson: string | null;
              attachmentsJson: string | null;
              provider: string | null;
              model: string | null;
              createdAt: string;
            }>;
          };
        };
        setConversationId(data.conversation.id);
        setConversationTitle(data.conversation.title);
        setMode(data.conversation.mode);
        setMessages(
          data.conversation.messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            citations: safeJsonParse<Citation[]>(m.citationsJson, []),
            attachments: safeJsonParse<Array<{ type: string; filename: string; mimeType: string }>>(
              m.attachmentsJson,
              []
            ),
            provider: m.provider,
            model: m.model,
            createdAt: m.createdAt,
          }))
        );
      } finally {
        setLoadingConv(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (notebookId) return;
    if (urlConvId) {
      loadConversation(urlConvId);
    } else {
      setConversationId(null);
      setConversationTitle("New Chat");
      setMessages([]);
    }
  }, [urlConvId, notebookId, loadConversation]);

  useEffect(() => {
    const resetHandler = () => {
      abortRef.current?.abort();
      setConversationId(null);
      setConversationTitle("New Chat");
      setMessages([]);
      setStreamError(null);
      setSearchNotice(null);
      setPendingImages([]);
    };
    const deletedHandler = (e: Event) => {
      const deletedId = (e as CustomEvent<string>).detail;
      if (deletedId === conversationId) {
        resetHandler();
        router.push("/app");
      }
    };
    window.addEventListener("nous:new-chat", resetHandler);
    window.addEventListener("nous:conversation-deleted", deletedHandler);
    return () => {
      window.removeEventListener("nous:new-chat", resetHandler);
      window.removeEventListener("nous:conversation-deleted", deletedHandler);
    };
  }, [conversationId, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleImagePick = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .slice(0, 4 - pendingImages.length)
      .forEach((file) => {
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          toast("Only PNG, JPEG, and WEBP images are supported.", "error");
          return;
        }
        if (file.size > 6 * 1024 * 1024) {
          toast(`${file.name} exceeds 6 MB limit.`, "error");
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          const base64 = dataUrl.split(",")[1] || "";
          setPendingImages((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
              filename: file.name,
              mimeType: file.type as "image/png" | "image/jpeg" | "image/webp",
              base64,
              previewUrl: dataUrl,
            },
          ]);
        };
        reader.readAsDataURL(file);
      });
  };

  const sendMessage = async (opts?: {
    overrideText?: string;
    editMessageId?: string;
    regenerateFromMessageId?: string;
  }) => {
    const text = (opts?.overrideText ?? input).trim();
    if (!text || streaming) return;

    setStreamError(null);
    setSearchNotice(null);
    const imagesToSend = opts?.editMessageId || opts?.regenerateFromMessageId ? [] : pendingImages;

    if (!opts?.overrideText) setInput("");
    setPendingImages([]);
    setEditingMsgId(null);

    const tempAssistantId = `temp-a-${Date.now()}`;
    const tempUserId = `temp-u-${Date.now()}`;

    setMessages((prev) => {
      if (opts?.regenerateFromMessageId) {
        const idx = prev.findIndex((m) => m.id === opts.regenerateFromMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [...kept, { id: tempAssistantId, role: "assistant", content: "" }];
      }
      if (opts?.editMessageId) {
        const idx = prev.findIndex((m) => m.id === opts.editMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...kept,
          { id: tempUserId, role: "user", content: text },
          { id: tempAssistantId, role: "assistant", content: "" },
        ];
      }
      return [
        ...prev,
        {
          id: tempUserId,
          role: "user",
          content: text,
          attachments: imagesToSend.map((i) => ({
            type: "image",
            filename: i.filename,
            mimeType: i.mimeType,
          })),
        },
        { id: tempAssistantId, role: "assistant", content: "" },
      ];
    });

    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: conversationId ?? undefined,
          message: text,
          mode,
          provider: selectedProvider || undefined,
          notebookId,
          enableWebSearch: enableWebSearch || mode === "search" || mode === "shopping",
          editMessageId: opts?.editMessageId,
          regenerateFromMessageId: opts?.regenerateFromMessageId,
          images: imagesToSend.map((img) => ({
            mimeType: img.mimeType,
            base64: img.base64,
            filename: img.filename,
          })),
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = errData.error || `Request failed (${res.status})`;
        setStreamError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let buffer = "";
      let eventName = "message";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          const lines = block.split("\n");
          let dataRaw = "";
          eventName = "message";
          for (const line of lines) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            else if (line.startsWith("data:")) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw) as Record<string, unknown>;

          if (eventName === "meta") {
            if (typeof payload.conversationId === "string") {
              setConversationId(payload.conversationId);
              if (!notebookId && !urlConvId) {
                window.history.replaceState(null, "", `/app?c=${payload.conversationId}`);
              }
            }
            if (typeof payload.searchNotice === "string") {
              setSearchNotice(payload.searchNotice);
            }
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id === tempUserId && typeof payload.userMessageId === "string") {
                  return { ...m, id: payload.userMessageId };
                }
                if (m.id === tempAssistantId) {
                  return {
                    ...m,
                    provider: typeof payload.provider === "string" ? payload.provider : null,
                    model: typeof payload.model === "string" ? payload.model : null,
                    citations: Array.isArray(payload.citations)
                      ? (payload.citations as Citation[])
                      : [],
                  };
                }
                return m;
              })
            );
            window.dispatchEvent(new CustomEvent("nous:conversations-changed"));
          } else if (eventName === "token" && typeof payload.text === "string") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: m.content + (payload.text as string) }
                  : m
              )
            );
          } else if (eventName === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId && typeof payload.messageId === "string"
                  ? { ...m, id: payload.messageId }
                  : m
              )
            );
          } else if (eventName === "error" && typeof payload.message === "string") {
            setStreamError(payload.message);
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setStreamError("Connection interrupted while streaming response.");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      window.dispatchEvent(new CustomEvent("nous:conversations-changed"));
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
  };

  const copyMessage = async (msg: ChatMessage) => {
    await navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const saveToLibrary = async (msg: ChatMessage) => {
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: mode === "learn" ? "learning" : mode === "search" ? "research" : "answer",
        title: msg.content.slice(0, 72).replace(/[#*\n]/g, " ").trim() || "Saved AI Answer",
        content: msg.content,
        category: mode,
        tags: [mode],
      }),
    });
    if (res.ok) toast("Saved to your personal Library.", "success");
    else toast("Could not save item.", "error");
  };

  const renameConversation = async () => {
    if (!conversationId) return;
    const next = window.prompt("Rename conversation:", conversationTitle);
    if (!next || !next.trim()) return;
    const res = await fetch(`/api/conversations/${conversationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: next.trim() }),
    });
    if (res.ok) {
      setConversationTitle(next.trim());
      window.dispatchEvent(new CustomEvent("nous:conversations-changed"));
    }
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      toast("Voice dictation is not supported in this browser. Try Chrome or Edge.", "error");
      return;
    }

    const rec = new SR();
    rec.lang =
      user.preferredLanguage === "ta"
        ? "ta-IN"
        : user.preferredLanguage === "hi"
          ? "hi-IN"
          : "en-IN";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const transcript = last?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      toast("Microphone error. Check browser permissions.", "error");
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const toggleSpeak = (msg: ChatMessage) => {
    if (!("speechSynthesis" in window)) {
      toast("Text-to-speech is not supported in this browser.", "error");
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content.replace(/[#*`]/g, ""));
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Top workspace header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/80 px-4 py-3 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {notebookId && <BookOpen className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />}
          <button
            type="button"
            onClick={renameConversation}
            disabled={!conversationId}
            className="truncate text-sm font-semibold tracking-tight disabled:cursor-default"
            title={conversationId ? "Click to rename" : undefined}
          >
            {conversationTitle}
          </button>
          {notebookId && (
            <span className="rounded-full border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              RAG Grounded
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {caps?.llm.configured ? (
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              className="input-field rounded-lg px-2.5 py-1.5 text-xs"
              aria-label="Select AI provider"
            >
              {caps.llm.providers
                .filter((p) => p.configured)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.model})
                  </option>
                ))}
            </select>
          ) : (
            <Link
              href="/app/tools"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text)]"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              No LLM key configured
            </Link>
          )}
        </div>
      </div>

      {/* Mode chips (hidden inside notebook RAG chat) */}
      {!notebookId && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border)] px-4 py-2 sm:px-6">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (m.id === "search" || m.id === "shopping") setEnableWebSearch(true);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {caps && !caps.llm.configured && (
            <div className="mb-6 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 text-sm">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text)]" />
                <div>
                  <p className="font-medium">Connect an AI provider to start chatting</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    NOUS never uses fake hardcoded AI replies. Add{" "}
                    <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">GEMINI_API_KEY</code>,{" "}
                    <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">OPENAI_API_KEY</code>,{" "}
                    <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">ANTHROPIC_API_KEY</code>, or{" "}
                    <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">CUSTOM_LLM_BASE_URL</code> (e.g. Ollama local)
                    in your <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">.env</code> file and restart.
                  </p>
                  <Link
                    href="/app/tools"
                    className="mt-2.5 inline-block text-xs font-medium underline underline-offset-4"
                  >
                    Open AI Tools &amp; Integrations status →
                  </Link>
                </div>
              </div>
            </div>
          )}

          {loadingConv ? (
            <div className="space-y-4 py-8">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)]"
                />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center sm:py-20">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {notebookId
                  ? `Ask anything inside ${notebookTitle || "your notebook"}`
                  : `How can I help, ${user.name.split(" ")[0]}?`}
              </h1>
              <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                {notebookId
                  ? "Answers are grounded in your uploaded documents with page-level source citations."
                  : "Ask in English, Tamil, Tanglish, Hindi, Malayalam, Telugu, or Kannada. Upload images or switch modes anytime."}
              </p>

              {!notebookId && (
                <div className="mt-8 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => setInput(starter)}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 text-left text-xs leading-relaxed text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const isLastAssistant = !isUser && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "animate-fade-up flex flex-col",
                      isUser ? "items-end" : "items-start"
                    )}
                  >
                    {isUser ? (
                      <div className="max-w-[88%] rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 text-sm leading-relaxed sm:max-w-[78%]">
                        {editingMsgId === msg.id ? (
                          <div className="space-y-2">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="input-field w-full p-2 text-sm"
                              rows={3}
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="btn-secondary rounded-lg px-2.5 py-1 text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  sendMessage({
                                    overrideText: editingText,
                                    editMessageId: msg.id,
                                  })
                                }
                                className="btn-primary rounded-lg px-2.5 py-1 text-xs"
                              >
                                Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="mb-2 flex flex-wrap gap-1.5">
                                {msg.attachments.map((att, i) => (
                                  <span
                                    key={i}
                                    className="rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                  >
                                    {att.filename}
                                  </span>
                                ))}
                              </div>
                            )}
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                            <div className="mt-1.5 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingText(msg.content);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                              >
                                <Edit3 className="h-3 w-3" /> Edit
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="w-full">
                        <div className="mb-1.5 flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          <span className="font-semibold text-[var(--text)]">NOUS</span>
                          {msg.provider && (
                            <span>
                              {msg.provider}
                              {msg.model ? ` · ${msg.model}` : ""}
                            </span>
                          )}
                        </div>

                        {msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : streaming && isLastAssistant ? (
                          <div className="flex items-center gap-1.5 py-2">
                            <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
                            <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
                            <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
                          </div>
                        ) : null}

                        {/* Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                              Sources &amp; Citations
                            </div>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {msg.citations.slice(0, 6).map((c, i) => (
                                <div
                                  key={i}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                                >
                                  {c.url ? (
                                    <a
                                      href={c.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium underline-offset-2 hover:underline"
                                    >
                                      {c.title}
                                    </a>
                                  ) : (
                                    <div className="font-medium">
                                      {c.title}
                                      {c.pageNumber ? ` · p. ${c.pageNumber}` : ""}
                                    </div>
                                  )}
                                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                    {c.source || c.retrievalMode || "document"}
                                    {c.publishedDate ? ` · ${c.publishedDate}` : ""}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Actions */}
                        {msg.content && !(streaming && isLastAssistant) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[11px] text-[var(--text-muted)]">
                            <button
                              type="button"
                              onClick={() => copyMessage(msg)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedId === msg.id ? "Copied" : "Copy"}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSpeak(msg)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
                            >
                              {speakingId === msg.id ? (
                                <VolumeX className="h-3.5 w-3.5" />
                              ) : (
                                <Volume2 className="h-3.5 w-3.5" />
                              )}
                              {speakingId === msg.id ? "Stop audio" : "Listen"}
                            </button>
                            <button
                              type="button"
                              onClick={() => saveToLibrary(msg)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
                            >
                              <Bookmark className="h-3.5 w-3.5" />
                              Save
                            </button>
                            {idx > 0 && messages[idx - 1]?.role === "user" && (
                              <button
                                type="button"
                                onClick={() =>
                                  sendMessage({
                                    overrideText: messages[idx - 1].content,
                                    regenerateFromMessageId: msg.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Regenerate
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {searchNotice && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  {searchNotice}
                </div>
              )}

              {streamError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                  {streamError}
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {pendingImages.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative h-16 w-16 overflow-hidden rounded-xl border border-[var(--border)]"
                >
                  <img src={img.previewUrl} alt={img.filename} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPendingImages((prev) => prev.filter((p) => p.id !== img.id))}
                    className="absolute right-1 top-1 rounded-full bg-black/75 p-0.5 text-white"
                    aria-label="Remove image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--input-bg)] p-2.5 transition focus-within:border-[var(--text-secondary)]">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                notebookId
                  ? "Ask a question about your uploaded documents…"
                  : "Message NOUS in any language (Enter to send, Shift+Enter for newline)…"
              }
              rows={2}
              className="w-full resize-none bg-transparent px-1.5 text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
            />

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => handleImagePick(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image for vision / OCR"
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={listening ? "Stop voice input" : "Voice dictation"}
                  className={cn(
                    "rounded-lg p-1.5 transition",
                    listening
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                  )}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setEnableWebSearch((v) => !v)}
                  title="Toggle real-time web search"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition",
                    enableWebSearch
                      ? "bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                  )}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </div>

              {streaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={!input.trim()}
                  className="btn-primary inline-flex h-8 w-8 items-center justify-center rounded-xl disabled:opacity-40"
                  aria-label="Send message"
                >
                  {streaming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
            NOUS can make mistakes. Verify important exam answers, prices, and critical decisions.
          </p>
        </div>
      </div>
    </div>
  );
}

