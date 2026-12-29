"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, CreditCard, Loader2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface PlanLimits {
  id: "FREE" | "PRO" | "PREMIUM";
  name: string;
  priceMonthly: string;
  description: string;
  dailyMessages: number;
  dailyUploads: number;
  dailyImages: number;
  dailySearches: number;
  maxNotebooks: number;
  features: string[];
}

interface BillingData {
  currentPlan: PlanLimits;
  plans: PlanLimits[];
  usage: {
    dateKey: string;
    messagesCount: number;
    tokensCount: number;
    uploadsCount: number;
    imagesCount: number;
    searchesCount: number;
    notebooksCount: number;
  };
  stripeConfigured: boolean;
}

export default function BillingPage() {
  const { toast } = useToast();
  const [data, setData] = useState<BillingData | null>(null);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/billing", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: BillingData) => setData(d))
      .catch(() => {});
  }, []);

  const handleCheckout = async (plan: "PRO" | "PREMIUM") => {
    setBusyPlan(plan);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        toast(json.error || "Checkout unavailable.", "error");
        return;
      }
      if (json.url) {
        window.location.href = json.url;
      }
    } finally {
      setBusyPlan(null);
    }
  };

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  const usageMeters = [
    { label: "AI Messages Today", used: data.usage.messagesCount, max: data.currentPlan.dailyMessages },
    { label: "Document Uploads Today", used: data.usage.uploadsCount, max: data.currentPlan.dailyUploads },
    { label: "Web Searches Today", used: data.usage.searchesCount, max: data.currentPlan.dailySearches },
    { label: "Image Generations Today", used: data.usage.imagesCount, max: data.currentPlan.dailyImages },
    { label: "Total Notebooks", used: data.usage.notebooksCount, max: data.currentPlan.maxNotebooks },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Subscriptions &amp; Metering
        </p>
        <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          <CreditCard className="h-6 w-6" />
          Plans &amp; Usage
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Current plan: <strong className="text-[var(--text)]">{data.currentPlan.name}</strong> ·
          Date key: {data.usage.dateKey} · Approx tokens today: {data.usage.tokensCount.toLocaleString()}
        </p>
      </div>

      {!data.stripeConfigured && (
        <div className="surface-card mb-6 flex items-start gap-3 p-4 text-xs text-[var(--text-secondary)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text)]" />
          <div>
            Stripe billing is not configured yet. Paid checkout will remain disabled until{" "}
            <code className="rounded bg-[var(--bg-surface)] px-1">STRIPE_SECRET_KEY</code>,{" "}
            <code className="rounded bg-[var(--bg-surface)] px-1">STRIPE_PRO_PRICE_ID</code>, and{" "}
            <code className="rounded bg-[var(--bg-surface)] px-1">STRIPE_PREMIUM_PRICE_ID</code>{" "}
            are set in <code className="rounded bg-[var(--bg-surface)] px-1">.env</code>. No fake
            payments are ever processed.
          </div>
        </div>
      )}

      {/* Usage Bars */}
      <div className="surface-card mb-8 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {usageMeters.map((m) => {
          const pct = Math.min(100, Math.round((m.used / Math.max(1, m.max)) * 100));
          return (
            <div key={m.label}>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">{m.label}</span>
                <span className="font-mono font-medium">
                  {m.used} / {m.max}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Plans */}
      <div className="grid gap-4 md:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = plan.id === data.currentPlan.id;
          return (
            <div key={plan.id} className="surface-card flex flex-col p-6">
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <span className="text-2xl font-semibold">
                  {plan.priceMonthly}
                  <span className="text-xs font-normal text-[var(--text-muted)]">/mo</span>
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{plan.description}</p>
              <ul className="mt-5 flex-1 space-y-2 text-xs text-[var(--text-secondary)]">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text)]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={isCurrent || plan.id === "FREE" || busyPlan === plan.id}
                onClick={() => (plan.id === "PRO" || plan.id === "PREMIUM") && handleCheckout(plan.id)}
                className={
                  isCurrent
                    ? "btn-secondary mt-6 rounded-xl py-2.5 text-xs font-medium opacity-70"
                    : "btn-primary mt-6 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium disabled:opacity-50"
                }
              >
                {busyPlan === plan.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isCurrent ? "Current plan" : `Upgrade to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

