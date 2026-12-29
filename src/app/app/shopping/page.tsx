"use client";

import React, { useState, Suspense } from "react";
import { ExternalLink, Loader2, Search, ShoppingBag } from "lucide-react";
import { ChatWorkspace } from "@/components/ChatWorkspace";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export default function ShoppingPage() {
  const [productQuery, setProductQuery] = useState("");
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const searchRetailers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productQuery.trim()) return;
    setLoading(true);
    setError(null);
    const fullQuery = budget.trim()
      ? `${productQuery.trim()} under ${budget.trim()}`
      : productQuery.trim();
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: fullQuery, shopping: true, maxResults: 8 }),
      });
      const data = (await res.json()) as { results?: SearchResult[]; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not search shopping sources.");
        setResults([]);
        return;
      }
      setResults(data.results ?? []);
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div className="flex w-full shrink-0 flex-col border-b border-[var(--border)] bg-[var(--bg-elevated)] p-4 lg:w-96 lg:border-b-0 lg:border-r">
        <div className="mb-2 flex items-center gap-2">
          <ShoppingBag className="h-4 w-4" />
          <h1 className="text-sm font-semibold">Verified Retail Search</h1>
        </div>
        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Searches real shopping results across Amazon, Flipkart, and legitimate retailers.
          NOUS never invents prices or discounts.
        </p>

        <form onSubmit={searchRetailers} className="mb-3 space-y-2">
          <input
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
            placeholder="Product name / brand / specs…"
            className="input-field w-full px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Budget (e.g., ₹25,000)"
              className="input-field flex-1 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={loading}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Compare
            </button>
          </div>
        </form>

        {error && (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
            {error}
          </div>
        )}

        <div className="flex-1 space-y-2.5 overflow-y-auto">
          {results.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Upload a product photo or screenshot in the assistant on the right to identify
              brand/model and compare alternatives.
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
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                  {r.snippet}
                </p>
              </a>
            ))
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <Suspense>
          <ChatWorkspace initialMode="shopping" />
        </Suspense>
      </div>
    </div>
  );
}

