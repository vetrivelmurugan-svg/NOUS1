import React, { Suspense } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { ChatWorkspace } from "@/components/ChatWorkspace";

export default function LearnPage() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-secondary)] sm:px-6">
        <span>
          Beginner-friendly Exam Tutor active: definitions, analogies, 2/5/10/16-mark answers,
          keywords &amp; memory tricks.
        </span>
        <Link
          href="/app/notebooks"
          className="inline-flex items-center gap-1.5 font-medium text-[var(--text)] underline underline-offset-4"
        >
          <BookOpen className="h-3.5 w-3.5" />
          Upload syllabus / PDFs in Notebooks
        </Link>
      </div>
      <div className="min-h-0 flex-1">
        <Suspense>
          <ChatWorkspace initialMode="learn" />
        </Suspense>
      </div>
    </div>
  );
}

