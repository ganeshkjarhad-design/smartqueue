import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-helpers";
import { verifyStaffPin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const verifySchema = z.object({
  pin: z.string().trim().min(1, "Enter the staff PIN.").max(20),
});

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`staff-verify:${ip}`, 12, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many PIN attempts. Try again in a minute." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await req.json();
    const { pin } = verifySchema.parse(body);
    if (!verifyStaffPin(pin)) {
      return NextResponse.json(
        { error: "Incorrect staff PIN." },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
