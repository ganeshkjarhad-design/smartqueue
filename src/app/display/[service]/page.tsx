"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { FlipDigits } from "@/components/FlipDigits";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { ambientAudio } from "@/lib/audio";
import { formatWaitLabel } from "@/lib/client";
import { isValidServiceSlug } from "@/lib/services-config";
import type { ServiceDisplayData } from "@/lib/types";

export default function DisplayBoardPage() {
  const params = useParams<{ service: string }>();
  const serviceParam = params?.service ?? "";
  const valid = isValidServiceSlug(serviceParam);

  const [data, setData] = useState<ServiceDisplayData | null>(null);
  const [chimeEnabled, setChimeEnabled] = useState(false);
  const lastServingRef = useRef<string>("");

  useEffect(() => {
    if (!valid) return;
    let mounted = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/services/${serviceParam}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as ServiceDisplayData;
        if (!mounted) return;

        const nextCode = json.service.nowServingCode;
        if (
          lastServingRef.current &&
          nextCode !== "---" &&
          lastServingRef.current !== nextCode &&
          chimeEnabled
        ) {
          ambientAudio.playChime("called");
        }
        lastServingRef.current = nextCode;
        setData(json);
      } catch {
        // Retry every 3 seconds
      }
    };

    load();
    const id = setInterval(load, 3000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, [serviceParam, valid, chimeEnabled]);

  if (!valid) {
    return (
      <main className="min-h-screen aurora-backdrop flex flex-col items-center justify-center p-8 text-center">
        <h1 className="font-display text-5xl">Unknown Display Board</h1>
        <Link
          href="/services"
          className="mt-6 rounded-full bg-[var(--pill-bg)] px-6 py-3 text-sm font-medium text-[var(--pill-text)]"
        >
          Go to Services
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-screen aurora-backdrop flex flex-col justify-between p-6 sm:p-10">
      {/* Top Header */}
      <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-lg font-medium"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-cyanGlow shadow-[0_0_12px_#22d3ee]" />
            <span>SmartQueue</span>
          </Link>
          <span className="text-[var(--text-muted)]">/</span>
          <span className="text-sm uppercase tracking-[0.16em] text-[var(--text-muted)]">
            {data?.service.name ?? serviceParam}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DemoStoreNotice storageMode={data?.storageMode} />
          <button
            type="button"
            aria-pressed={chimeEnabled}
            onClick={() => setChimeEnabled((v) => !v)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs uppercase tracking-[0.14em] transition hover:border-cyanGlow/60"
          >
            Lobby chime: {chimeEnabled ? "On" : "Off"}
          </button>
          <Link
            href={`/book/${serviceParam}`}
            className="rounded-full bg-[var(--pill-bg)] px-5 py-2 text-xs font-medium uppercase tracking-[0.14em] text-[var(--pill-text)]"
          >
            Book token
          </Link>
        </div>
      </header>

      {/* Main Huge TV Board */}
      <main
        id="main-content"
        className="mx-auto my-8 grid w-full max-w-7xl gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-center"
      >
        <section
          aria-label="Now serving board"
          className="flex flex-col items-center justify-center rounded-[2rem] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 sm:py-16 text-center backdrop-blur-xl"
        >
          <div className="flex items-center gap-3">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                data?.service.paused
                  ? "bg-amber-400"
                  : "bg-emerald-400 animate-pulse"
              }`}
            />
            <span className="text-sm sm:text-base uppercase tracking-[0.26em] text-[var(--text-muted)]">
              {data?.service.paused ? "Queue Paused" : "Now Serving"}
            </span>
          </div>

          <div className="mt-6 sm:mt-8">
            <FlipDigits
              value={data?.service.nowServingCode ?? "---"}
              size="xl"
              label={`Now serving at ${data?.service.name ?? serviceParam}`}
            />
          </div>

          <p className="mt-6 font-display text-3xl sm:text-4xl text-[var(--text-primary)]">
            {data?.nowServingToken
              ? `${data.nowServingToken.name} · Proceed to ${data.service.location}`
              : "Waiting for next token call"}
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-8 border-t border-[var(--border-subtle)] pt-6 text-center">
            <div>
              <div className="text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
                People Waiting
              </div>
              <div className="mt-1 font-display text-4xl">
                {data?.service.waitingCount ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
                Est. Wait
              </div>
              <div className="mt-1 font-display text-4xl">
                {formatWaitLabel(data?.service.estimatedWaitMinutes ?? 0)}
              </div>
            </div>
          </div>
        </section>

        {/* Next Up Column */}
        <aside
          aria-label="Next tokens in line"
          className="rounded-[2rem] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 backdrop-blur-xl"
        >
          <h2 className="font-display text-3xl tracking-tight">Next Up</h2>
          {!data || data.nextUpTokens.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-black/20 p-6 text-center text-base text-[var(--text-muted)]">
              No tokens waiting in line.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {data.nextUpTokens.map((t, idx) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-black/25 px-5 py-4"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-[var(--text-muted)]">
                      #{idx + 1}
                    </span>
                    <span className="font-display text-3xl">{t.code}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-medium">{t.name}</div>
                    {t.priority && (
                      <span className="text-xs uppercase tracking-wider text-amber-300">
                        Priority
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </main>

      <footer className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
        <span>{data?.service.location ?? ""}</span>
        <span>Updates every 3 seconds</span>
      </footer>
    </div>
  );
}
