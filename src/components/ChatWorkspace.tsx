"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { MoodPickerCard } from "./MoodPickerCard";
import { useAuth } from "./AuthProvider";
import { useToast } from "./ToastProvider";
import { cn, safeJsonParse } from "@/lib/utils";

type ChatMode = "chat" | "learn" | "code" | "problem" | "notebook" | "search" | "shopping";

interface Citation {
  type?: "document" | "web" | "image";
  title: string;
  url?: string;
  imageUrl?: string;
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
  queued?: boolean;
  errorMessage?: string | null;
}

interface QueuedChatJob {
  text: string;
  tempUserId: string;
  tempAssistantId: string;
  editMessageId?: string;
  regenerateFromMessageId?: string;
  images: PendingImage[];
  mode: ChatMode;
  provider?: string;
  enableWebSearch: boolean;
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

function parseMoodPicker(content: string): {
  cleanContent: string;
  picker: { question: string; options: string[]; isSongPicker: boolean } | null;
} {
  // Format 1: [[options: Choice 1 | Choice 2 | Choice 3]] (preceded by short follow-up question line)
  const optionsMatch = /\[\[options:([^\]]+)\]\]/.exec(content);
  if (optionsMatch) {
    const options = optionsMatch[1]
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 5);
    const beforeRaw = content.slice(0, optionsMatch.index).trimEnd();
    const afterRaw = content.slice(optionsMatch.index + optionsMatch[0].length).trim();
    const lines = beforeRaw.split("\n");
    const lastLine = (lines[lines.length - 1] ?? "").replace(/^\*+|\*+$/g, "").trim();
    let question = "Next enna venum?";
    let cleanBefore = beforeRaw;
    if (lastLine.endsWith("?") && lastLine.length <= 140) {
      question = lastLine;
      cleanBefore = lines.slice(0, -1).join("\n").trimEnd();
    }
    const cleanContent = [cleanBefore, afterRaw].filter(Boolean).join("\n\n").trim();
    const isSongPicker = /mood|song|music|playlist|paatu/i.test(
      question + " " + options.join(" ")
    );
    if (options.length >= 2) {
      return { cleanContent, picker: { question, options, isSongPicker } };
    }
    return { cleanContent, picker: null };
  }

  // Format 2: Legacy [[mood-picker:Question|Opt1|Opt2|...]]
  const match = /\[\[mood-picker:([^\]]+)\]\]/.exec(content);
  if (!match) {
    return { cleanContent: content, picker: null };
  }
  const parts = match[1]
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean);
  const cleanContent = content.replace(match[0], "").trim();
  if (parts.length < 3) {
    return { cleanContent, picker: null };
  }
  return {
    cleanContent,
    picker: {
      question: parts[0],
      options: parts.slice(1, 6),
      isSongPicker: true,
    },
  };
}

function ChatImageGallery({ images }: { images: Citation[] }) {
  const [hiddenUrls, setHiddenUrls] = useState<Record<string, boolean>>({});
  const [activeIdx, setActiveIdx] = useState(0);

  const visible = images.filter((c) => c.imageUrl && !hiddenUrls[c.imageUrl]);
  if (visible.length === 0) return null;

  const safeIdx = Math.min(activeIdx, visible.length - 1);
  const hero = visible[safeIdx];

  return (
    <div className="mt-3 max-w-xl">
      <div className="group relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] shadow-lg">
        <a
          href={hero.imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
          title="Open full image"
        >
          <img
            src={hero.imageUrl}
            alt={hero.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() =>
              setHiddenUrls((prev) => ({
                ...prev,
                [hero.imageUrl!]: true,
              }))
            }
            className="max-h-[440px] w-full object-cover transition duration-300 group-hover:scale-[1.01]"
          />
        </a>
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-3.5 py-2.5 text-xs text-white">
          <a
            href={hero.url || hero.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate font-medium hover:underline"
          >
            {hero.source || "Source"} ↗
          </a>
          <a
            href={hero.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium backdrop-blur transition hover:bg-white/25"
          >
            Open HD
          </a>
        </div>
      </div>

      {visible.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {visible.slice(0, 6).map((c, i) => (
            <button
              key={c.imageUrl}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={cn(
                "h-14 w-14 shrink-0 overflow-hidden rounded-xl border transition",
                i === safeIdx
                  ? "border-[var(--accent)] ring-1 ring-[var(--accent)]"
                  : "border-[var(--border)] opacity-70 hover:opacity-100"
              )}
              title={c.title}
            >
              <img
                src={c.imageUrl}
                alt={c.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() =>
                  setHiddenUrls((prev) => ({
                    ...prev,
                    [c.imageUrl!]: true,
                  }))
                }
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const MessageItem = React.memo(function MessageItem({
  msg,
  isLastAssistant,
  streaming,
  isEditing,
  editingText,
  copied,
  speaking,
  prevUserContent,
  onStartEdit,
  onCancelEdit,
  onChangeEditText,
  onSubmitEdit,
  onCopy,
  onToggleSpeak,
  onSave,
  onRegenerate,
  onRetryFailed,
  onPickMood,
}: {
  msg: ChatMessage;
  isLastAssistant: boolean;
  streaming: boolean;
  isEditing: boolean;
  editingText: string;
  copied: boolean;
  speaking: boolean;
  prevUserContent: string | null;
  onStartEdit: (msg: ChatMessage) => void;
  onCancelEdit: () => void;
  onChangeEditText: (text: string) => void;
  onSubmitEdit: (msgId: string) => void;
  onCopy: (msg: ChatMessage) => void;
  onToggleSpeak: (msg: ChatMessage) => void;
  onSave: (msg: ChatMessage) => void;
  onRegenerate: (prompt: string, assistantId: string) => void;
  onRetryFailed: (prompt: string, assistantId: string) => void;
  onPickMood: (mood: string) => void;
}) {
  const isUser = msg.role === "user";
  const parsed = !isUser && msg.content ? parseMoodPicker(msg.content) : null;
  const displayContent = parsed ? parsed.cleanContent : msg.content;
  return (
    <div
      className={cn(
        "animate-fade-up flex flex-col",
        isUser ? "items-end" : "items-start"
      )}
    >
      {isUser ? (
        <div className="max-w-[88%] rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 text-[16px] leading-relaxed sm:max-w-[78%]">
          {isEditing ? (
            <div className="space-y-2">
              <textarea
                value={editingText}
                onChange={(e) => onChangeEditText(e.target.value)}
                className="input-field w-full p-2 text-sm"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="btn-secondary rounded-lg px-2.5 py-1 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitEdit(msg.id)}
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
                  onClick={() => onStartEdit(msg)}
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
          <div className="mb-1.5 flex items-center gap-2 text-[14px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--text)]">NOUS</span>
            {msg.provider && (
              <span>
                {msg.provider}
                {msg.model ? ` · ${msg.model}` : ""}
              </span>
            )}
          </div>

          {displayContent ? (
            <>
              <MarkdownRenderer content={displayContent} />
              {parsed?.picker && (
                <MoodPickerCard
                  question={parsed.picker.question}
                  options={parsed.picker.options}
                  onSuggest={onPickMood}
                  actionLabel={parsed.picker.isSongPicker ? "Suggest songs" : "Continue"}
                  showHeadphones={parsed.picker.isSongPicker}
                />
              )}
            </>
          ) : msg.errorMessage ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
              <span>{msg.errorMessage}</span>
              {prevUserContent && (
                <button
                  type="button"
                  onClick={() => onRetryFailed(prevUserContent, msg.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1 font-medium text-red-200 transition hover:bg-red-500/25"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          ) : msg.queued ? (
            <div className="py-1 text-xs italic text-[var(--text-muted)]">
              Waiting in queue…
            </div>
          ) : streaming ? (
            <div className="flex items-center gap-1.5 py-2">
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
              <span className="typing-dot h-2 w-2 rounded-full bg-[var(--text)]" />
            </div>
          ) : null}

          {msg.citations && msg.citations.some((c) => c.type === "image" && c.imageUrl) && (
            <ChatImageGallery
              images={msg.citations.filter((c) => c.type === "image" && c.imageUrl)}
            />
          )}

          {msg.citations && msg.citations.some((c) => c.type !== "image") && (
            <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Sources &amp; Citations
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {msg.citations
                  .filter((c) => c.type !== "image")
                  .slice(0, 6)
                  .map((c, i) => (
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

          {msg.content && !(streaming && isLastAssistant) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[14px] text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => onCopy(msg)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => onToggleSpeak(msg)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
              >
                {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {speaking ? "Stop audio" : "Listen"}
              </button>
              <button
                type="button"
                onClick={() => onSave(msg)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save
              </button>
              {prevUserContent && (
                <button
                  type="button"
                  onClick={() => onRegenerate(prevUserContent, msg.id)}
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
});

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
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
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
  const activeConvIdRef = useRef<string | null>(notebookId ? null : urlConvId);
  const queueRef = useRef<QueuedChatJob[]>([]);
  const processingQueueRef = useRef(false);
  const seqRef = useRef(0);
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
    async (id: string, before?: string | null) => {
      if (before) setLoadingOlder(true);
      else {
        setLoadingConv(true);
        setStreamError(null);
      }
      try {
        const qs = new URLSearchParams({ limit: "40" });
        if (before) qs.set("before", before);
        const res = await fetch(`/api/conversations/${id}?${qs.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          toast("Conversation not found.", "error");
          return;
        }
        const data = (await res.json()) as {
          hasMoreMessages?: boolean;
          nextBefore?: string | null;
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
        const mapped = data.conversation.messages.map((m) => ({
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
        }));
        setHasMoreMessages(Boolean(data.hasMoreMessages));
        setNextBefore(data.nextBefore ?? null);
        if (before) {
          setMessages((prev) => [...mapped, ...prev]);
        } else {
          activeConvIdRef.current = data.conversation.id;
          setConversationId(data.conversation.id);
          setConversationTitle(data.conversation.title);
          setMode(data.conversation.mode);
          setMessages(mapped);
        }
      } finally {
        if (before) setLoadingOlder(false);
        else setLoadingConv(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (notebookId) return;
    if (urlConvId) {
      // Do NOT reload and wipe active messages when we just created this chat ourselves
      if (urlConvId === activeConvIdRef.current) return;
      activeConvIdRef.current = urlConvId;
      queueRef.current = [];
      loadConversation(urlConvId);
    } else if (!processingQueueRef.current) {
      activeConvIdRef.current = null;
      setConversationId(null);
      setConversationTitle("New Chat");
      setMessages([]);
    }
  }, [urlConvId, notebookId, loadConversation]);

  useEffect(() => {
    const resetHandler = () => {
      queueRef.current = [];
      abortRef.current?.abort();
      activeConvIdRef.current = null;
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
    if (loadingOlder) return;
    bottomRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth" });
  }, [messages.length, streaming, loadingOlder]);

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

  const runJob = async (job: QueuedChatJob) => {
    const controller = new AbortController();
    abortRef.current = controller;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === job.tempAssistantId ? { ...m, queued: false, errorMessage: null } : m
      )
    );

    try {
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: activeConvIdRef.current ?? undefined,
          message: job.text,
          mode: job.mode,
          provider: job.provider || undefined,
          notebookId,
          enableWebSearch: job.enableWebSearch,
          editMessageId: job.editMessageId,
          regenerateFromMessageId: job.regenerateFromMessageId,
          images: job.images.map((img) => ({
            mimeType: img.mimeType,
            base64: img.base64,
            filename: img.filename,
          })),
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        const msg = errData.error || `Request failed (${res.status})`;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === job.tempAssistantId ? { ...m, queued: false, errorMessage: msg } : m
          )
        );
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
              // Update ref BEFORE replaceState so useEffect([urlConvId]) never reloads mid-stream
              activeConvIdRef.current = payload.conversationId;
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
                if (m.id === job.tempUserId && typeof payload.userMessageId === "string") {
                  return { ...m, id: payload.userMessageId };
                }
                if (m.id === job.tempAssistantId) {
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
          } else if (eventName === "token" && typeof payload.text === "string") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === job.tempAssistantId
                  ? { ...m, content: m.content + (payload.text as string) }
                  : m
              )
            );
          } else if (eventName === "done") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === job.tempAssistantId && typeof payload.messageId === "string"
                  ? { ...m, id: payload.messageId, queued: false }
                  : m
              )
            );
          } else if (eventName === "error" && typeof payload.message === "string") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === job.tempAssistantId
                  ? { ...m, queued: false, errorMessage: payload.message as string }
                  : m
              )
            );
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === job.tempAssistantId
              ? { ...m, queued: false, errorMessage: "Connection interrupted while streaming response." }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      window.dispatchEvent(new CustomEvent("nous:conversations-changed"));
    }
  };

  const drainQueue = async () => {
    if (processingQueueRef.current) return;
    processingQueueRef.current = true;
    setStreaming(true);
    try {
      while (queueRef.current.length > 0) {
        const nextJob = queueRef.current.shift()!;
        await runJob(nextJob);
      }
    } finally {
      processingQueueRef.current = false;
      setStreaming(false);
    }
  };

  const sendMessage = async (opts?: {
    overrideText?: string;
    editMessageId?: string;
    regenerateFromMessageId?: string;
    retryAssistantId?: string;
  }) => {
    const text = (opts?.overrideText ?? input).trim();
    if (!text) return;

    setStreamError(null);
    setSearchNotice(null);
    const imagesToSend =
      opts?.editMessageId || opts?.regenerateFromMessageId || opts?.retryAssistantId
        ? []
        : pendingImages;

    if (!opts?.overrideText) setInput("");
    if (imagesToSend.length > 0) setPendingImages([]);
    setEditingMsgId(null);

    const seq = ++seqRef.current;
    const isQueuedNow = processingQueueRef.current;
    const tempAssistantId = opts?.retryAssistantId ?? `temp-a-${Date.now()}-${seq}`;
    const tempUserId = `temp-u-${Date.now()}-${seq}`;

    setMessages((prev) => {
      if (opts?.retryAssistantId) {
        return prev.map((m) =>
          m.id === opts.retryAssistantId
            ? { ...m, content: "", queued: isQueuedNow, errorMessage: null }
            : m
        );
      }
      if (opts?.regenerateFromMessageId) {
        const idx = prev.findIndex((m) => m.id === opts.regenerateFromMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...kept,
          { id: tempAssistantId, role: "assistant", content: "", queued: isQueuedNow },
        ];
      }
      if (opts?.editMessageId) {
        const idx = prev.findIndex((m) => m.id === opts.editMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...kept,
          { id: tempUserId, role: "user", content: text },
          { id: tempAssistantId, role: "assistant", content: "", queued: isQueuedNow },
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
        { id: tempAssistantId, role: "assistant", content: "", queued: isQueuedNow },
      ];
    });

    queueRef.current.push({
      text,
      tempUserId,
      tempAssistantId,
      editMessageId: opts?.editMessageId,
      regenerateFromMessageId: opts?.retryAssistantId
        ? opts.retryAssistantId.startsWith("temp-")
          ? undefined
          : opts.retryAssistantId
        : opts?.regenerateFromMessageId,
      images: imagesToSend,
      mode,
      provider: selectedProvider || undefined,
      enableWebSearch: enableWebSearch || mode === "search" || mode === "shopping",
    });

    void drainQueue();
  };

  const stopStreaming = () => {
    queueRef.current = [];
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

  const sendRef = useRef<typeof sendMessage>(sendMessage);
  sendRef.current = sendMessage;

  const handleStartEdit = useCallback((msg: ChatMessage) => {
    setEditingMsgId(msg.id);
    setEditingText(msg.content);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMsgId(null);
  }, []);

  const editingTextRef = useRef(editingText);
  editingTextRef.current = editingText;
  const handleSubmitEdit = useCallback((msgId: string) => {
    sendRef.current({ overrideText: editingTextRef.current, editMessageId: msgId });
  }, []);

  const handleRegenerate = useCallback((prompt: string, assistantId: string) => {
    sendRef.current({ overrideText: prompt, regenerateFromMessageId: assistantId });
  }, []);

  const handleRetryFailed = useCallback((prompt: string, assistantId: string) => {
    sendRef.current({ overrideText: prompt, retryAssistantId: assistantId });
  }, []);

  const handlePickMood = useCallback((choice: string) => {
    sendRef.current({
      overrideText: choice,
    });
  }, []);

  const copyRef = useRef(copyMessage);
  copyRef.current = copyMessage;
  const handleCopyStable = useCallback((msg: ChatMessage) => {
    copyRef.current(msg);
  }, []);

  const speakRef = useRef(toggleSpeak);
  speakRef.current = toggleSpeak;
  const handleSpeakStable = useCallback((msg: ChatMessage) => {
    speakRef.current(msg);
  }, []);

  const saveRef = useRef(saveToLibrary);
  saveRef.current = saveToLibrary;
  const handleSaveStable = useCallback((msg: ChatMessage) => {
    saveRef.current(msg);
  }, []);

  // Memoized so typing in the composer textarea NEVER re-renders the message list
  const renderedMessages = useMemo(
    () =>
      messages.map((msg, idx) => {
        const isLastAssistant = msg.role !== "user" && idx === messages.length - 1;
        const prevUserContent =
          msg.role !== "user" && idx > 0 && messages[idx - 1]?.role === "user"
            ? messages[idx - 1].content
            : null;
        return (
          <MessageItem
            key={msg.id}
            msg={msg}
            isLastAssistant={isLastAssistant}
            streaming={!msg.queued && !msg.errorMessage && !msg.content && streaming}
            isEditing={editingMsgId === msg.id}
            editingText={editingMsgId === msg.id ? editingText : ""}
            copied={copiedId === msg.id}
            speaking={speakingId === msg.id}
            prevUserContent={prevUserContent}
            onStartEdit={handleStartEdit}
            onCancelEdit={handleCancelEdit}
            onChangeEditText={setEditingText}
            onSubmitEdit={handleSubmitEdit}
            onCopy={handleCopyStable}
            onToggleSpeak={handleSpeakStable}
            onSave={handleSaveStable}
            onRegenerate={handleRegenerate}
            onRetryFailed={handleRetryFailed}
            onPickMood={handlePickMood}
          />
        );
      }),
    [
      messages,
      streaming,
      editingMsgId,
      editingText,
      copiedId,
      speakingId,
      handleStartEdit,
      handleCancelEdit,
      handleSubmitEdit,
      handleCopyStable,
      handleSpeakStable,
      handleSaveStable,
      handleRegenerate,
      handleRetryFailed,
      handlePickMood,
    ]
  );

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
              <h1 className="text-[32px] font-semibold leading-tight tracking-tight sm:text-[38px]">
                {notebookId
                  ? `Ask anything inside ${notebookTitle || "your notebook"}`
                  : `How can I help, ${user.name.split(" ")[0]}?`}
              </h1>
              {notebookId && (
                <p className="mt-2.5 max-w-md text-[16px] leading-relaxed text-[var(--text-secondary)]">
                  Answers are grounded in your uploaded documents with page-level source citations.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {hasMoreMessages && conversationId && nextBefore && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={() => loadConversation(conversationId, nextBefore)}
                    className="btn-secondary rounded-full px-4 py-1.5 text-xs font-medium disabled:opacity-50"
                  >
                    {loadingOlder ? "Loading older messages…" : "Load older messages"}
                  </button>
                </div>
              )}
              {renderedMessages}

              {searchNotice && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  {searchNotice}
                </div>
              )}

              {streamError && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                  <span>{streamError}</span>
                  {(() => {
                    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
                    if (!lastUserMsg) return null;
                    return (
                      <button
                        type="button"
                        disabled={streaming}
                        onClick={() =>
                          sendMessage({
                            overrideText: lastUserMsg.content,
                            editMessageId: lastUserMsg.id.startsWith("temp-")
                              ? undefined
                              : lastUserMsg.id,
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1 font-medium text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    );
                  })()}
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
              className="w-full resize-none bg-transparent px-1.5 text-[16px] leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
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

              <div className="flex items-center gap-1.5">
                {streaming && (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={!input.trim()}
                  className="btn-primary inline-flex h-8 w-8 items-center justify-center rounded-xl disabled:opacity-40"
                  aria-label={streaming ? "Queue message" : "Send message"}
                  title={streaming ? "Send next (queued)" : "Send message"}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[14px] text-[var(--text-muted)]">
            NOUS can make mistakes. Verify important exam answers, prices, and critical decisions.
          </p>
        </div>
      </div>
    </div>
  );
}

