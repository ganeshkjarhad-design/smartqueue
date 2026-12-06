import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { StoreError } from "./store";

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
