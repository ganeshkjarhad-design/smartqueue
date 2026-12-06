import { NextResponse } from "next/server";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { listServicesSummary } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const limited = enforceRateLimit(req, "services", 120, 60_000);
    if (limited) return limited;

    const data = await listServicesSummary();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
