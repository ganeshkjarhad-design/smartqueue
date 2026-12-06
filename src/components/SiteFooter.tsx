"use client";

import Link from "next/link";
import { useTheme } from "./ThemeProvider";

export function SiteFooter() {
  const { theme, toggleTheme } = useTheme();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-lg font-medium text-[var(--text-primary)]"
          >
            <span className="h-2 w-2 rounded-full bg-cyanGlow" aria-hidden="true" />
            SmartQueue
          </Link>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Live digital tokens for hospitals, banks, and college offices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm text-[var(--text-muted)]">
          <Link href="/services" className="hover:text-[var(--text-primary)]">
            Services
          </Link>
          <Link href="/staff" className="hover:text-[var(--text-primary)]">
            Staff Dashboard
          </Link>
          <Link
            href="/display/hospital-opd"
            className="hover:text-[var(--text-primary)]"
          >
            Hospital TV Board
          </Link>
          <Link href="/display/bank" className="hover:text-[var(--text-primary)]">
            Bank TV Board
          </Link>
          <Link
            href="/display/college-office"
            className="hover:text-[var(--text-primary)]"
          >
            College TV Board
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:border-cyanGlow/60"
          >
            Theme: {theme === "dark" ? "Night" : "Light"}
          </button>
        </div>
      </div>
    </footer>
  );
}
