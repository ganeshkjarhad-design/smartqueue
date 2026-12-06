import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isValidServiceSlug } from "@/lib/services-config";
import { bookToken, findActiveTokenForBrowser } from "@/lib/store";

export const dynamic = "force-dynamic";

const bookSchema = z.object({
  serviceSlug: z.enum(["hospital-opd", "bank", "college-office"]),
  name: z
    .string()
    .trim()
    .min(1, "Please enter your name or initials.")
    .max(40, "Name must be 40 characters or fewer."),
  browserId: z
    .string()
    .trim()
    .min(8, "Invalid browser session.")
    .max(100, "Invalid browser session."),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const service = searchParams.get("service") ?? "";
    const browserId = searchParams.get("browserId") ?? "";

    if (!isValidServiceSlug(service) || browserId.length < 8) {
      return NextResponse.json({ active: null });
    }

    const active = await findActiveTokenForBrowser(service, browserId);
    return NextResponse.json(
      { active },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`book-token:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many booking requests. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json();
    const parsed = bookSchema.parse(body);
    const result = await bookToken({
      serviceSlug: parsed.serviceSlug,
      name: parsed.name,
      browserId: parsed.browserId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
