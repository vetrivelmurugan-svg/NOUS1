import { NextResponse } from "next/server";
import { getSystemCapabilities } from "@/lib/env";

export async function GET() {
  const caps = getSystemCapabilities();
  return NextResponse.json(caps);
}

