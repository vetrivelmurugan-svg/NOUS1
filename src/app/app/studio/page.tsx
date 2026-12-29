"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Download,
  ImageIcon,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface GeneratedImg {
  id: string;
  prompt: string;
  mode: string;
  aspectRatio: string;
  provider: string;
  model: string;
  imagePath: string | null;
  status: string;
  createdAt: string;
}

export default function ImageStudioPage() {
  const { toast } = useToast();
  const srcInputRef = useRef<HTMLInputElement | null>(null);

  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "16:9" | "9:16" | "4:3" | "3:4">("1:1");
  const [generating, setGenerating] = useState(false);
  const [images, setImages] = useState<GeneratedImg[]>([]);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [sourceBase64, setSourceBase64] = useState<string | undefined>(undefined);
  const [sourceMime, setSourceMime] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/studio/images", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { images: GeneratedImg[] };
      setImages(data.images ?? []);
    }
  }, []);

  useEffect(() => {
    load();
    fetch("/api/system/capabilities")
      .then((r) => r.json())
      .then((d: { imageGen: { configured: boolean; provider: string | null; model: string | null } }) => {
        setConfigured(d.imageGen.configured);
        setProviderLabel(
          d.imageGen.provider ? `${d.imageGen.provider} · ${d.imageGen.model}` : null
        );
      })
      .catch(() => {});
  }, [load]);

  const handleSourceFile = (file: File | null) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast("Only PNG, JPEG, or WEBP supported.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      setSourcePreview(url);
      setSourceBase64(url.split(",")[1]);
      setSourceMime(file.type);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/studio/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          mode: sourceBase64 ? "edit" : "text-to-image",
          aspectRatio,
          sourceImageBase64: sourceBase64,
          sourceImageMime: sourceMime,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Generation failed.");
        return;
      }
      toast("Image generated and saved to your private gallery.", "success");
      setPrompt("");
      load();
    } catch {
      setError("Network error while generating image.");
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/studio/images/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Image deleted.", "success");
      load();
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
            Multimodal Creation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            Image Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Text-to-image &amp; natural-language image editing backed by real providers.
            {providerLabel ? ` Active: ${providerLabel}.` : ""}
          </p>
        </div>
        <Link href="/app" className="btn-secondary rounded-xl px-4 py-2 text-xs font-medium">
          Analyze / OCR image in Chat →
        </Link>
      </div>

      {configured === false && (
        <div className="surface-card mb-6 flex items-start gap-3 p-4 text-xs text-[var(--text-secondary)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text)]" />
          <div>
            No image generation provider is configured. Add{" "}
            <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">OPENAI_API_KEY</code>{" "}
            or{" "}
            <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">GEMINI_API_KEY</code>{" "}
            (with Imagen access) to your <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5">.env</code>{" "}
            file.{" "}
            <Link href="/app/tools" className="underline underline-offset-2">
              View AI Tools status
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={handleGenerate} className="surface-card mb-8 space-y-4 p-5">
        <textarea
          required
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe the image you want to generate — or upload a photo below and describe the edits (e.g. replace background with a minimal white studio)…"
          className="input-field w-full px-3.5 py-2.5 text-sm"
        />

        {sourcePreview && (
          <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-2.5">
            <img
              src={sourcePreview}
              alt="Source reference"
              className="h-14 w-14 rounded-lg object-cover"
            />
            <div className="flex-1 text-xs">
              <div className="font-medium">Edit / Image-to-Image source attached</div>
              <div className="text-[var(--text-muted)]">
                Supported natively by OpenAI gpt-image-1 edit endpoint.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSourcePreview(null);
                setSourceBase64(undefined);
                setSourceMime(undefined);
              }}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={srcInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleSourceFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => srcInputRef.current?.click()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Attach source image
            </button>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)}
              className="input-field rounded-xl px-3 py-2 text-xs"
            >
              <option value="1:1">1:1 Square</option>
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Portrait</option>
              <option value="4:3">4:3 Standard</option>
              <option value="3:4">3:4 Vertical</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-medium disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {generating ? "Generating…" : sourceBase64 ? "Edit image" : "Generate image"}
          </button>
        </div>
      </form>

      <h2 className="mb-3 text-sm font-semibold">Generation History</h2>
      {images.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center py-14 text-center">
          <ImageIcon className="h-8 w-8 text-[var(--text-muted)]" />
          <p className="mt-2 text-sm text-[var(--text-secondary)]">No generated images yet.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((img) => (
            <div key={img.id} className="surface-card overflow-hidden">
              {img.imagePath ? (
                <img
                  src={img.imagePath}
                  alt={img.prompt}
                  className="aspect-square w-full bg-[var(--bg-surface)] object-cover"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
                  No output
                </div>
              )}
              <div className="p-3.5">
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text)]">
                  {img.prompt}
                </p>
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    {img.provider} · {img.aspectRatio}
                  </span>
                  <div className="flex items-center gap-1">
                    {img.imagePath && (
                      <a
                        href={img.imagePath}
                        download={`nous-${img.id}.png`}
                        className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(img.id)}
                      className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

