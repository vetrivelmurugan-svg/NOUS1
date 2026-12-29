import { prisma } from "./prisma";
import { getDateKey } from "./utils";
import { AppError } from "./errors";

export interface PlanLimits {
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

export const PLANS: Record<"FREE" | "PRO" | "PREMIUM", PlanLimits> = {
  FREE: {
    id: "FREE",
    name: "Free",
    priceMonthly: "$0",
    description: "Essential personal AI workspace for learning and daily productivity.",
    dailyMessages: 40,
    dailyUploads: 5,
    dailyImages: 3,
    dailySearches: 10,
    maxNotebooks: 5,
    features: [
      "40 AI messages / day",
      "Up to 5 notebooks & 5 uploads / day",
      "Multilingual chat & exam preparation",
      "Daily tasks, library & memory",
      "Voice input & output (browser speech)",
    ],
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    priceMonthly: "$15",
    description: "Higher allowances for students, developers, and daily researchers.",
    dailyMessages: 300,
    dailyUploads: 30,
    dailyImages: 25,
    dailySearches: 80,
    maxNotebooks: 50,
    features: [
      "300 AI messages / day",
      "Up to 50 notebooks & 30 uploads / day",
      "Priority access to advanced models (when configured)",
      "80 web research queries / day",
      "25 image studio generations / day",
    ],
  },
  PREMIUM: {
    id: "PREMIUM",
    name: "Premium",
    priceMonthly: "$39",
    description: "Expanded workspace limits for heavy research and creative workflows.",
    dailyMessages: 1200,
    dailyUploads: 100,
    dailyImages: 100,
    dailySearches: 300,
    maxNotebooks: 250,
    features: [
      "1,200 AI messages / day",
      "Up to 250 notebooks & 100 uploads / day",
      "All configured LLM & multimodal providers",
      "300 web research queries / day",
      "100 image studio generations / day",
    ],
  },
};

export function getPlanLimits(plan: string): PlanLimits {
  if (plan === "PRO") return PLANS.PRO;
  if (plan === "PREMIUM") return PLANS.PREMIUM;
  return PLANS.FREE;
}

export async function getTodayUsage(userId: string, timeZone = "UTC") {
  const dateKey = getDateKey(new Date(), timeZone);
  const record = await prisma.usageRecord.findUnique({
    where: { userId_dateKey: { userId, dateKey } },
  });
  return (
    record ?? {
      dateKey,
      messagesCount: 0,
      tokensCount: 0,
      uploadsCount: 0,
      imagesCount: 0,
      searchesCount: 0,
    }
  );
}

type UsageField = "messagesCount" | "uploadsCount" | "imagesCount" | "searchesCount";

export async function assertAndIncrementUsage(
  userId: string,
  plan: string,
  field: UsageField,
  timeZone = "UTC",
  tokensDelta = 0
) {
  const limits = getPlanLimits(plan);
  const dateKey = getDateKey(new Date(), timeZone);

  const current = await prisma.usageRecord.findUnique({
    where: { userId_dateKey: { userId, dateKey } },
  });

  const maxMap: Record<UsageField, number> = {
    messagesCount: limits.dailyMessages,
    uploadsCount: limits.dailyUploads,
    imagesCount: limits.dailyImages,
    searchesCount: limits.dailySearches,
  };

  const currentVal = current?.[field] ?? 0;
  if (currentVal >= maxMap[field]) {
    throw new AppError(
      `Daily limit reached for your ${limits.name} plan (${maxMap[field]}). Upgrade or try again tomorrow.`,
      429,
      "PLAN_LIMIT_REACHED"
    );
  }

  await prisma.usageRecord.upsert({
    where: { userId_dateKey: { userId, dateKey } },
    create: {
      userId,
      dateKey,
      [field]: 1,
      tokensCount: tokensDelta,
    },
    update: {
      [field]: { increment: 1 },
      tokensCount: { increment: tokensDelta },
    },
  });
}

export async function addTokenUsage(userId: string, tokens: number, timeZone = "UTC") {
  if (tokens <= 0) return;
  const dateKey = getDateKey(new Date(), timeZone);
  await prisma.usageRecord.upsert({
    where: { userId_dateKey: { userId, dateKey } },
    create: { userId, dateKey, tokensCount: tokens },
    update: { tokensCount: { increment: tokens } },
  });
}

