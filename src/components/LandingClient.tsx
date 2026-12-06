"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ValleyCanvas } from "@/components/three/ValleyCanvas";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { ambientAudio } from "@/lib/audio";
import { formatWaitLabel } from "@/lib/client";
import type { ServicePublicSummary, StorageMode } from "@/lib/types";

interface LandingClientProps {
  initialServices: ServicePublicSummary[];
  initialStorageMode: StorageMode;
}

const FAQ_ITEMS = [
  {
    q: "Do visitors need an account or app download?",
    a: "No. Visitors pick a counter, enter their name or initials, and receive a live web token immediately. Each browser gets one active token per service.",
  },
  {
    q: "How does the glowing flower represent my turn?",
    a: "Every token is a flower in the night valley. On your live token screen, your personal flower opens from a tight bud into full bloom as people ahead of you are served.",
  },
  {
    q: "How do alerts work if I leave the tab open?",
    a: "SmartQueue polls every 3 seconds and triggers a Web Audio chime plus an optional browser notification when you are 3 tokens away and again when your number is called.",
  },
  {
    q: "How do staff run the queue?",
    a: "Staff open the PIN-protected Staff Dashboard to call the next token, mark complete, skip, recall, pause/resume intake, or issue priority tokens.",
  },
];

export function LandingClient({
  initialServices,
  initialStorageMode,
}: LandingClientProps) {
  const [sceneReady, setSceneReady] = useState(false);
  const [uiVisible, setUiVisible] = useState(false);
  const [dispersed, setDispersed] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [services, setServices] = useState<ServicePublicSummary[]>(initialServices);
  const [storageMode, setStorageMode] = useState<StorageMode>(initialStorageMode);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const servicesRef = useRef<HTMLElement | null>(null);

  // Safety timeout so UI always fades in even if WebGL takes longer
  useEffect(() => {
    const timer = setTimeout(() => {
      setSceneReady(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!sceneReady) return;
    const t = setTimeout(() => setUiVisible(true), 180);
    return () => clearTimeout(t);
  }, [sceneReady]);

  // Poll live service counts every 3 seconds
  useEffect(() => {
    let active = true;
    const fetchServices = async () => {
      try {
        const res = await fetch("/api/services", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          services: ServicePublicSummary[];
          storageMode: StorageMode;
        };
        if (active && Array.isArray(data.services)) {
          setServices(data.services);
          setStorageMode(data.storageMode);
        }
      } catch {
        // Keep last known counts
      }
    };

    const interval = setInterval(fetchServices, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleDisperse = (active: boolean) => {
    setDispersed(active);
    ambientAudio.setMuffled(active);
  };

  const handleToggleAudio = async () => {
    const playing = await ambientAudio.toggle();
    setAudioOn(playing);
  };

  const scrollToServices = () => {
    servicesRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Black loader with pulsing dot that fades out once scene renders */}
      <div
        aria-hidden={sceneReady}
        className={`fixed inset-0 z-50 flex items-center justify-center bg-black transition-opacity duration-700 pointer-events-none ${
          sceneReady ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex flex-col items-center gap-3">
          <span className="h-3 w-3 rounded-full bg-cream animate-pulse shadow-[0_0_20px_rgba(245,239,226,0.7)]" />
          <span className="text-xs uppercase tracking-[0.22em] text-cream/60">
            Entering valley
          </span>
        </div>
      </div>

      {/* Full-screen interactive 3D hero */}
      <section
        aria-label="SmartQueue 3D Hero"
        className="relative h-screen min-h-[580px] w-full overflow-hidden bg-black text-cream"
      >
        <div className="absolute inset-0 z-0">
          <ValleyCanvas
            variant="hero"
            dispersed={dispersed}
            onReady={() => setSceneReady(true)}
          />
        </div>

        <SiteHeader variant="hero" visible={uiVisible} />

        {/* Centered Hero Content */}
        <div
          className={`relative z-20 flex h-full flex-col items-center justify-center px-5 text-center transition-all duration-700 ${
            uiVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
          }`}
        >
          <h1 className="hero-headline select-none">No more waiting.</h1>

          <p className="hero-caption mt-5 sm:mt-6 font-normal">
            Book a token.
            <br />
            Track your turn live.
          </p>

          <button
            type="button"
            onClick={scrollToServices}
            onMouseEnter={() => handleDisperse(true)}
            onMouseLeave={() => handleDisperse(false)}
            onFocus={() => handleDisperse(true)}
            onBlur={() => handleDisperse(false)}
            aria-label="Scroll to services"
            className="hero-arrow-btn mt-8 sm:mt-10 inline-flex items-center justify-center rounded-full"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14" />
              <path d="m19 12-7 7-7-7" />
            </svg>
          </button>
        </div>

        {/* Bottom-right desktop / centered mobile controls */}
        <div
          className={`absolute bottom-0 left-0 right-0 z-20 flex items-center justify-center min-[821px]:justify-end px-5 sm:px-10 pb-[max(20px,env(safe-area-inset-bottom))] sm:pb-7 transition-opacity duration-700 ${
            uiVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex items-center gap-4 text-xs uppercase tracking-[0.18em] text-cream/75">
            <span>Scroll to wander</span>
            <span className="h-4 w-px bg-cream/30" aria-hidden="true" />
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-pressed={audioOn}
              aria-label={audioOn ? "Mute ambient sound" : "Play ambient sound"}
              className="inline-flex items-center gap-2 rounded-full border border-cream/25 bg-black/40 px-3 py-1.5 text-cream transition hover:border-cream/60"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                {audioOn ? (
                  <>
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </>
                ) : (
                  <path d="m22 9-6 6m0-6 6 6" />
                )}
              </svg>
              <span>{audioOn ? "Sound on" : "Sound off"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Below the Fold */}
      <main id="main-content" className="relative z-10 bg-[var(--bg-primary)]">
        {/* Live Services Preview */}
        <section
          id="services"
          ref={servicesRef}
          className="mx-auto max-w-6xl px-5 py-20 sm:px-10"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-cyanGlow">
                Live Counters
              </p>
              <h2 className="mt-2 font-display text-4xl sm:text-5xl tracking-tight">
                Pick a queue and book in seconds
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <DemoStoreNotice storageMode={storageMode} />
              <Link
                href="/services"
                className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs uppercase tracking-[0.14em] transition hover:border-cyanGlow/60"
              >
                All services
              </Link>
            </div>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {services.map((svc, idx) => (
              <motion.article
                key={svc.slug}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-black"
                      style={{ backgroundColor: svc.accentHex }}
                    >
                      {svc.prefix}
                    </span>
                    {svc.paused ? (
                      <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-medium text-amber-300">
                        Paused
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Live
                      </span>
                    )}
                  </div>

                  <h3 className="mt-4 font-display text-3xl tracking-tight">
                    {svc.name}
                  </h3>
                  <p className="mt-1 text-xs uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {svc.location}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
                    {svc.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Serving
                      </div>
                      <div className="mt-0.5 font-display text-xl">
                        {svc.nowServingCode}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Waiting
                      </div>
                      <div className="mt-0.5 font-display text-xl">
                        {svc.waitingCount}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/20 p-2.5">
                      <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Est. Wait
                      </div>
                      <div className="mt-0.5 font-display text-xl">
                        {formatWaitLabel(svc.estimatedWaitMinutes)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2.5">
                    <Link
                      href={`/book/${svc.slug}`}
                      className="flex-1 rounded-full bg-[var(--pill-bg)] py-2.5 text-center text-sm font-medium text-[var(--pill-text)] transition hover:opacity-90"
                    >
                      Book token
                    </Link>
                    <Link
                      href={`/display/${svc.slug}`}
                      className="rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition hover:border-cyanGlow/60"
                    >
                      TV Board
                    </Link>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-y border-[var(--border-subtle)] bg-black/20"
        >
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-10">
            <p className="text-xs uppercase tracking-[0.2em] text-violetGlow">
              How It Works
            </p>
            <h2 className="mt-2 font-display text-4xl sm:text-5xl tracking-tight">
              Every token is a flower that blooms as your turn nears
            </h2>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "Book online",
                  body: "Select Hospital OPD, City Bank, or College Office. Get an atomic token number immediately with zero account creation.",
                },
                {
                  step: "02",
                  title: "Watch it bloom",
                  body: "Your live token page updates every 3 seconds. As people ahead finish, your glowing flower opens wider and your progress ring fills.",
                },
                {
                  step: "03",
                  title: "Arrive right on cue",
                  body: "Receive a sound chime and browser alert at 3 tokens away and when called—no more crowding lobby benches.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
                >
                  <span className="font-display text-3xl text-cyanGlow">
                    {item.step}
                  </span>
                  <h3 className="mt-3 font-display text-2xl">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Use Cases */}
        <section id="use-cases" className="mx-auto max-w-6xl px-5 py-20 sm:px-10">
          <p className="text-xs uppercase tracking-[0.2em] text-magentaGlow">
            Built For Real Queues
          </p>
          <h2 className="mt-2 font-display text-4xl sm:text-5xl tracking-tight">
            Hospitals, banks, and campuses
          </h2>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                label: "Hospital OPD",
                accent: "border-cyanGlow/35",
                text: "Patients wait comfortably in open air or at home instead of packed waiting rooms. Staff can issue priority tokens for urgent triage cases.",
              },
              {
                label: "City Bank",
                accent: "border-violetGlow/35",
                text: "Customers scan a lobby QR code or book ahead before lunch rush, while wall-mounted TV boards display crisp flip-style numbers.",
              },
              {
                label: "College Office",
                accent: "border-magentaGlow/35",
                text: "During admissions and exam fee deadlines, students keep studying in the library until their token chime alerts them.",
              },
            ].map((card) => (
              <div
                key={card.label}
                className={`rounded-2xl border ${card.accent} bg-[var(--bg-surface)] p-6`}
              >
                <h3 className="font-display text-2xl">{card.label}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                  {card.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-[var(--border-subtle)] bg-black/20"
        >
          <div className="mx-auto max-w-4xl px-5 py-20 sm:px-10">
            <p className="text-xs uppercase tracking-[0.2em] text-cyanGlow">
              FAQ
            </p>
            <h2 className="mt-2 font-display text-4xl sm:text-5xl tracking-tight">
              Common questions
            </h2>

            <div className="mt-8 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium"
                    >
                      <span>{item.q}</span>
                      <span
                        aria-hidden="true"
                        className="text-lg text-[var(--text-muted)]"
                      >
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-[var(--border-subtle)] px-5 py-4 text-sm leading-relaxed text-[var(--text-muted)]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
