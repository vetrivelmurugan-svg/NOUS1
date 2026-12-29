import React from "react";
import { cn } from "@/lib/utils";

export function BrandMark({
  className,
  showWordmark = true,
  size = "md",
}: {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const iconSize = size === "sm" ? 22 : size === "lg" ? 34 : 26;
  const textSize =
    size === "sm"
      ? "text-sm tracking-[0.22em]"
      : size === "lg"
        ? "text-xl tracking-[0.26em]"
        : "text-base tracking-[0.24em]";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="8"
          fill="var(--accent)"
        />
        <path
          d="M10 22V10L22 22V10"
          stroke="var(--accent-fg)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="10" r="1.5" fill="var(--accent-fg)" />
      </svg>
      {showWordmark && (
        <span className={cn("font-semibold uppercase text-[var(--text)]", textSize)}>
          NOUS
        </span>
      )}
    </span>
  );
}

