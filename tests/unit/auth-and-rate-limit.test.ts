// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { requireStaffPin, verifyStaffPin } from "@/lib/auth";
import { formatWaitLabel } from "@/lib/client";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { formatTokenCode, isValidServiceSlug } from "@/lib/services-config";

describe("Auth, rate-limiter, and formatting helpers", () => {
  const originalPin = process.env.STAFF_PIN;

  afterEach(() => {
    process.env.STAFF_PIN = originalPin;
    vi.useRealTimers();
  });

  it("verifies staff PIN against STAFF_PIN env var cleanly", () => {
    process.env.STAFF_PIN = "9182";
    expect(verifyStaffPin("9182")).toBe(true);
    expect(verifyStaffPin("9183")).toBe(false);
    expect(verifyStaffPin("918")).toBe(false);
    expect(verifyStaffPin("")).toBe(false);
  });

  it("validates x-staff-pin header in requireStaffPin", () => {
    process.env.STAFF_PIN = "2468";
    const missing = requireStaffPin(new Request("http://localhost/api/staff"));
    expect(missing).toEqual({
      ok: false,
      status: 401,
      error: "Staff PIN is required.",
    });

    const wrong = requireStaffPin(
      new Request("http://localhost/api/staff", {
        headers: { "x-staff-pin": "0000" },
      })
    );
    expect(wrong).toEqual({
      ok: false,
      status: 401,
      error: "Invalid staff PIN.",
    });

    const valid = requireStaffPin(
      new Request("http://localhost/api/staff", {
        headers: { "x-staff-pin": "2468" },
      })
    );
    expect(valid).toEqual({ ok: true });
  });

  it("enforces sliding window rate limiting and recovers after window elapses", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    const key = `unit-rl-${Math.random()}`;

    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);

    const blocked = checkRateLimit(key, 2, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(10);

    vi.advanceTimersByTime(10_500);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
  });

  it("extracts client IP safely from headers", () => {
    const reqForwarded = new Request("http://localhost/", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(getClientIp(reqForwarded)).toBe("203.0.113.5");

    const reqReal = new Request("http://localhost/", {
      headers: { "x-real-ip": "198.51.100.9" },
    });
    expect(getClientIp(reqReal)).toBe("198.51.100.9");

    expect(getClientIp(new Request("http://localhost/"))).toBe("local");
  });

  it("formats token codes, wait labels, and validates service slugs", () => {
    expect(formatTokenCode("H", 4)).toBe("H-004");
    expect(formatTokenCode("B", 123)).toBe("B-123");
    expect(isValidServiceSlug("hospital-opd")).toBe(true);
    expect(isValidServiceSlug("bank")).toBe(true);
    expect(isValidServiceSlug("college-office")).toBe(true);
    expect(isValidServiceSlug("invalid")).toBe(false);
    expect(formatWaitLabel(0)).toBe("Now");
    expect(formatWaitLabel(1)).toBe("~1 min");
    expect(formatWaitLabel(18)).toBe("~18 mins");
    expect(formatWaitLabel(75)).toBe("~1h 15m");
  });
});
