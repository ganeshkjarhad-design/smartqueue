"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ValleyCanvas } from "@/components/three/ValleyCanvas";
import { SiteHeader } from "@/components/SiteHeader";
import { FlipDigits } from "@/components/FlipDigits";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { QrCodeCard } from "@/components/QrCodeCard";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { ambientAudio } from "@/lib/audio";
import { formatWaitLabel, getBrowserId } from "@/lib/client";
import type { TokenStatusResponse } from "@/lib/types";

export default function LiveTokenPage() {
  const params = useParams<{ id: string }>();
  const tokenId = params?.id ?? "";

  const [data, setData] = useState<TokenStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("default");
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const alertedNearRef = useRef(false);
  const alertedCalledKeyRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm("unsupported");
    }
  }, []);

  const fetchToken = useCallback(async () => {
    if (!tokenId) return;
    try {
      const res = await fetch(`/api/tokens/${encodeURIComponent(tokenId)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Token not found.");
        setLoading(false);
        return;
      }
      setData(json as TokenStatusResponse);
      setError(null);
      setLoading(false);
    } catch {
      setError("Connection hiccup — retrying every 3 seconds.");
      setLoading(false);
    }
  }, [tokenId]);

  useEffect(() => {
    fetchToken();
    const id = setInterval(fetchToken, 3000);
    return () => clearInterval(id);
  }, [fetchToken]);

  // Trigger alerts + chimes + confetti at 3 tokens away and when called
  useEffect(() => {
    if (!data) return;
    const { token, peopleAhead, service } = data;

    if (
      token.status === "waiting" &&
      peopleAhead > 0 &&
      peopleAhead <= 3 &&
      !alertedNearRef.current
    ) {
      alertedNearRef.current = true;
      setAlertBanner(
        `Heads up! Only ${peopleAhead} ${peopleAhead === 1 ? "token" : "tokens"} ahead of ${token.code}.`
      );
      ambientAudio.playChime("near");
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`SmartQueue · ${service.name}`, {
            body: `Token ${token.code} is ${peopleAhead} away. Please head toward ${service.location}.`,
          });
        } catch {
          // Ignore notification constructor issues on restricted contexts
        }
      }
    }

    if (token.status === "called") {
      const calledKey = `${token.calledAt ?? 0}-${token.recalledAt ?? 0}`;
      if (alertedCalledKeyRef.current !== calledKey) {
        alertedCalledKeyRef.current = calledKey;
        setShowConfetti(true);
        setAlertBanner(`It's your turn! Proceed to ${service.location}.`);
        ambientAudio.playChime("called");
        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(`Now Serving ${token.code}!`, {
              body: `Please proceed to ${service.name} (${service.location}).`,
            });
          } catch {
            // Ignore
          }
        }
      }
    }
  }, [data]);

  const requestNotifPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
    } catch {
      // Ignore
    }
  };

  const handleCancel = async () => {
    if (!data) return;
    setCancelling(true);
    try {
      const bid = getBrowserId();
      const res = await fetch(`/api/tokens/${data.token.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ browserId: bid }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not cancel token.");
        return;
      }
      setData(json as TokenStatusResponse);
    } catch {
      setError("Network error while cancelling token.");
    } finally {
      setCancelling(false);
    }
  };

  // Flower bloom progress: grows from bud (0.2) -> full bloom (1.0) as turn nears
  const bloomProgress = (() => {
    if (!data) return 0.35;
    if (data.token.status === "called" || data.token.status === "completed") {
      return 1;
    }
    if (data.token.status === "cancelled" || data.token.status === "skipped") {
      return 0.12;
    }
    return Math.max(0.22, Math.min(0.95, 1 - data.peopleAhead / 8));
  })();

  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - bloomProgress);

  return (
    <div className="relative min-h-screen overflow-hidden bg-black text-cream">
      {/* Smaller 3D valley with highlighted glowing token flower */}
      <div className="fixed inset-0 z-0 opacity-90">
        <ValleyCanvas variant="token" tokenProgress={bloomProgress} />
      </div>

      <ConfettiBurst active={showConfetti} />

      <div className="relative z-10 flex min-h-screen flex-col">
        <SiteHeader variant="hero" visible />

        <main
          id="main-content"
          className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 pb-14 pt-24 sm:px-10"
        >
          {loading ? (
            <div className="h-80 animate-pulse rounded-3xl border border-cream/15 bg-black/50 backdrop-blur-md" />
          ) : error && !data ? (
            <div className="rounded-3xl border border-rose-400/40 bg-black/70 p-8 text-center backdrop-blur-md">
              <h1 className="font-display text-4xl">Token unavailable</h1>
              <p className="mt-2 text-sm text-cream/75">{error}</p>
              <Link
                href="/services"
                className="mt-6 inline-block rounded-full bg-cream px-6 py-3 text-sm font-medium text-ink"
              >
                Back to services
              </Link>
            </div>
          ) : data ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-cyanGlow">
                    {data.service.name} · {data.service.location}
                  </p>
                  <p className="mt-0.5 text-xs text-cream/65">
                    Auto-refreshing every 3 seconds · Your flower blooms as your
                    turn gets closer
                  </p>
                </div>
                <DemoStoreNotice storageMode={data.storageMode} />
              </div>

              {alertBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-2xl border px-5 py-3.5 text-sm font-medium backdrop-blur-md ${
                    data.token.status === "called"
                      ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                      : "border-cyanGlow/50 bg-cyanGlow/15 text-cream"
                  }`}
                >
                  {alertBanner}
                </div>
              )}

              {notifPerm === "default" && data.token.status === "waiting" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream/20 bg-black/55 px-5 py-3 text-sm backdrop-blur-md">
                  <span className="text-cream/85">
                    Want a desktop/mobile notification when 3 tokens away or
                    called?
                  </span>
                  <button
                    type="button"
                    onClick={requestNotifPermission}
                    className="rounded-full bg-cream px-4 py-1.5 text-xs font-medium text-ink transition hover:opacity-90"
                  >
                    Enable alerts
                  </button>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
                {/* Primary Live Status Card */}
                <div className="rounded-3xl border border-cream/15 bg-black/60 p-6 sm:p-8 backdrop-blur-xl">
                  <div className="grid gap-6 sm:grid-cols-2 sm:items-center">
                    {/* Now Serving Flip Display */}
                    <div className="flex flex-col items-center rounded-2xl border border-cream/10 bg-white/[0.03] p-5 text-center">
                      <span className="text-xs uppercase tracking-[0.2em] text-cream/65">
                        Now Serving
                      </span>
                      <div className="mt-3">
                        <FlipDigits
                          value={data.nowServingCode}
                          size="lg"
                          label={`Now serving for ${data.service.name}`}
                        />
                      </div>
                      {data.service.paused && (
                        <span className="mt-3 rounded-full bg-amber-400/20 px-3 py-1 text-xs text-amber-200">
                          Queue paused
                        </span>
                      )}
                    </div>

                    {/* Progress Ring + Your Token */}
                    <div className="flex items-center justify-center gap-5">
                      <div className="relative flex h-32 w-32 items-center justify-center">
                        <svg
                          className="-rotate-90"
                          width="124"
                          height="124"
                          viewBox="0 0 124 124"
                          aria-hidden="true"
                        >
                          <circle
                            cx="62"
                            cy="62"
                            r={ringRadius}
                            fill="none"
                            stroke="rgba(245,239,226,0.14)"
                            strokeWidth="8"
                          />
                          <circle
                            cx="62"
                            cy="62"
                            r={ringRadius}
                            fill="none"
                            stroke="url(#bloomGrad)"
                            strokeWidth="8"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringDashOffset}
                            style={{ transition: "stroke-dashoffset 600ms ease" }}
                          />
                          <defs>
                            <linearGradient id="bloomGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#22d3ee" />
                              <stop offset="50%" stopColor="#a855f7" />
                              <stop offset="100%" stopColor="#ec4899" />
                            </linearGradient>
                          </defs>
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-[10px] uppercase tracking-[0.16em] text-cream/60">
                            Your Token
                          </span>
                          <span className="font-display text-3xl text-cream">
                            {data.token.code}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-2 rounded-full border border-cream/20 px-3 py-1 text-xs capitalize">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              data.token.status === "called"
                                ? "bg-emerald-400 animate-ping"
                                : data.token.status === "waiting"
                                  ? "bg-cyanGlow"
                                  : "bg-cream/40"
                            }`}
                          />
                          <span>{data.token.status}</span>
                        </div>
                        {data.token.priority && (
                          <div className="text-xs font-medium text-amber-300">
                            Priority token
                          </div>
                        )}
                        <p className="text-xs text-cream/70">
                          Holder: {data.token.name}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="mt-6 grid grid-cols-3 gap-3 border-t border-cream/10 pt-5 text-center">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-cream/60">
                        People Ahead
                      </div>
                      <div className="mt-1 font-display text-3xl">
                        {data.token.status === "waiting" ? data.peopleAhead : 0}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-cream/60">
                        Est. Wait
                      </div>
                      <div className="mt-1 font-display text-3xl">
                        {data.token.status === "called"
                          ? "Now"
                          : data.token.status === "waiting"
                            ? formatWaitLabel(data.estimatedWaitMinutes)
                            : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-cream/60">
                        Bloom
                      </div>
                      <div className="mt-1 font-display text-3xl">
                        {Math.round(bloomProgress * 100)}%
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-cream/10 pt-5">
                    <div className="flex flex-wrap gap-2.5">
                      <Link
                        href={`/display/${data.service.slug}`}
                        className="rounded-full border border-cream/25 px-4 py-2 text-xs uppercase tracking-[0.14em] text-cream hover:border-cream/60"
                      >
                        TV Board
                      </Link>
                      <Link
                        href={`/book/${data.service.slug}`}
                        className="rounded-full border border-cream/25 px-4 py-2 text-xs uppercase tracking-[0.14em] text-cream hover:border-cream/60"
                      >
                        Booking Page
                      </Link>
                    </div>

                    {(data.token.status === "waiting" ||
                      data.token.status === "called") && (
                      <button
                        type="button"
                        onClick={handleCancel}
                        disabled={cancelling}
                        className="rounded-full border border-rose-400/45 px-5 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        {cancelling ? "Cancelling..." : "Cancel token"}
                      </button>
                    )}
                  </div>
                </div>

                {/* QR Code Card */}
                <QrCodeCard
                  path={`/token/${data.token.id}`}
                  code={data.token.code}
                />
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
