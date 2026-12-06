import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isValidServiceSlug } from "@/lib/services-config";
import { getServiceDisplayData } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ service: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`service-detail:${ip}`, 120, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const { service } = await context.params;
    if (!isValidServiceSlug(service)) {
      return NextResponse.json(
        { error: "Service not found." },
        { status: 404 }
      );
    }

    const data = await getServiceDisplayData(service);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
