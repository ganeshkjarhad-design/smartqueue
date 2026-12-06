"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { SERVICES } from "@/lib/services-config";
import type { ServiceSlug, StaffServiceResponse } from "@/lib/types";

const PIN_STORAGE_KEY = "smartqueue_staff_pin";

export default function StaffPage() {
  const [pinInput, setPinInput] = useState("");
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [activeService, setActiveService] =
    useState<ServiceSlug>("hospital-opd");
  const [state, setState] = useState<StaffServiceResponse | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [priorityName, setPriorityName] = useState("");

  useEffect(() => {
    const saved = window.sessionStorage.getItem(PIN_STORAGE_KEY);
    if (saved) {
      setVerifiedPin(saved);
    }
  }, []);

  const fetchStaffState = useCallback(
    async (pin: string, slug: ServiceSlug) => {
      try {
        const res = await fetch(`/api/staff/${slug}`, {
          headers: { "x-staff-pin": pin },
          cache: "no-store",
        });
        if (res.status === 401) {
          window.sessionStorage.removeItem(PIN_STORAGE_KEY);
          setVerifiedPin(null);
          setPinError("Session expired or invalid PIN.");
          return;
        }
        if (!res.ok) return;
        const json = (await res.json()) as StaffServiceResponse;
        setState(json);
      } catch {
        // Retry on next tick
      }
    },
    []
  );

  useEffect(() => {
    if (!verifiedPin) return;
    fetchStaffState(verifiedPin, activeService);
    const id = setInterval(
      () => fetchStaffState(verifiedPin, activeService),
      3000
    );
    return () => clearInterval(id);
  }, [verifiedPin, activeService, fetchStaffState]);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setVerifying(true);
    try {
      const res = await fetch("/api/staff/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPinError(json.error || "Invalid PIN.");
        return;
      }
      const cleanPin = pinInput.trim();
      window.sessionStorage.setItem(PIN_STORAGE_KEY, cleanPin);
      setVerifiedPin(cleanPin);
      setPinInput("");
    } catch {
      setPinError("Network error verifying PIN.");
    } finally {
      setVerifying(false);
    }
  };

  const runAction = async (
    action:
      | "call_next"
      | "complete"
      | "skip"
      | "recall"
      | "toggle_pause"
      | "priority_token",
    extra?: { tokenId?: string; name?: string }
  ) => {
    if (!verifiedPin) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await fetch(`/api/staff/${activeService}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": verifiedPin,
        },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Action failed.");
        return;
      }
      setState(json as StaffServiceResponse);
      if (action === "priority_token") {
        setPriorityName("");
      }
    } catch {
      setActionError("Network error executing queue action.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleLock = () => {
    window.sessionStorage.removeItem(PIN_STORAGE_KEY);
    setVerifiedPin(null);
    setState(null);
  };

  return (
    <div className="min-h-screen flex flex-col aurora-backdrop">
      <SiteHeader variant="page" />

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-10"
      >
        {!verifiedPin ? (
          <div className="mx-auto max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 backdrop-blur-md">
            <p className="text-xs uppercase tracking-[0.2em] text-cyanGlow">
              Staff Console
            </p>
            <h1 className="mt-2 font-display text-4xl">Enter Staff PIN</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Protected counter controls for calling, completing, skipping, and
              pausing queues.
            </p>

            {pinError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200"
              >
                {pinError}
              </div>
            )}

            <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="staff-pin"
                  className="block text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]"
                >
                  4-Digit PIN
                </label>
                <input
                  id="staff-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••"
                  className="mt-2 w-full rounded-2xl border border-[var(--border-subtle)] bg-black/25 px-4 py-3 text-center font-display text-2xl tracking-[0.35em]"
                />
              </div>
              <button
                type="submit"
                disabled={verifying}
                className="w-full rounded-full bg-[var(--pill-bg)] py-3 text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90 disabled:opacity-50"
              >
                {verifying ? "Checking PIN..." : "Unlock dashboard"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-cyanGlow">
                  Staff Queue Console
                </p>
                <h1 className="mt-1 font-display text-4xl sm:text-5xl">
                  Counter Operations
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <DemoStoreNotice storageMode={state?.storageMode} />
                <Link
                  href={`/display/${activeService}`}
                  className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs uppercase tracking-[0.14em] hover:border-cyanGlow/60"
                >
                  Open TV Board
                </Link>
                <button
                  type="button"
                  onClick={handleLock}
                  className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs uppercase tracking-[0.14em] hover:border-rose-400/60"
                >
                  Lock
                </button>
              </div>
            </div>

            {/* Service Tabs */}
            <div
              role="tablist"
              aria-label="Select service counter"
              className="flex flex-wrap gap-2.5"
            >
              {SERVICES.map((svc) => {
                const selected = svc.slug === activeService;
                return (
                  <button
                    key={svc.slug}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    onClick={() => {
                      setActionError(null);
                      setActiveService(svc.slug);
                    }}
                    className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${
                      selected
                        ? "bg-[var(--pill-bg)] text-[var(--pill-text)]"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-cyanGlow/50"
                    }`}
                  >
                    {svc.name}
                  </button>
                );
              })}
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                {actionError}
              </div>
            )}

            {/* Analytics Cards */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  Served Today
                </div>
                <div className="mt-1 font-display text-4xl">
                  {state?.analytics.servedToday ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  Avg Wait
                </div>
                <div className="mt-1 font-display text-4xl">
                  {state ? `${state.analytics.avgWaitMinutes}m` : "—"}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  Waiting Now
                </div>
                <div className="mt-1 font-display text-4xl">
                  {state?.analytics.waitingCount ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  Skipped Today
                </div>
                <div className="mt-1 font-display text-4xl">
                  {state?.analytics.skippedToday ?? 0}
                </div>
              </div>
            </div>

            {/* Active Counter + Controls */}
            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <section
                aria-label="Current token controls"
                className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    Now Serving ({state?.service.name ?? activeService})
                  </span>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => runAction("toggle_pause")}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                      state?.service.paused
                        ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                        : "border border-[var(--border-subtle)] hover:border-amber-400/50"
                    }`}
                  >
                    {state?.service.paused ? "Resume Queue" : "Pause Queue"}
                  </button>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-black/25 p-5">
                  <div>
                    <div className="font-display text-6xl tracking-tight">
                      {state?.nowServingToken?.code ?? "---"}
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                      {state?.nowServingToken
                        ? `Visitor: ${state.nowServingToken.name}${
                            state.nowServingToken.priority ? " (Priority)" : ""
                          }`
                        : "Counter idle — press Call Next to serve"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => runAction("call_next")}
                      className="rounded-full bg-[var(--pill-bg)] px-5 py-2.5 text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      Call Next
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || !state?.nowServingToken}
                      onClick={() => runAction("complete")}
                      className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-sm font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || !state?.nowServingToken}
                      onClick={() => runAction("recall")}
                      className="rounded-full border border-cyanGlow/45 bg-cyanGlow/15 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyanGlow/25 disabled:opacity-40"
                    >
                      Recall
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || !state?.nowServingToken}
                      onClick={() => runAction("skip")}
                      className="rounded-full border border-rose-400/45 bg-rose-500/15 px-4 py-2.5 text-sm font-medium text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-40"
                    >
                      Skip
                    </button>
                  </div>
                </div>

                {/* Issue Priority Token */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction("priority_token", {
                      name: priorityName.trim() || "Priority Guest",
                    });
                  }}
                  className="mt-6 flex flex-wrap gap-3 border-t border-[var(--border-subtle)] pt-5"
                >
                  <label htmlFor="priority-name" className="sr-only">
                    Priority visitor name
                  </label>
                  <input
                    id="priority-name"
                    type="text"
                    maxLength={40}
                    value={priorityName}
                    onChange={(e) => setPriorityName(e.target.value)}
                    placeholder="Urgent / Priority visitor name"
                    className="flex-1 min-w-[200px] rounded-full border border-[var(--border-subtle)] bg-black/20 px-4 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="rounded-full border border-amber-400/50 bg-amber-400/15 px-5 py-2.5 text-sm font-medium text-amber-200 transition hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    + Issue Priority Token
                  </button>
                </form>
              </section>

              {/* Waiting Queue List */}
              <section
                aria-label="Waiting queue"
                className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur-md"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl">
                    Waiting Queue ({state?.waitingQueue.length ?? 0})
                  </h2>
                  <span className="text-xs text-[var(--text-muted)]">
                    Priority tokens float to top
                  </span>
                </div>

                {!state || state.waitingQueue.length === 0 ? (
                  <p className="mt-6 rounded-2xl bg-black/20 p-5 text-center text-sm text-[var(--text-muted)]">
                    No tokens waiting right now.
                  </p>
                ) : (
                  <ul className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                    {state.waitingQueue.map((t, index) => (
                      <li
                        key={t.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-black/20 px-4 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-[var(--text-muted)] w-5">
                            #{index + 1}
                          </span>
                          <span className="font-display text-xl">{t.code}</span>
                          <span className="text-sm">{t.name}</span>
                          {t.priority && (
                            <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                              Priority
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/token/${t.id}`}
                            className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs hover:border-cyanGlow/60"
                          >
                            Live
                          </Link>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction("skip", { tokenId: t.id })
                            }
                            className="rounded-full border border-rose-400/35 px-3 py-1 text-xs text-rose-300 hover:bg-rose-500/15"
                          >
                            Skip
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Recent History */}
            <section
              aria-label="Recent token history"
              className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur-md"
            >
              <h2 className="font-display text-2xl">Recent Activity</h2>
              {!state || state.recentHistory.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  No completed or skipped tokens yet.
                </p>
              ) : (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {state.recentHistory.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-black/20 px-4 py-3 text-sm"
                    >
                      <div>
                        <span className="font-display text-lg">{t.code}</span>
                        <span className="ml-2 text-[var(--text-muted)]">
                          {t.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs capitalize text-[var(--text-muted)]">
                          {t.status}
                        </span>
                        {t.status === "skipped" && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction("recall", { tokenId: t.id })
                            }
                            className="rounded-full border border-cyanGlow/40 px-2.5 py-0.5 text-xs text-cyan-200 hover:bg-cyanGlow/15"
                          >
                            Recall
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
