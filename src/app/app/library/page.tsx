"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Brain,
  Library,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { cn, safeJsonParse } from "@/lib/utils";

interface LibraryItem {
  id: string;
  type: string;
  title: string;
  content: string;
  folder: string;
  category: string;
  tagsJson: string;
  updatedAt: string;
}

interface MemoryEntry {
  id: string;
  key: string;
  value: string;
  category: string;
  enabled: boolean;
}

export default function LibraryAndMemoryPage() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<"library" | "memory">("library");
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  // Library form
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [type, setType] = useState("note");
  const [folder, setFolder] = useState("General");
  const [tagsText, setTagsText] = useState("");

  // Memory form
  const [memKey, setMemKey] = useState("");
  const [memValue, setMemValue] = useState("");
  const [memCat, setMemCat] = useState("preference");

  const loadLibrary = useCallback(async () => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (typeFilter !== "all") qs.set("type", typeFilter);
    const res = await fetch(`/api/library?${qs.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { items: LibraryItem[] };
      setItems(data.items ?? []);
    }
  }, [q, typeFilter]);

  const loadMemories = useCallback(async () => {
    const res = await fetch("/api/memory", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { memories: MemoryEntry[] };
      setMemories(data.memories ?? []);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    loadMemories();
  }, [loadMemories]);

  const addLibraryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, type, folder, category: type, tags }),
    });
    if (res.ok) {
      setTitle("");
      setContent("");
      setTagsText("");
      toast("Saved to Library.", "success");
      loadLibrary();
    } else {
      toast("Could not save item.", "error");
    }
  };

  const deleteItem = async (id: string) => {
    const res = await fetch(`/api/library/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Removed from Library.", "success");
      loadLibrary();
    }
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memKey.trim() || !memValue.trim()) return;
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: memKey, value: memValue, category: memCat, enabled: true }),
    });
    if (res.ok) {
      setMemKey("");
      setMemValue("");
      toast("Memory saved.", "success");
      loadMemories();
    }
  };

  const toggleMemoryEntry = async (mem: MemoryEntry) => {
    const res = await fetch(`/api/memory/${mem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !mem.enabled }),
    });
    if (res.ok) loadMemories();
  };

  const deleteMemory = async (id: string) => {
    const res = await fetch(`/api/memory/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Memory deleted.", "success");
      loadMemories();
    }
  };

  const toggleGlobalMemory = async () => {
    const res = await fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memoryEnabled: !user.memoryEnabled }),
    });
    if (res.ok) {
      const data = (await res.json()) as { user: typeof user };
      setUser(data.user);
      toast(
        data.user.memoryEnabled ? "Long-term AI memory enabled." : "Long-term AI memory paused.",
        "info"
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
            Private Workspace Storage
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Library &amp; AI Memory
          </h1>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1">
          <button
            type="button"
            onClick={() => setTab("library")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition",
              tab === "library"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)]"
            )}
          >
            <Library className="h-3.5 w-3.5" />
            Library ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("memory")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition",
              tab === "memory"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)]"
            )}
          >
            <Brain className="h-3.5 w-3.5" />
            AI Memory ({memories.length})
          </button>
        </div>
      </div>

      {tab === "library" ? (
        <div className="space-y-6">
          <form onSubmit={addLibraryItem} className="surface-card space-y-3 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g., Dijkstra quick note)"
                className="input-field px-3.5 py-2 text-sm sm:col-span-2"
              />
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="input-field px-3 py-2 text-xs"
              >
                <option value="note">Note</option>
                <option value="prompt">Prompt</option>
                <option value="answer">AI Answer</option>
                <option value="learning">Learning Material</option>
                <option value="research">Research Result</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste or write content to keep permanently…"
              className="input-field w-full px-3.5 py-2 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="Folder"
                className="input-field px-3 py-2 text-xs"
              />
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Tags (comma separated)"
                className="input-field px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                Save item
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search saved notes, prompts, tags…"
                className="input-field w-full py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field px-3 py-2 text-xs"
            >
              <option value="all">All types</option>
              <option value="note">Notes</option>
              <option value="answer">Answers</option>
              <option value="prompt">Prompts</option>
              <option value="learning">Learning</option>
              <option value="research">Research</option>
            </select>
          </div>

          {items.length === 0 ? (
            <div className="surface-card py-12 text-center text-sm text-[var(--text-muted)]">
              Your personal library is empty. Save important AI answers or add notes above.
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {items.map((item) => {
                const tags = safeJsonParse<string[]>(item.tagsJson, []);
                return (
                  <div key={item.id} className="surface-card flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                          {item.type} · {item.folder}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteItem(item.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                          aria-label="Delete library item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <h3 className="mt-2.5 text-sm font-semibold">{item.title}</h3>
                      <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                        {item.content}
                      </p>
                    </div>
                    {tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-sm font-semibold">User-Approved Long-Term AI Memory</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Only visible entries below are shared with the AI in your private chats.
                Memories are strictly isolated to your account.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleGlobalMemory}
              className={user.memoryEnabled ? "btn-primary rounded-xl px-4 py-2 text-xs font-medium" : "btn-secondary rounded-xl px-4 py-2 text-xs font-medium"}
            >
              {user.memoryEnabled ? "Memory ON" : "Memory PAUSED"}
            </button>
          </div>

          <form onSubmit={addMemory} className="surface-card grid gap-3 p-5 sm:grid-cols-4">
            <input
              required
              value={memKey}
              onChange={(e) => setMemKey(e.target.value)}
              placeholder="Key (e.g., primary_lang)"
              className="input-field px-3 py-2 text-xs"
            />
            <input
              required
              value={memValue}
              onChange={(e) => setMemValue(e.target.value)}
              placeholder="Value (e.g., Python & TypeScript)"
              className="input-field px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              value={memCat}
              onChange={(e) => setMemCat(e.target.value)}
              className="input-field px-3 py-2 text-xs"
            >
              <option value="preference">Preference</option>
              <option value="language">Language</option>
              <option value="learning">Learning level</option>
              <option value="style">Explanation style</option>
              <option value="coding">Coding</option>
              <option value="project">Project context</option>
            </select>
            <div className="flex justify-end sm:col-span-4">
              <button
                type="submit"
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                Save memory
              </button>
            </div>
          </form>

          {memories.length === 0 ? (
            <div className="surface-card py-12 text-center text-sm text-[var(--text-muted)]">
              No saved memories yet. Add preferences like your preferred language, study goals,
              or coding stack.
            </div>
          ) : (
            <div className="space-y-2.5">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="surface-card flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{m.key}</span>
                      <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                        {m.category}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{m.value}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleMemoryEntry(m)}
                      className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
                    >
                      {m.enabled ? "Active" : "Disabled"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMemory(m.id)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

