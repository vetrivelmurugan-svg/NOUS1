import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { generateOpaqueToken, hashToken } from "./crypto";
import { AppError } from "./errors";
import { getAppUrl } from "./env";

export const SESSION_COOKIE_NAME = "nous_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  role: string;
  plan: string;
  timezone: string;
  timeFormat: string;
  preferredLanguage: string;
  explanationLevel: string;
  theme: string;
  memoryEnabled: boolean;
  createdAt: Date;
}

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  emailVerifiedAt: true,
  role: true,
  plan: true,
  timezone: true,
  timeFormat: true,
  preferredLanguage: true,
  explanationLevel: true,
  theme: true,
  memoryEnabled: true,
  createdAt: true,
} as const;

export async function createSession(userId: string, userAgent?: string | null) {
  const token = generateOpaqueToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      userAgent: userAgent?.slice(0, 255) ?? null,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getAppUrl().startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });

  return { expiresAt };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { select: USER_SELECT } },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return session.user;
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
  }
  return user;
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const tokenHash = hashToken(token);
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: getAppUrl().startsWith("https://"),
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}

export async function createVerificationToken(
  userId: string,
  type: "EMAIL_VERIFY" | "PASSWORD_RESET",
  ttlMinutes = 60
): Promise<string> {
  // Invalidate prior unused tokens of same type
  await prisma.verificationToken.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await prisma.verificationToken.create({
    data: {
      userId,
      tokenHash,
      type,
      expiresAt,
    },
  });

  return rawToken;
}

export async function consumeVerificationToken(
  rawToken: string,
  type: "EMAIL_VERIFY" | "PASSWORD_RESET"
): Promise<{ userId: string } | null> {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.verificationToken.findUnique({
    where: { tokenHash },
  });
  if (!record || record.type !== type || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    return null;
  }
  await prisma.verificationToken.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });
  return { userId: record.userId };
}

export async function sendAuthEmail(options: {
  to: string;
  subject: string;
  html: string;
  devLink: string;
}): Promise<{ delivered: boolean; devNotice?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM || "NOUS <no-reply@example.com>";

  if (!apiKey) {
    console.info(`[AUTH EMAIL - DEV LOG] To: ${options.to} | Subject: ${options.subject} | Link: ${options.devLink}`);
    return {
      delivered: false,
      devNotice:
        "Email service (RESEND_API_KEY) is not configured yet. In local development, the verification/reset link was logged to the server console.",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [options.to],
      subject: options.subject,
      html: options.html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error("[EMAIL ERROR]", res.status, errText);
    return {
      delivered: false,
      devNotice: "Could not deliver email via Resend. Check RESEND_API_KEY and EMAIL_FROM.",
    };
  }

  return { delivered: true };
}

export function buildVerifyUrl(token: string) {
  return `${getAppUrl()}/auth/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildResetUrl(token: string) {
  return `${getAppUrl()}/auth/reset-password?token=${encodeURIComponent(token)}`;
}

