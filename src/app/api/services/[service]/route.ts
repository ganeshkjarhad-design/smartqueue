import { NextResponse } from "next/server";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { isValidServiceSlug } from "@/lib/services-config";
import { getServiceDisplayData } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ service: string }> }
) {
  try {
    const limited = enforceRateLimit(req, "service-detail", 120, 60_000);
    if (limited) return limited;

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
