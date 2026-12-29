import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { getAppUrl } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";

export async function GET(req: Request) {
  const appUrl = getAppUrl();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}/auth/login?error=google_not_configured`);
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const savedState = cookieStore.get("nous_oauth_state")?.value;
  cookieStore.delete("nous_oauth_state");

  if (!code || !state || !savedState || !safeEqual(state, savedState)) {
    return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_state_invalid`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${appUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_token_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_token_failed`);
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_profile_failed`);
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
      email_verified?: boolean;
    };

    if (!profile.sub || !profile.email) {
      return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_profile_failed`);
    }

    const email = profile.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name: profile.name || email.split("@")[0],
          googleId: profile.sub,
          avatarUrl: profile.picture || null,
          emailVerifiedAt: profile.email_verified ? new Date() : null,
        },
      });
    } else if (!user.googleId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: profile.sub,
          emailVerifiedAt: user.emailVerifiedAt ?? (profile.email_verified ? new Date() : null),
          avatarUrl: user.avatarUrl ?? profile.picture ?? null,
        },
      });
    }

    await createSession(user.id, req.headers.get("user-agent"));
    return NextResponse.redirect(`${appUrl}/app`);
  } catch (err) {
    console.error("[GOOGLE OAUTH ERROR]", err);
    return NextResponse.redirect(`${appUrl}/auth/login?error=oauth_failed`);
  }
}

