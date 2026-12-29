"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailExists, setEmailExists] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailExists(false);
    setLoading(true);
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: normalizedEmail, password, timezone: detectedTz }),
      });
      const data = (await res.json()) as { error?: string; code?: string };
      if (!res.ok) {
        if (res.status === 409 || data.code === "EMAIL_EXISTS") {
          setEmailExists(true);
        }
        setError(data.error || "Could not create account.");
        return;
      }
      // Full navigation guarantees the newly set HttpOnly session cookie is sent immediately
      window.location.assign("/app");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your workspace"
      subtitle="Every account has private, isolated chats, files, tasks, and memory."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/auth/login" className="font-medium text-[var(--text)] underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-400">
          <p>{error}</p>
          {emailExists && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[var(--text)]">
              <Link
                href={`/auth/login?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                className="font-medium underline underline-offset-4"
              >
                Sign in with this email →
              </Link>
              <Link
                href="/auth/forgot-password"
                className="text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text)]"
              >
                Forgot password?
              </Link>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Full name
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="input-field w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Email address
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="input-field w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Password
          </label>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            className="input-field w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create account"}
          {!loading && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>
    </AuthShell>
  );
}

