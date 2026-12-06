import { NextResponse } from "next/server";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { requireStaffPin } from "@/lib/auth";
import { isValidServiceSlug } from "@/lib/services-config";
import { getStaffServiceState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ service: string }> }
) {
  try {
    const limited = enforceRateLimit(req, "staff-get", 160, 60_000);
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

    const data = await getStaffServiceState(service);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
