"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address…");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Verification token is missing.");
      return;
    }
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = (await res.json()) as { message?: string; error?: string };
        if (res.ok) {
          setStatus("success");
          setMessage(data.message || "Email verified successfully.");
        } else {
          setStatus("error");
          setMessage(data.error || "Invalid or expired token.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Network error during verification.");
      });
  }, [token]);

  return (
    <AuthShell title="Email verification" subtitle="Confirming your NOUS account">
      <div className="flex flex-col items-center gap-4 py-4 text-center text-sm">
        {status === "loading" && <Loader2 className="h-7 w-7 animate-spin text-[var(--text-secondary)]" />}
        {status === "success" && <CheckCircle2 className="h-8 w-8 text-[var(--text)]" />}
        {status === "error" && <AlertCircle className="h-8 w-8 text-[var(--danger)]" />}
        <p className="text-[var(--text-secondary)]">{message}</p>
        <Link href="/app" className="btn-primary rounded-xl px-5 py-2.5 text-sm font-medium">
          Go to workspace
        </Link>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailInner />
    </Suspense>
  );
}

