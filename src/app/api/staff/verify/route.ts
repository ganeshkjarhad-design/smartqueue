import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { verifyStaffPin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const verifySchema = z.object({
  pin: z.string().trim().min(1, "Enter the staff PIN.").max(20),
});

export async function POST(req: Request) {
  try {
    const limited = enforceRateLimit(
      req,
      "staff-verify",
      12,
      60_000,
      "Too many PIN attempts. Try again in a minute."
    );
    if (limited) return limited;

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
