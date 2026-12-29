import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { generateOpaqueToken } from "@/lib/crypto";
import { getAppUrl } from "@/lib/env";

export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${getAppUrl()}/auth/login?error=google_not_configured`
    );
  }

  const state = generateOpaqueToken(16);
  const cookieStore = await cookies();
  cookieStore.set("nous_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: getAppUrl().startsWith("https://"),
    maxAge: 600,
    path: "/",
  });

  const redirectUri = `${getAppUrl()}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

