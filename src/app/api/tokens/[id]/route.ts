import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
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
    const limited = enforceRateLimit(req, "token-get", 160, 60_000);
    if (limited) return limited;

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
    const limited = enforceRateLimit(
      req,
      "token-cancel",
      25,
      60_000,
      "Too many requests. Please wait a moment."
    );
    if (limited) return limited;

    const { id } = await context.params;
    let browserId: string | undefined;
    try {
      const body = await req.json();
      const parsed = cancelSchema.parse(body);
      browserId = parsed?.browserId;
    } catch {
      browserId = req.headers.get("x-browser-id")?.trim() || undefined;
    }

    const result = await cancelToken(id, browserId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
