"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { formatWaitLabel, getBrowserId } from "@/lib/client";
import { isValidServiceSlug, SERVICE_MAP } from "@/lib/services-config";
import type {
  ServiceDisplayData,
  TokenStatusResponse,
} from "@/lib/types";

export default function BookServicePage() {
  const params = useParams<{ service: string }>();
  const serviceParam = params?.service ?? "";
  const valid = isValidServiceSlug(serviceParam);
  const serviceConfig = valid ? SERVICE_MAP[serviceParam] : null;

  const [browserId, setBrowserId] = useState("");
  const [name, setName] = useState("");
  const [displayData, setDisplayData] = useState<ServiceDisplayData | null>(null);
  const [activeToken, setActiveToken] = useState<TokenStatusResponse | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setBrowserId(getBrowserId());
  }, []);

  const refreshData = useCallback(async () => {
    if (!valid) return;
    try {
      const bid = getBrowserId();
      const [svcRes, activeRes] = await Promise.all([
        fetch(`/api/services/${serviceParam}`, { cache: "no-store" }),
        bid
          ? fetch(
              `/api/tokens?service=${encodeURIComponent(serviceParam)}&browserId=${encodeURIComponent(bid)}`,
              { cache: "no-store" }
            )
          : Promise.resolve(null),
      ]);

      if (svcRes.ok) {
        const svcJson = (await svcRes.json()) as ServiceDisplayData;
        setDisplayData(svcJson);
      }
      if (activeRes && activeRes.ok) {
        const activeJson = (await activeRes.json()) as {
          active: TokenStatusResponse | null;
        };
        setActiveToken(activeJson.active);
      }
    } catch {
      // Keep prior state on transient network hiccup
    } finally {
      setLoading(false);
    }
  }, [serviceParam, valid]);

  useEffect(() => {
    if (!valid) {
      setLoading(false);
      return;
    }
    refreshData();
    const id = setInterval(refreshData, 3000);
    return () => clearInterval(id);
  }, [refreshData, valid]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setError(null);
    setSubmitting(true);

    try {
      const bid = browserId || getBrowserId();
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceSlug: serviceParam,
          name: name.trim() || "Guest",
          browserId: bid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not book token.");
        if (res.status === 409 && data.existingTokenId) {
          await refreshData();
        }
        return;
      }
      setActiveToken(data as TokenStatusResponse);
      setName("");
      await refreshData();
    } catch {
      setError("Network error while booking your token.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!activeToken) return;
    setCancelling(true);
    setError(null);
    try {
      const bid = browserId || getBrowserId();
      const res = await fetch(`/api/tokens/${activeToken.token.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId: bid }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not cancel token.");
        return;
      }
      setActiveToken(null);
      await refreshData();
    } catch {
      setError("Network error while cancelling token.");
    } finally {
      setCancelling(false);
    }
  };

  if (!valid || !serviceConfig) {
    return (
      <div className="min-h-screen flex flex-col aurora-backdrop">
        <SiteHeader variant="page" />
        <main id="main-content" className="mx-auto max-w-xl flex-1 px-5 py-20 text-center">
          <h1 className="font-display text-5xl">Service not found</h1>
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            Choose from Hospital OPD, City Bank, or College Office.
          </p>
          <Link
            href="/services"
            className="mt-6 inline-block rounded-full bg-[var(--pill-bg)] px-6 py-3 text-sm font-medium text-[var(--pill-text)]"
          >
            Browse services
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const svcSummary = displayData?.service;
  const peopleAheadIfBooked = svcSummary
    ? svcSummary.waitingCount + (displayData?.nowServingToken ? 1 : 0)
    : 0;
  const estWaitIfBooked = peopleAheadIfBooked * serviceConfig.avgServiceMinutes;

  return (
    <div className="min-h-screen flex flex-col aurora-backdrop">
      <SiteHeader variant="page" />

      <main
        id="main-content"
        className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/services"
            className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ← All services
          </Link>
          <DemoStoreNotice storageMode={displayData?.storageMode} />
        </div>

        <div className="mt-6 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 backdrop-blur-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-black"
                style={{ backgroundColor: serviceConfig.accentHex }}
              >
                {serviceConfig.prefix}
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl tracking-tight">
                {serviceConfig.name}
              </h1>
              <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
                {serviceConfig.location} · ~{serviceConfig.avgServiceMinutes} min/token
              </p>
            </div>

            <Link
              href={`/display/${serviceConfig.slug}`}
              className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs uppercase tracking-[0.14em] transition hover:border-cyanGlow/60"
            >
              Open TV Board
            </Link>
          </div>

          {/* Live queue snapshot */}
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-black/20 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Now Serving
              </div>
              <div className="mt-1 font-display text-2xl sm:text-3xl">
                {svcSummary?.nowServingCode ?? "---"}
              </div>
            </div>
            <div className="rounded-2xl bg-black/20 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                People Ahead
              </div>
              <div className="mt-1 font-display text-2xl sm:text-3xl">
                {activeToken ? activeToken.peopleAhead : peopleAheadIfBooked}
              </div>
            </div>
            <div className="rounded-2xl bg-black/20 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Est. Wait
              </div>
              <div className="mt-1 font-display text-2xl sm:text-3xl">
                {formatWaitLabel(
                  activeToken ? activeToken.estimatedWaitMinutes : estWaitIfBooked
                )}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="mt-8 h-36 animate-pulse rounded-2xl bg-black/20" />
          ) : activeToken ? (
            <div className="mt-7 rounded-2xl border border-cyanGlow/35 bg-cyanGlow/5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-cyanGlow">
                    Your Active Token
                  </p>
                  <p className="mt-1 font-display text-5xl sm:text-6xl">
                    {activeToken.token.code}
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    Name: {activeToken.token.name} · Status:{" "}
                    <span className="font-medium capitalize text-[var(--text-primary)]">
                      {activeToken.token.status}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:items-end">
                  <Link
                    href={`/token/${activeToken.token.id}`}
                    className="rounded-full bg-[var(--pill-bg)] px-6 py-3 text-center text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90"
                  >
                    Open live token page →
                  </Link>
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={cancelling}
                    className="rounded-full border border-rose-400/40 px-5 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-50"
                  >
                    {cancelling ? "Cancelling..." : "Cancel token"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBook} className="mt-7 space-y-5">
              {svcSummary?.paused && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
                >
                  This queue is currently paused by staff. New bookings will open
                  when resumed.
                </div>
              )}

              <div>
                <label
                  htmlFor="visitor-name"
                  className="block text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]"
                >
                  Your name or initials
                </label>
                <input
                  id="visitor-name"
                  type="text"
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ananya S."
                  className="mt-2 w-full rounded-2xl border border-[var(--border-subtle)] bg-black/25 px-4 py-3.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <p className="text-xs text-[var(--text-muted)]">
                  One active token per browser for {serviceConfig.name}.
                </p>
                <button
                  type="submit"
                  disabled={submitting || Boolean(svcSummary?.paused)}
                  className="rounded-full bg-[var(--pill-bg)] px-7 py-3.5 text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {submitting ? "Booking token..." : "Confirm & book token"}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
