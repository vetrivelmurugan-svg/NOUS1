import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlanLimits, getTodayUsage, PLANS } from "@/lib/usage";
import { getAppUrl, getSystemCapabilities } from "@/lib/env";
import { AppError, handleApiError } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    const usage = await getTodayUsage(user.id, user.timezone);
    const notebooksCount = await prisma.notebook.count({ where: { userId: user.id } });
    const caps = getSystemCapabilities();

    return NextResponse.json({
      currentPlan: getPlanLimits(user.plan),
      plans: [PLANS.FREE, PLANS.PRO, PLANS.PREMIUM],
      usage: { ...usage, notebooksCount },
      stripeConfigured: caps.billing.configured,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const checkoutSchema = z.object({
  plan: z.enum(["PRO", "PREMIUM"]),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const { plan } = checkoutSchema.parse(await req.json());

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    const priceId =
      plan === "PRO"
        ? process.env.STRIPE_PRO_PRICE_ID?.trim()
        : process.env.STRIPE_PREMIUM_PRICE_ID?.trim();

    if (!stripeKey || !priceId) {
      throw new AppError(
        "Stripe billing is not configured on this server. Add STRIPE_SECRET_KEY and the corresponding price ID to .env to enable live checkout.",
        503,
        "BILLING_NOT_CONFIGURED"
      );
    }

    const appUrl = getAppUrl();
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        mode: "subscription",
        "line_items[0][price]": priceId,
        "line_items[0][quantity]": "1",
        customer_email: user.email,
        "metadata[userId]": user.id,
        "metadata[plan]": plan,
        success_url: `${appUrl}/app/billing?status=success`,
        cancel_url: `${appUrl}/app/billing?status=cancelled`,
      }),
    });

    if (!res.ok) {
      throw new AppError("Could not initialize Stripe checkout session.", 502, "STRIPE_ERROR");
    }

    const session = (await res.json()) as { url?: string };
    if (!session.url) {
      throw new AppError("Stripe did not return a checkout URL.", 502, "STRIPE_ERROR");
    }

    return NextResponse.json({ url: session.url });
  } catch (error) {
    return handleApiError(error);
  }
}

