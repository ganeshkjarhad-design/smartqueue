import crypto from "crypto";

function getConfiguredPin(): string {
  const raw = process.env.STAFF_PIN?.trim();
  return raw && raw.length > 0 ? raw : "2468";
}

export function verifyStaffPin(candidate: string): boolean {
  const expected = getConfiguredPin();
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // Compare equal-length dummy buffers to avoid timing leaks on length mismatch
    const dummy = Buffer.alloc(b.length);
    crypto.timingSafeEqual(dummy, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function requireStaffPin(
  req: Request
): { ok: true } | { ok: false; status: number; error: string } {
  const pin = req.headers.get("x-staff-pin")?.trim() ?? "";
  if (!pin) {
    return { ok: false, status: 401, error: "Staff PIN is required." };
  }
  if (!verifyStaffPin(pin)) {
    return { ok: false, status: 401, error: "Invalid staff PIN." };
  }
  return { ok: true };
}
