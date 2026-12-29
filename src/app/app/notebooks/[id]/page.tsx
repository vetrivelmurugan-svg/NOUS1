"use client";

import React, { useCallback, useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  FileText,
  GraduationCap,
  Loader2,
  MessageSquare,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { ChatWorkspace } from "@/components/ChatWorkspace";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { useToast } from "@/components/ToastProvider";
import { cn, formatBytes } from "@/lib/utils";

interface DocumentItem {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  status: string;
  errorMessage: string | null;
  embeddingMode: string;
  _count: { chunks: number };
}

interface NotebookDetail {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  examPattern: string | null;
  documents: DocumentItem[];
  _count: { documents: number; chunks: number };
}

const STUDY_ACTIONS = [
  { id: "summary", label: "Summary" },
  { id: "chapter_notes", label: "Chapter Notes" },
  { id: "key_points", label: "Key Points" },
  { id: "important_questions", label: "Important Qs" },
  { id: "exam_2mark", label: "2-Mark Q&A" },
  { id: "exam_5mark", label: "5-Mark Q&A" },
  { id: "exam_10mark", label: "10-Mark Answers" },
  { id: "exam_16mark", label: "16-Mark Answers" },
  { id: "revision_sheet", label: "Revision Sheet" },
  { id: "practice_exam", label: "Practice Exam" },
  { id: "timetable", label: "Study Timetable" },
  { id: "compare_docs", label: "Compare Sources" },
] as const;

export default function NotebookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [notebook, setNotebook] = useState<NotebookDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState<"chat" | "study">("chat");
  const [analyzing, setAnalyzing] = useState(false);
  const [focusTopic, setFocusTopic] = useState("");
  const [daysAvailable, setDaysAvailable] = useState(7);
  const [analysisOutput, setAnalysisOutput] = useState<{
    action: string;
    content: string;
    retrievalMode: string;
    citations: Array<{ title: string; pageNumber: number }>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/notebooks/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { notebook: NotebookDetail };
        setNotebook(data.notebook);
      } else {
        toast("Notebook not found.", "error");
      }
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`/api/notebooks/${id}/documents`, {
          method: "POST",
          body: fd,
        });
        const data = (await res.json()) as { document?: DocumentItem; error?: string };
        if (!res.ok) {
          toast(data.error || `Failed to upload ${file.name}`, "error");
        } else if (data.document?.status === "FAILED") {
          toast(data.document.errorMessage || `Could not extract text from ${file.name}`, "error");
        } else {
          toast(`Indexed ${file.name} (${data.document?._count.chunks ?? 0} chunks)`, "success");
        }
      }
      await load();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const deleteDoc = async (docId: string) => {
    const res = await fetch(`/api/notebooks/${id}/documents/${docId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast("Source removed.", "success");
      load();
    }
  };

  const runAction = async (actionId: string) => {
    setAnalyzing(true);
    setAnalysisOutput(null);
    try {
      const res = await fetch(`/api/notebooks/${id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: actionId,
          focusTopic: focusTopic.trim() || undefined,
          daysAvailable: actionId === "timetable" ? daysAvailable : undefined,
        }),
      });
      const data = (await res.json()) as {
        content?: string;
        retrievalMode?: string;
        citations?: Array<{ title: string; pageNumber: number }>;
        error?: string;
      };
      if (!res.ok) {
        toast(data.error || "Analysis failed.", "error");
        return;
      }
      setAnalysisOutput({
        action: actionId,
        content: data.content || "",
        retrievalMode: data.retrievalMode || "lexical",
        citations: data.citations || [],
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const saveAnalysis = async () => {
    if (!analysisOutput || !notebook) return;
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "learning",
        title: `${notebook.title} — ${analysisOutput.action.replace(/_/g, " ")}`,
        content: analysisOutput.content,
        category: notebook.subject || "Exam Prep",
        tags: ["notebook", analysisOutput.action],
      }),
    });
    if (res.ok) toast("Saved to Library.", "success");
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  if (!notebook) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm text-[var(--text-secondary)]">Notebook not found.</p>
        <Link href="/app/notebooks" className="btn-secondary mt-4 inline-block rounded-xl px-4 py-2 text-sm">
          Back to notebooks
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Sources Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[var(--border)] bg-[var(--bg-elevated)] lg:w-80 lg:border-b-0 lg:border-r">
        <div className="border-b border-[var(--border)] p-4">
          <Link
            href="/app/notebooks"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All notebooks
          </Link>
          <h1 className="mt-2 text-base font-semibold tracking-tight">{notebook.title}</h1>
          {notebook.subject && (
            <p className="text-xs text-[var(--text-muted)]">{notebook.subject}</p>
          )}
        </div>

        <div className="p-4">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.docx,.pptx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading ? "Extracting & indexing…" : "Upload source"}
          </button>
          <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
            PDF, DOCX, PPTX, TXT, MD, CSV, images
          </p>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Sources ({notebook.documents.length})
          </div>
          {notebook.documents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--text-muted)]">
              Upload study notes, syllabus PDFs, or slides to ground answers.
            </p>
          ) : (
            notebook.documents.map((doc) => (
              <div
                key={doc.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-xs"
              >
                <div className="flex items-start gap-2">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{doc.filename}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {formatBytes(doc.sizeBytes)} · {doc.pageCount}p · {doc._count.chunks} chunks ·{" "}
                      {doc.embeddingMode}
                    </div>
                    {doc.status === "FAILED" && (
                      <div className="mt-1 text-[11px] text-[var(--danger)]">
                        {doc.errorMessage || "Extraction failed"}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc.id)}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    aria-label="Remove source"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Panel */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition",
              tab === "chat"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Source Chat
          </button>
          <button
            type="button"
            onClick={() => setTab("study")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition",
              tab === "study"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
            )}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Exam &amp; Study Studio
          </button>
        </div>

        {tab === "chat" ? (
          <div className="min-h-0 flex-1">
            <Suspense>
              <ChatWorkspace
                initialMode="notebook"
                notebookId={notebook.id}
                notebookTitle={notebook.title}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="surface-card space-y-3 p-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                      Optional focus topic / chapter
                    </label>
                    <input
                      value={focusTopic}
                      onChange={(e) => setFocusTopic(e.target.value)}
                      placeholder="Leave blank to analyze entire notebook"
                      className="input-field w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                      Days for timetable
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={daysAvailable}
                      onChange={(e) => setDaysAvailable(Number(e.target.value) || 7)}
                      className="input-field w-full px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {STUDY_ACTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      disabled={analyzing}
                      onClick={() => runAction(a.id)}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      {a.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Important-question intelligence distinguishes verified syllabus/past-paper
                  patterns from AI predictions and never guarantees exam appearance.
                </p>
              </div>

              {analyzing && (
                <div className="surface-card flex items-center justify-center gap-2 py-12 text-sm text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Retrieving relevant chunks and generating study material…
                </div>
              )}

              {analysisOutput && !analyzing && (
                <div className="surface-card p-5 animate-fade-up">
                  <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <div>
                      <h2 className="text-sm font-semibold capitalize">
                        {analysisOutput.action.replace(/_/g, " ")}
                      </h2>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Retrieval mode: {analysisOutput.retrievalMode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={saveAnalysis}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Save to Library
                    </button>
                  </div>
                  <MarkdownRenderer content={analysisOutput.content} />
                  {analysisOutput.citations.length > 0 && (
                    <div className="mt-4 border-t border-[var(--border)] pt-3">
                      <div className="mb-1.5 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Grounded Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {analysisOutput.citations.slice(0, 8).map((c, i) => (
                          <span
                            key={i}
                            className="rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-2 py-1 text-[11px]"
                          >
                            {c.title} · p. {c.pageNumber}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

