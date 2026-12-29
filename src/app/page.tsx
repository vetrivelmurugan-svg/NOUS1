import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  Code2,
  Globe,
  ImageIcon,
  Languages,
  Layers,
  Mic,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { NeuralBackground } from "@/components/NeuralBackground";
import { BrandMark } from "@/components/BrandMark";
import { PLANS } from "@/lib/usage";

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: "Core AI Chat",
    desc: "Streaming multi-turn intelligence across Gemini, OpenAI, Claude, or local Ollama models.",
  },
  {
    icon: Globe,
    title: "Real-Time Web Research",
    desc: "Live search with clickable source links, publication dates, and clear fact separation.",
  },
  {
    icon: BookOpen,
    title: "NotebookLM & RAG",
    desc: "Upload PDFs, DOCX, PPTX, and notes. Ask questions with page-level source citations.",
  },
  {
    icon: Layers,
    title: "College Exam Prep",
    desc: "2, 5, 10 & 16-mark answers, revision sheets, study timetables, and honest pattern analysis.",
  },
  {
    icon: Code2,
    title: "Programming Copilot",
    desc: "Beginner-friendly explanations, debugging, complexity analysis, and interview practice.",
  },
  {
    icon: ImageIcon,
    title: "Vision & Image Studio",
    desc: "Understand screenshots, OCR, charts, and generate or edit images with real providers.",
  },
  {
    icon: Mic,
    title: "Natural Voice",
    desc: "Speak naturally with live microphone dictation and voice playback directly in browser.",
  },
  {
    icon: CheckSquare,
    title: "Daily Task Assistant",
    desc: "Time-zone aware personal schedule with live AM/PM clock, priorities, and day slots.",
  },
  {
    icon: ShoppingBag,
    title: "Smart Product Finder",
    desc: "Identify products from photos and compare verified retail links across budgets.",
  },
  {
    icon: Languages,
    title: "Multilingual Fluency",
    desc: "English, Tamil, Tanglish, Hindi, Malayalam, Telugu, Kannada — naturally detected.",
  },
  {
    icon: ShieldCheck,
    title: "Private by Architecture",
    desc: "Isolated user accounts, hashed sessions, prompt-injection fencing, zero fake data.",
  },
];

export default async function LandingPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/app");
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <NeuralBackground intensity={0.75} />

      <div className="relative z-10">
        {/* Header */}
        <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <BrandMark />
          <nav className="hidden items-center gap-7 text-sm text-[var(--text-secondary)] md:flex">
            <a href="#capabilities" className="transition hover:text-[var(--text)]">
              Capabilities
            </a>
            <a href="#philosophy" className="transition hover:text-[var(--text)]">
              Philosophy
            </a>
            <a href="#plans" className="transition hover:text-[var(--text)]">
              Plans
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-xl px-4 py-2 text-sm text-[var(--text-secondary)] transition hover:text-[var(--text)]"
            >
              Sign in
            </Link>
            <Link
              href="/auth/signup"
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium"
            >
              Get started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        {/* Hero */}
        <section className="mx-auto max-w-4xl px-6 pb-20 pt-16 text-center sm:pt-24">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)]/80 px-4 py-1.5 text-xs tracking-wide text-[var(--text-secondary)] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            Monochrome Personal AI Workspace
          </div>

          <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.035em] sm:text-6xl">
            Intelligence designed to
            <br />
            <span className="text-[var(--text-secondary)]">actually understand you.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            One calm workspace uniting conversational AI, real-time cited web research,
            NotebookLM document RAG, college exam preparation, coding mentorship, image
            studio, voice, and daily personal productivity.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/auth/signup"
              className="btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-medium sm:w-auto"
            >
              Create free workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/auth/login"
              className="btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-medium sm:w-auto"
            >
              Sign in to NOUS
            </Link>
          </div>

          <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]/75 p-4 text-left backdrop-blur sm:grid-cols-4">
            {[
              { label: "Providers", value: "Gemini · OpenAI · Claude · Ollama" },
              { label: "Languages", value: "EN · TA · Tanglish · HI · ML · TE · KN" },
              { label: "Persistence", value: "Real Relational DB & Isolation" },
              { label: "Honesty", value: "Zero Fake Data or Citations" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl p-2.5">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  {item.label}
                </div>
                <div className="mt-1 text-xs font-medium text-[var(--text)]">{item.value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-10 max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Every serious AI workflow in one minimal interface.
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              No cluttered dashboards, no fake buttons. Every module connects to real backend
              services and reports its configuration status honestly.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="surface-card flex flex-col gap-3 bg-[var(--bg-elevated)]/85 p-5 backdrop-blur transition hover:border-[var(--border-strong)]"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                    <Icon className="h-4 w-4 text-[var(--text)]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">{cap.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {cap.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Philosophy */}
        <section id="philosophy" className="mx-auto max-w-6xl px-6 py-16">
          <div className="surface-card grid gap-8 bg-[var(--bg-elevated)]/85 p-8 backdrop-blur sm:p-12 md:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                Our Philosophy
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Never make a user feel uncomfortable asking a question.
              </h2>
            </div>
            <div className="space-y-4 text-sm leading-relaxed text-[var(--text-secondary)]">
              <p>
                Whether you are a student preparing for a 16-mark university exam, a developer
                debugging a tricky algorithm, or someone navigating a practical real-life
                decision in Tamil, Tanglish, or English — NOUS meets you at your level.
              </p>
              <p>
                Simple definitions first. Real-life analogies. Verified sources. Complete
                privacy. And complete transparency whenever an external API key is needed.
              </p>
            </div>
          </div>
        </section>

        {/* Plans */}
        <section id="plans" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Transparent usage plans
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Start free with full local persistence. Paid tiers connect cleanly to Stripe when
              configured.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[PLANS.FREE, PLANS.PRO, PLANS.PREMIUM].map((plan) => (
              <div
                key={plan.id}
                className="surface-card flex flex-col bg-[var(--bg-elevated)]/85 p-6 backdrop-blur"
              >
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  <span className="text-2xl font-semibold">
                    {plan.priceMonthly}
                    <span className="text-xs font-normal text-[var(--text-muted)]">/mo</span>
                  </span>
                </div>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">{plan.description}</p>
                <ul className="mt-6 flex-1 space-y-2.5 text-sm text-[var(--text-secondary)]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text)]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/auth/signup"
                  className={
                    plan.id === "PRO"
                      ? "btn-primary mt-7 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium"
                      : "btn-secondary mt-7 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium"
                  }
                >
                  Choose {plan.name}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 border-t border-[var(--border)] px-6 py-8 text-xs text-[var(--text-muted)] sm:flex-row">
          <BrandMark size="sm" />
          <p>NOUS Personal AI Platform · Built for clarity, trust, and privacy.</p>
        </footer>
      </div>
    </div>
  );
}

