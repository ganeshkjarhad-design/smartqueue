import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { cancelToken, getTokenStatus } from "@/lib/store";

export const dynamic = "force-dynamic";

const cancelSchema = z
  .object({
    browserId: z.string().trim().min(8).max(100).optional(),
  })
  .optional();

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`token-get:${ip}`, 160, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const { id } = await context.params;
    if (!id || id.length > 100) {
      return NextResponse.json({ error: "Invalid token ID." }, { status: 400 });
    }

    const result = await getTokenStatus(id);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`token-cancel:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const { id } = await context.params;
    let browserId: string | undefined;
    try {
      const body = await req.json();
      const parsed = cancelSchema.parse(body);
      browserId = parsed?.browserId;
    } catch {
      // Allow empty body if header or no body is passed
      browserId = req.headers.get("x-browser-id")?.trim() || undefined;
    }

    const result = await cancelToken(id, browserId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
