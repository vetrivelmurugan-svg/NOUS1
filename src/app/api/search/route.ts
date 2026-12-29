import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertAndIncrementUsage } from "@/lib/usage";
import { runWebSearch } from "@/lib/search/web";

const schema = z.object({
  query: z.string().trim().min(2, "Enter a search query.").max(400),
  shopping: z.boolean().optional(),
  maxResults: z.number().int().min(1).max(10).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    enforceRateLimit(`search:${user.id}`, 20, 60 * 1000);
    const body = schema.parse(await req.json());

    await assertAndIncrementUsage(user.id, user.plan, "searchesCount", user.timezone);
    const response = await runWebSearch(body.query, {
      shopping: body.shopping,
      maxResults: body.maxResults,
    });

    return NextResponse.json(response);
  } catch (error) {
    return handleApiError(error);
  }
}

