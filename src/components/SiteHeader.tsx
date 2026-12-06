"use client";

import Link from "next/link";
import { useTheme } from "./ThemeProvider";

interface SiteHeaderProps {
  variant?: "hero" | "page";
  visible?: boolean;
}

export function SiteHeader({
  variant = "page",
  visible = true,
}: SiteHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const isHero = variant === "hero";

  return (
    <header
      className={`w-full z-30 transition-opacity duration-700 ${
        isHero ? "absolute top-0 left-0 right-0" : "relative"
      } ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
    >
      <div
        className={`mx-auto flex items-center justify-between px-5 sm:px-10 ${
          isHero ? "py-5 sm:py-[28px]" : "py-5 max-w-6xl"
        }`}
      >
        <Link
          href="/"
          className={`inline-flex items-center gap-2.5 font-medium tracking-tight transition-opacity hover:opacity-85 ${
            isHero ? "text-cream" : "text-[var(--text-primary)]"
          }`}
          style={{
            fontSize: isHero
              ? "clamp(20px, calc(26 * var(--u)), 28px)"
              : "22px",
            fontWeight: 500,
          }}
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-cyanGlow shadow-[0_0_12px_#22d3ee]"
          />
          <span>SmartQueue</span>
        </Link>

        <nav
          aria-label="Primary"
          className="flex items-center gap-5 sm:gap-7"
        >
          <Link
            href="/services"
            className={`hidden min-[821px]:inline-block uppercase transition-opacity hover:opacity-100 ${
              isHero
                ? "text-cream/85 hover:text-cream"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
            style={{
              fontSize: isHero
                ? "max(12px, calc(14.5 * var(--u)))"
                : "13px",
              letterSpacing: "0.16em",
            }}
          >
            Services
          </Link>
          <Link
            href="/#how-it-works"
            className={`hidden min-[821px]:inline-block uppercase transition-opacity hover:opacity-100 ${
              isHero
                ? "text-cream/85 hover:text-cream"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
            style={{
              fontSize: isHero
                ? "max(12px, calc(14.5 * var(--u)))"
                : "13px",
              letterSpacing: "0.16em",
            }}
          >
            How it works
          </Link>
          <Link
            href="/staff"
            className={`hidden min-[821px]:inline-block uppercase transition-opacity hover:opacity-100 ${
              isHero
                ? "text-cream/85 hover:text-cream"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
            style={{
              fontSize: isHero
                ? "max(12px, calc(14.5 * var(--u)))"
                : "13px",
              letterSpacing: "0.16em",
            }}
          >
            Staff
          </Link>

          {!isHero && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:border-cyanGlow/60"
            >
              {theme === "dark" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          )}

          <Link
            href="/services"
            className="inline-flex items-center justify-center rounded-full px-5 sm:px-6 font-medium transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]"
            style={{
              height: isHero ? "max(40px, calc(46 * var(--u)))" : "42px",
              backgroundColor: isHero ? "#f5efe2" : "var(--pill-bg)",
              color: isHero ? "#151510" : "var(--pill-text)",
              fontSize: isHero
                ? "max(13px, calc(14.5 * var(--u)))"
                : "14px",
            }}
          >
            Book a token
          </Link>
        </nav>
      </div>
    </header>
  );
}
