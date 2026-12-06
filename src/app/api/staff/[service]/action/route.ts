import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { requireStaffPin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isValidServiceSlug } from "@/lib/services-config";
import { performStaffAction } from "@/lib/store";

export const dynamic = "force-dynamic";

const actionSchema = z.object({
  action: z.enum([
    "call_next",
    "complete",
    "skip",
    "recall",
    "toggle_pause",
    "priority_token",
  ]),
  tokenId: z.string().trim().max(100).optional(),
  name: z.string().trim().max(40).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ service: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`staff-action:${ip}`, 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many staff actions. Please slow down." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const auth = requireStaffPin(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { service } = await context.params;
    if (!isValidServiceSlug(service)) {
      return NextResponse.json(
        { error: "Service not found." },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = actionSchema.parse(body);

    const updated = await performStaffAction({
      slug: service,
      action: parsed.action,
      tokenId: parsed.tokenId,
      name: parsed.name,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
