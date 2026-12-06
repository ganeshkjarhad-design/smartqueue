// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  bookToken,
  cancelToken,
  findActiveTokenForBrowser,
  getServiceDisplayData,
  getStaffServiceState,
  getTokenStatus,
  listServicesSummary,
  performStaffAction,
  resetStoreForTesting,
  StoreError,
} from "@/lib/store";

describe("Queue store core behavior", () => {
  beforeEach(() => {
    resetStoreForTesting();
  });

  it("lists all three seeded services with initial counts and memory mode", async () => {
    const res = await listServicesSummary();
    expect(res.storageMode).toBe("memory");
    expect(res.services.map((s) => s.slug)).toEqual([
      "hospital-opd",
      "bank",
      "college-office",
    ]);
    expect(res.services[0].nowServingCode).toBe("H-003");
    expect(res.services[0].waitingCount).toBe(2);
    expect(res.services[0].estimatedWaitMinutes).toBe(12);
  });

  it("generates unique atomic sequence numbers under concurrent bookings", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        bookToken({
          serviceSlug: "bank",
          name: `Customer ${idx + 1}`,
          browserId: `browser-concurrent-${idx}-1234`,
        })
      )
    );

    const codes = results.map((r) => r.token.code);
    expect(new Set(codes).size).toBe(8);
    expect(codes).toEqual([
      "B-006",
      "B-007",
      "B-008",
      "B-009",
      "B-010",
      "B-011",
      "B-012",
      "B-013",
    ]);
    // Public token payload must omit internal browserId
    expect("browserId" in results[0].token).toBe(false);
  });

  it("enforces one active token per browser per service", async () => {
    const first = await bookToken({
      serviceSlug: "hospital-opd",
      name: "Asha",
      browserId: "browser-unique-1111",
    });
    expect(first.token.code).toBe("H-006");
    expect(first.peopleAhead).toBe(3);
    expect(first.estimatedWaitMinutes).toBe(18);

    await expect(
      bookToken({
        serviceSlug: "hospital-opd",
        name: "Asha Again",
        browserId: "browser-unique-1111",
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "DUPLICATE_ACTIVE_TOKEN",
      existingTokenId: first.token.id,
    });

    // Same browser CAN book a different service
    const otherService = await bookToken({
      serviceSlug: "college-office",
      name: "Asha",
      browserId: "browser-unique-1111",
    });
    expect(otherService.token.code).toBe("C-006");
  });

  it("allows finding and cancelling own active token, but blocks other browsers", async () => {
    const booked = await bookToken({
      serviceSlug: "college-office",
      name: "Rahul",
      browserId: "owner-browser-9999",
    });

    const found = await findActiveTokenForBrowser(
      "college-office",
      "owner-browser-9999"
    );
    expect(found?.token.id).toBe(booked.token.id);

    await expect(
      cancelToken(booked.token.id, "attacker-browser-0000")
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    await expect(cancelToken(booked.token.id)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });

    const cancelled = await cancelToken(
      booked.token.id,
      "owner-browser-9999"
    );
    expect(cancelled.token.status).toBe("cancelled");

    await expect(
      cancelToken(booked.token.id, "owner-browser-9999")
    ).rejects.toMatchObject({ status: 409, code: "INVALID_STATE" });
  });

  it("handles staff call_next, priority_token, skip, recall, complete, and pause", async () => {
    const booked = await bookToken({
      serviceSlug: "hospital-opd",
      name: "Regular Guest",
      browserId: "regular-browser-1234",
    });

    // Staff pauses queue -> new non-priority bookings blocked
    const paused = await performStaffAction({
      slug: "hospital-opd",
      action: "toggle_pause",
    });
    expect(paused.service.paused).toBe(true);

    await expect(
      bookToken({
        serviceSlug: "hospital-opd",
        name: "Late Guest",
        browserId: "late-browser-5678",
      })
    ).rejects.toBeInstanceOf(StoreError);

    // Issue priority token -> jumps to front of waiting queue
    const withPriority = await performStaffAction({
      slug: "hospital-opd",
      action: "priority_token",
      name: "Urgent Patient",
    });
    expect(withPriority.waitingQueue[0].name).toBe("Urgent Patient");
    expect(withPriority.waitingQueue[0].priority).toBe(true);

    // Call next -> completes H-003 and calls priority H-007
    const calledPriority = await performStaffAction({
      slug: "hospital-opd",
      action: "call_next",
    });
    expect(calledPriority.nowServingToken?.name).toBe("Urgent Patient");
    expect(calledPriority.analytics.servedToday).toBe(3);

    // Skip current token and recall it
    const skipped = await performStaffAction({
      slug: "hospital-opd",
      action: "skip",
    });
    expect(skipped.nowServingToken).toBeNull();
    expect(skipped.analytics.skippedToday).toBe(1);

    const skippedId = calledPriority.nowServingToken!.id;
    const recalled = await performStaffAction({
      slug: "hospital-opd",
      action: "recall",
      tokenId: skippedId,
    });
    expect(recalled.nowServingToken?.id).toBe(skippedId);
    expect(recalled.nowServingToken?.recalledAt).not.toBeNull();

    // Complete current, then call_next through remaining waiting tokens to reach booked token
    await performStaffAction({ slug: "hospital-opd", action: "complete" });
    await performStaffAction({ slug: "hospital-opd", action: "call_next" }); // H-004
    await performStaffAction({ slug: "hospital-opd", action: "call_next" }); // H-005
    await performStaffAction({ slug: "hospital-opd", action: "call_next" }); // H-006

    const status = await getTokenStatus(booked.token.id);
    expect(status.token.status).toBe("called");
    expect(status.peopleAhead).toBe(0);
    expect(status.estimatedWaitMinutes).toBe(0);

    const staffSnapshot = await getStaffServiceState("hospital-opd");
    expect(staffSnapshot.nowServingToken?.id).toBe(booked.token.id);

    const display = await getServiceDisplayData("hospital-opd");
    expect(display.service.nowServingCode).toBe(booked.token.code);
  });

  it("throws clear StoreError for missing token or empty queue actions", async () => {
    await expect(getTokenStatus("nonexistent-token")).rejects.toMatchObject({
      status: 404,
      code: "TOKEN_NOT_FOUND",
    });

    // Clear current & waiting tokens in bank
    await performStaffAction({ slug: "bank", action: "complete" });
    await performStaffAction({ slug: "bank", action: "call_next" });
    await performStaffAction({ slug: "bank", action: "call_next" });
    await performStaffAction({ slug: "bank", action: "complete" });

    await expect(
      performStaffAction({ slug: "bank", action: "call_next" })
    ).rejects.toMatchObject({ status: 400, code: "QUEUE_EMPTY" });

    await expect(
      performStaffAction({ slug: "bank", action: "complete" })
    ).rejects.toMatchObject({ status: 400, code: "NO_ACTIVE_TOKEN" });
  });
});
