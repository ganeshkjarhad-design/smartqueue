import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { requireStaffPin } from "@/lib/auth";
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
    const limited = enforceRateLimit(
      req,
      "staff-action",
      60,
      60_000,
      "Too many staff actions. Please slow down."
    );
    if (limited) return limited;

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
