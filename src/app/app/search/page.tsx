"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, Globe, Loader2, Search } from "lucide-react";
import { ChatWorkspace } from "@/components/ChatWorkspace";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
  source: string;
}

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [provider, setProvider] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/system/capabilities")
      .then((r) => r.json())
      .then((d: { webSearch: { configured: boolean; provider: string | null } }) => {
        setConfigured(d.webSearch.configured);
        setProvider(d.webSearch.provider);
      })
      .catch(() => {});
  }, []);

  const runDirectSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), maxResults: 8 }),
      });
      const data = (await res.json()) as {
        results?: SearchResult[];
        provider?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Search failed.");
        setResults([]);
        return;
      }
      setResults(data.results ?? []);
      setProvider(data.provider ?? null);
    } catch {
      setError("Network error during live search.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Live Source Explorer */}
      <div className="flex w-full shrink-0 flex-col border-b border-[var(--border)] bg-[var(--bg-elevated)] p-4 lg:w-96 lg:border-b-0 lg:border-r">
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4" />
          <h1 className="text-sm font-semibold">Live Web Sources</h1>
          {provider && (
            <span className="ml-auto rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
              {provider}
            </span>
          )}
        </div>

        {configured === false && (
          <div className="mb-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                Live web search requires{" "}
                <code className="rounded bg-[var(--bg)] px-1">TAVILY_API_KEY</code>,{" "}
                <code className="rounded bg-[var(--bg)] px-1">BRAVE_SEARCH_API_KEY</code>, or{" "}
                <code className="rounded bg-[var(--bg)] px-1">SERPER_API_KEY</code>.{" "}
                <Link href="/app/tools" className="underline">
                  View setup
                </Link>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={runDirectSearch} className="mb-3 flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search live web…"
            className="input-field flex-1 px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={loading}
            className="btn-primary inline-flex items-center justify-center rounded-xl px-3 py-2"
            aria-label="Run web search"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          </button>
        </form>

        {error && (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
            {error}
          </div>
        )}

        <div className="flex-1 space-y-2.5 overflow-y-auto">
          {results.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Run a query to inspect real-time verified web links, or chat on the right for
              cited AI synthesis.
            </p>
          ) : (
            results.map((r, i) => (
              <a
                key={i}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 transition hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium leading-snug">{r.title}</span>
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {r.source}
                  {r.publishedDate ? ` · ${r.publishedDate}` : ""}
                </div>
                <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {r.snippet}
                </p>
              </a>
            ))
          )}
        </div>
      </div>

      {/* Cited AI Chat */}
      <div className="min-h-0 flex-1">
        <Suspense>
          <ChatWorkspace initialMode="search" />
        </Suspense>
      </div>
    </div>
  );
}

