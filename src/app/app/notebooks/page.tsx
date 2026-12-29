"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface NotebookItem {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  updatedAt: string;
  _count: { documents: number; chunks: number };
}

export default function NotebooksPage() {
  const { toast } = useToast();
  const [notebooks, setNotebooks] = useState<NotebookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [examPattern, setExamPattern] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notebooks", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { notebooks: NotebookItem[] };
        setNotebooks(data.notebooks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, subject, description, examPattern }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(data.error || "Could not create notebook.", "error");
        return;
      }
      setTitle("");
      setSubject("");
      setDescription("");
      setExamPattern("");
      setShowForm(false);
      toast("Notebook created.", "success");
      load();
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this notebook and all its uploaded sources?")) return;
    const res = await fetch(`/api/notebooks/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Notebook deleted.", "success");
      load();
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
            NotebookLM-style RAG Workspace
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Notebooks
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Upload PDFs, DOCX, PPTX, or TXT notes. Chunked &amp; indexed per user for
            source-grounded answers and exam preparation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          New notebook
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="surface-card mb-6 space-y-4 p-5 animate-fade-up"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Notebook title *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Operating Systems — Semester 4"
                className="input-field w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Subject / Topic
              </label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Computer Science"
                className="input-field w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Syllabus units, textbooks, or research goals"
              className="input-field w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Exam pattern (optional)
            </label>
            <textarea
              value={examPattern}
              onChange={(e) => setExamPattern(e.target.value)}
              rows={2}
              placeholder="e.g., Part A: 10×2 marks, Part B: 5×16 marks (or 5-mark & 10-mark structure)"
              className="input-field w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-secondary rounded-xl px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              Create
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : notebooks.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center py-16 text-center">
          <BookOpen className="h-8 w-8 text-[var(--text-muted)]" />
          <h2 className="mt-3 text-base font-medium">No notebooks yet</h2>
          <p className="mt-1 max-w-sm text-sm text-[var(--text-secondary)]">
            Create your first notebook to upload lecture PDFs, syllabus documents, PPT slides,
            or past question papers.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn-primary mt-5 rounded-xl px-4 py-2 text-sm font-medium"
          >
            Create notebook
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {notebooks.map((nb) => (
            <div
              key={nb.id}
              className="surface-card group flex flex-col justify-between p-5 transition hover:border-[var(--border-strong)]"
            >
              <Link href={`/app/notebooks/${nb.id}`} className="flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {nb.subject || "General"}
                  </span>
                </div>
                <h2 className="mt-3 text-base font-semibold tracking-tight">{nb.title}</h2>
                {nb.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {nb.description}
                  </p>
                )}
              </Link>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  {nb._count.documents} source{nb._count.documents === 1 ? "" : "s"} ·{" "}
                  {nb._count.chunks} chunks
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(nb.id)}
                  title="Delete notebook"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

