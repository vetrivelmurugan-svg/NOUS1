import React from "react";
import Link from "next/link";
import { NeuralBackground } from "@/components/NeuralBackground";
import { BrandMark } from "@/components/BrandMark";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-10 text-[var(--text)]">
      <NeuralBackground intensity={0.6} />
      <div className="relative z-10 w-full max-w-md animate-fade-up">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <BrandMark size="lg" />
          </Link>
        </div>

        <div className="surface-card bg-[var(--bg-elevated)]/90 p-7 backdrop-blur sm:p-8">
          <div className="mb-6 text-center">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{subtitle}</p>
          </div>
          {children}
        </div>

        {footer && (
          <div className="mt-5 text-center text-sm text-[var(--text-secondary)]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

