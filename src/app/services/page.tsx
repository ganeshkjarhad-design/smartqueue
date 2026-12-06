"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { formatWaitLabel } from "@/lib/client";
import type { ServicePublicSummary, StorageMode } from "@/lib/types";

export default function ServicesPage() {
  const [services, setServices] = useState<ServicePublicSummary[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>("memory");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await fetch("/api/services", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load queues");
        const data = (await res.json()) as {
          services: ServicePublicSummary[];
          storageMode: StorageMode;
        };
        if (mounted) {
          setServices(data.services);
          setStorageMode(data.storageMode);
          setError(null);
          setLoading(false);
        }
      } catch {
        if (mounted) {
          setError("Could not reach queue server. Retrying...");
          setLoading(false);
        }
      }
    };

    load();
    const id = setInterval(load, 3000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col aurora-backdrop">
      <SiteHeader variant="page" />

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-cyanGlow">
              Active Services
            </p>
            <h1 className="mt-2 font-display text-5xl sm:text-6xl tracking-tight">
              Choose your counter
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[var(--text-muted)]">
              Live wait estimates refresh every 3 seconds. Book one active token
              per counter directly from your browser.
            </p>
          </div>
          <DemoStoreNotice storageMode={storageMode} />
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : (
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {services.map((svc) => (
              <section
                key={svc.slug}
                aria-label={svc.name}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold text-black"
                      style={{ backgroundColor: svc.accentHex }}
                    >
                      {svc.prefix}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        svc.paused
                          ? "bg-amber-400/15 text-amber-300"
                          : "bg-emerald-400/15 text-emerald-300"
                      }`}
                    >
                      {svc.paused ? "Queue Paused" : "Accepting Tokens"}
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-3xl">{svc.name}</h2>
                  <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {svc.location} · ~{svc.avgServiceMinutes} min/person
                  </p>
                  <p className="mt-3 text-sm text-[var(--text-muted)]">
                    {svc.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-black/20 p-3">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Serving
                      </div>
                      <div className="mt-0.5 font-display text-2xl">
                        {svc.nowServingCode}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/20 p-3">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Waiting
                      </div>
                      <div className="mt-0.5 font-display text-2xl">
                        {svc.waitingCount}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/20 p-3">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Est. Wait
                      </div>
                      <div className="mt-0.5 font-display text-2xl">
                        {formatWaitLabel(svc.estimatedWaitMinutes)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex gap-2.5">
                    <Link
                      href={`/book/${svc.slug}`}
                      className="flex-1 rounded-full bg-[var(--pill-bg)] py-2.5 text-center text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90"
                    >
                      Book a token
                    </Link>
                    <Link
                      href={`/display/${svc.slug}`}
                      className="rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-sm transition hover:border-cyanGlow/60"
                    >
                      TV Board
                    </Link>
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
