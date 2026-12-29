import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 400, code = "BAD_REQUEST", details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function handleApiError(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.message, code: error.code, details: error.details },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: error.issues[0]?.message ?? "Invalid request input.",
        code: "VALIDATION_ERROR",
        details: error.issues,
      },
      { status: 400 }
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json(
      { error: "Invalid request payload.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  if (error instanceof Error) {
    const code = (error as { code?: string }).code;
    if (
      error.name === "PrismaClientInitializationError" ||
      code === "P1001" ||
      code === "P1002" ||
      code === "P1003"
    ) {
      console.error("[DATABASE ERROR]", error.name, code ?? "", error.message);
      return NextResponse.json(
        {
          error: "Unable to connect to the database right now. Please try again shortly.",
          code: "DATABASE_UNAVAILABLE",
        },
        { status: 503 }
      );
    }

    // Log full error server-side without leaking stack traces or secrets to client
    console.error("[API ERROR]", error.name, error.message);
    return NextResponse.json(
      { error: "An unexpected server error occurred. Please try again.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { error: "An unexpected error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}

