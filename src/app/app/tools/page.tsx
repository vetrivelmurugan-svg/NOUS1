"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, Wrench } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { cn } from "@/lib/utils";

interface PluginItem {
  id: string;
  name: string;
  category: string;
  description: string;
  status: "connected" | "partial" | "browser_native" | "not_configured";
  activeDetail: string;
  permissions: string;
  envKeys: string[];
  enabled: boolean;
}

const STATUS_LABELS: Record<PluginItem["status"], string> = {
  connected: "Connected",
  partial: "Local Fallback",
  browser_native: "Browser Native",
  not_configured: "Not Configured",
};

export default function ToolsPage() {
  const { toast } = useToast();
  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/tools", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { plugins: PluginItem[] };
        setPlugins(data.plugins ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const togglePlugin = async (plugin: PluginItem) => {
    const res = await fetch("/api/tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pluginId: plugin.id, enabled: !plugin.enabled }),
    });
    if (res.ok) {
      setPlugins((prev) =>
        prev.map((p) => (p.id === plugin.id ? { ...p, enabled: !p.enabled } : p))
      );
      toast(`${plugin.name} ${!plugin.enabled ? "enabled" : "disabled"}.`, "info");
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Modular Integrations
        </p>
        <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
          <Wrench className="h-6 w-6" />
          AI Tools &amp; Plugins
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
          Every integration reports its real server-side configuration state. NOUS never
          pretends a plugin or API key is connected when it is not.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {plugins.map((p) => {
            const isReady = p.status === "connected" || p.status === "browser_native";
            return (
              <div key={p.id} className="surface-card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        {p.category}
                      </span>
                      <h2 className="text-sm font-semibold">{p.name}</h2>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px]",
                        isReady
                          ? "border-[var(--text)] text-[var(--text)]"
                          : "border-[var(--border)] text-[var(--text-muted)]"
                      )}
                    >
                      {isReady ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <CircleDashed className="h-3 w-3" />
                      )}
                      {STATUS_LABELS[p.status]}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {p.description}
                  </p>

                  <div className="mt-3 space-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-[11px]">
                    <div className="text-[var(--text)]">{p.activeDetail}</div>
                    <div className="text-[var(--text-muted)]">Permissions: {p.permissions}</div>
                    {p.envKeys.length > 0 && (
                      <div className="pt-1 text-[var(--text-muted)]">
                        Env keys:{" "}
                        {p.envKeys.map((k) => (
                          <code
                            key={k}
                            className="mr-1 rounded bg-[var(--bg)] px-1 py-0.5 font-mono text-[10px]"
                          >
                            {k}
                          </code>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => togglePlugin(p)}
                    disabled={p.id === "code_sandbox"}
                    className={cn(
                      "rounded-xl px-3.5 py-1.5 text-xs font-medium disabled:opacity-40",
                      p.enabled ? "btn-primary" : "btn-secondary"
                    )}
                  >
                    {p.id === "code_sandbox"
                      ? "Disabled for safety"
                      : p.enabled
                        ? "Enabled"
                        : "Disabled"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

