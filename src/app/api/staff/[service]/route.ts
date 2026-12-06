import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-helpers";
import { requireStaffPin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isValidServiceSlug } from "@/lib/services-config";
import { getStaffServiceState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ service: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`staff-get:${ip}`, 160, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests." },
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

    const data = await getStaffServiceState(service);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
