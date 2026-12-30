"use client";

import React, { useState } from "react";
import { Headphones } from "lucide-react";
import { cn } from "@/lib/utils";

const MOOD_EMOJI: Array<[RegExp, string]> = [
  [/love|romance|crush/i, "💗"],
  [/sad|low|heart|break|cry|alone/i, "😢"],
  [/mass|motiv|gym|energi|vibe|party|dance|kuthu/i, "🔥"],
  [/melody|peace|calm|relax|sleep|night|chill/i, "🌙"],
  [/90s|old|retro|classic|80s/i, "🎶"],
  [/travel|drive|road|rain/i, "🛣️"],
  [/happy|feel good|joy/i, "😊"],
  [/explain|concept|learn|meaning/i, "💡"],
  [/code|bug|fix|debug|error/i, "🛠️"],
  [/practice|quiz|test|exam|mark/i, "📝"],
  [/simple|easy|short|summary/i, "⚡"],
  [/example|demo|project/i, "🚀"],
];

function emojiForOption(label: string): string {
  for (const [pattern, emoji] of MOOD_EMOJI) {
    if (pattern.test(label)) return emoji;
  }
  return "▸";
}

export const MoodPickerCard = React.memo(function MoodPickerCard({
  question,
  options,
  onSuggest,
  disabled = false,
  actionLabel = "Continue",
  showHeadphones = false,
}: {
  question: string;
  options: string[];
  onSuggest: (choice: string) => void;
  disabled?: boolean;
  actionLabel?: string;
  showHeadphones?: boolean;
}) {
  const [selected, setSelected] = useState(options[0] ?? "");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = () => {
    if (!selected || disabled) return;
    setSubmitted(true);
    onSuggest(selected);
  };

  return (
    <div className="mt-4 w-full max-w-xl animate-fade-up">
      <p className="mb-2.5 text-[16px] font-semibold text-[var(--text)]">{question}</p>

      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-sm">
        <div className="space-y-1">
          {options.map((option) => {
            const active = selected === option;
            return (
              <button
                key={option}
                type="button"
                disabled={disabled}
                onClick={() => setSelected(option)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition",
                  active
                    ? "bg-[var(--bg-hover)] text-[var(--text)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
                )}
              >
                <span
                  className={cn(
                    "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)]"
                      : "border-[var(--border-strong)] bg-transparent"
                  )}
                >
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-fg)]" />
                  )}
                </span>
                <span className="flex items-center gap-2">
                  <span aria-hidden="true">{emojiForOption(option)}</span>
                  <span className={active ? "font-medium" : ""}>{option}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!selected || disabled}
          onClick={handleSubmit}
          className="btn-primary mt-3 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-[16px] font-medium disabled:opacity-50"
        >
          <span>{submitted ? "Choose again" : actionLabel}</span>
          {showHeadphones && <Headphones className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
});

