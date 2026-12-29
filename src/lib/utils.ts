import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function getDateKey(date: Date = new Date(), timeZone: string = "UTC"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatClock(
  date: Date,
  timeZone: string,
  timeFormat: "12h" | "24h"
): { time: string; dateLabel: string; weekday: string; dayPeriod?: string; hour24: number } {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "UTC";

  const timeFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: timeFormat === "12h",
    hourCycle: timeFormat === "12h" ? "h12" : "h23",
  });

  const parts = timeFormatter.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const second = parts.find((p) => p.type === "second")?.value ?? "00";
  const dayPeriod = parts.find((p) => p.type === "dayPeriod")?.value?.toUpperCase();

  const hour24Parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour24 = Number(hour24Parts.find((p) => p.type === "hour")?.value ?? 0);

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    weekday: "long",
  }).format(date);

  return {
    time: `${hour}:${minute}:${second}`,
    dateLabel,
    weekday,
    dayPeriod,
    hour24,
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function detectLanguageLabel(text: string): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return "Tamil";
  if (/[\u0900-\u097F]/.test(text)) return "Hindi";
  if (/[\u0D00-\u0D7F]/.test(text)) return "Malayalam";
  if (/[\u0C00-\u0C7F]/.test(text)) return "Telugu";
  if (/[\u0C80-\u0CFF]/.test(text)) return "Kannada";
  // Basic Tanglish detection cues
  const lower = text.toLowerCase();
  const tanglishHits = [
    "enna", "epdi", "eppadi", "vanakkam", "sollu", "sollunga", "machan",
    "bro", "illa", "irukku", "panna", "pannunga", "puriyala", "purinjiduchu",
    "nalla", "romba", "seri", "athu", "ithu", "vaanga", "poga", "theriyuma",
  ].filter((w) => new RegExp(`\\b${w}\\b`).test(lower));
  if (tanglishHits.length >= 2) return "Tanglish";
  return "English";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 1).trimEnd() + "…";
}

export function sanitizeTitleFromPrompt(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  return cleaned.length > 52 ? cleaned.slice(0, 52).trimEnd() + "…" : cleaned;
}

