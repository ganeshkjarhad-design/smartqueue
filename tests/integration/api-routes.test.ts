// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { GET as getServices } from "@/app/api/services/route";
import { GET as getServiceDetail } from "@/app/api/services/[service]/route";
import { GET as lookupToken, POST as createToken } from "@/app/api/tokens/route";
import {
  DELETE as deleteToken,
  GET as getTokenById,
} from "@/app/api/tokens/[id]/route";
import { POST as verifyPinRoute } from "@/app/api/staff/verify/route";
import { GET as getStaffState } from "@/app/api/staff/[service]/route";
import { POST as postStaffAction } from "@/app/api/staff/[service]/action/route";
import { enforceRateLimit, handleApiError } from "@/lib/api-helpers";
import { resetStoreForTesting } from "@/lib/store";

describe("Next.js API route handlers integration", () => {
  beforeEach(() => {
    process.env.STAFF_PIN = "2468";
    resetStoreForTesting();
  });

  it("handles services listing, detail lookup, and 404 on unknown service", async () => {
    const listRes = await getServices(new Request("http://localhost/api/services"));
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.services).toHaveLength(3);

    const detailRes = await getServiceDetail(
      new Request("http://localhost/api/services/bank"),
      { params: Promise.resolve({ service: "bank" }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.service.slug).toBe("bank");
    expect(detailJson.nowServingToken.browserId).toBeUndefined();

    const notFound = await getServiceDetail(
      new Request("http://localhost/api/services/nope"),
      { params: Promise.resolve({ service: "nope" }) }
    );
    expect(notFound.status).toBe(404);
  });

  it("validates booking payloads, enforces one token per browser, and cancels safely", async () => {
    const badRes = await createToken(
      new Request("http://localhost/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          serviceSlug: "hospital-opd",
          name: "",
          browserId: "short",
        }),
      })
    );
    expect(badRes.status).toBe(400);

    const browserId = "integration-browser-12345";
    const createRes = await createToken(
      new Request("http://localhost/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          serviceSlug: "hospital-opd",
          name: "Priya",
          browserId,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.token.code).toBe("H-006");

    const lookupRes = await lookupToken(
      new Request(
        `http://localhost/api/tokens?service=hospital-opd&browserId=${browserId}`
      )
    );
    expect(lookupRes.status).toBe(200);
    const lookupJson = await lookupRes.json();
    expect(lookupJson.active.token.id).toBe(created.token.id);

    const getRes = await getTokenById(
      new Request(`http://localhost/api/tokens/${created.token.id}`),
      { params: Promise.resolve({ id: created.token.id }) }
    );
    expect(getRes.status).toBe(200);

    const forbiddenDel = await deleteToken(
      new Request(`http://localhost/api/tokens/${created.token.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId: "wrong-browser-id-9999" }),
      }),
      { params: Promise.resolve({ id: created.token.id }) }
    );
    expect(forbiddenDel.status).toBe(403);

    const okDel = await deleteToken(
      new Request(`http://localhost/api/tokens/${created.token.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId }),
      }),
      { params: Promise.resolve({ id: created.token.id }) }
    );
    expect(okDel.status).toBe(200);
    const delJson = await okDel.json();
    expect(delJson.token.status).toBe("cancelled");
  });

  it("protects staff routes with STAFF_PIN and advances queue on call_next", async () => {
    const wrongPin = await verifyPinRoute(
      new Request("http://localhost/api/staff/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.9" },
        body: JSON.stringify({ pin: "0000" }),
      })
    );
    expect(wrongPin.status).toBe(401);

    const rightPin = await verifyPinRoute(
      new Request("http://localhost/api/staff/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.9" },
        body: JSON.stringify({ pin: "2468" }),
      })
    );
    expect(rightPin.status).toBe(200);

    const unauthStaff = await getStaffState(
      new Request("http://localhost/api/staff/college-office"),
      { params: Promise.resolve({ service: "college-office" }) }
    );
    expect(unauthStaff.status).toBe(401);

    const badServiceStaff = await getStaffState(
      new Request("http://localhost/api/staff/unknown", {
        headers: { "x-staff-pin": "2468" },
      }),
      { params: Promise.resolve({ service: "unknown" }) }
    );
    expect(badServiceStaff.status).toBe(404);

    const authStaff = await getStaffState(
      new Request("http://localhost/api/staff/college-office", {
        headers: { "x-staff-pin": "2468" },
      }),
      { params: Promise.resolve({ service: "college-office" }) }
    );
    expect(authStaff.status).toBe(200);
    const initial = await authStaff.json();
    expect(initial.service.nowServingCode).toBe("C-003");

    const actionRes = await postStaffAction(
      new Request("http://localhost/api/staff/college-office/action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": "2468",
        },
        body: JSON.stringify({ action: "call_next" }),
      }),
      { params: Promise.resolve({ service: "college-office" }) }
    );
    expect(actionRes.status).toBe(200);
    const updated = await actionRes.json();
    expect(updated.service.nowServingCode).toBe("C-004");
    expect(updated.analytics.servedToday).toBe(3);
  });

  it("enforces rate limits with 429 and maps unexpected errors to 500", async () => {
    const req = new Request("http://localhost/api/test", {
      headers: { "x-forwarded-for": "192.0.2.55" },
    });
    expect(enforceRateLimit(req, "test-rl-api", 1, 60_000)).toBeNull();
    const blocked = enforceRateLimit(req, "test-rl-api", 1, 60_000);
    expect(blocked?.status).toBe(429);

    const errRes = handleApiError(new Error("boom"));
    expect(errRes.status).toBe(500);
  });
});
