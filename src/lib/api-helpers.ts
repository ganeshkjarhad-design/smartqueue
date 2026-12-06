import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { checkRateLimit, getClientIp } from "./rate-limit";
import { StoreError } from "./store";

/** Enforce per-IP sliding-window rate limits and return a 429 response if exceeded. */
export function enforceRateLimit(
  req: Request,
  bucketPrefix: string,
  limit: number,
  windowMs: number,
  message = "Too many requests. Please slow down."
): NextResponse | null {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`${bucketPrefix}:${ip}`, limit, windowMs);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: message },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }
  return null;
}

/** Map domain and validation errors to consistent JSON HTTP error responses. */
export function handleApiError(err: unknown) {
  if (err instanceof StoreError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        existingTokenId: err.existingTokenId,
      },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return NextResponse.json(
      {
        error: first?.message || "Invalid request payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }
  console.error("[SmartQueue API]", err);
  return NextResponse.json(
    {
      error: "Something went wrong. Please try again.",
      code: "INTERNAL_ERROR",
    },
    { status: 500 }
  );
}
