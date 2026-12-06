"use client";

import { AnimatePresence, motion } from "framer-motion";

interface FlipDigitsProps {
  value: string;
  size?: "md" | "lg" | "xl";
  label?: string;
}

export function FlipDigits({
  value,
  size = "lg",
  label = "Now serving",
}: FlipDigitsProps) {
  const chars = value.split("");

  const tileClasses =
    size === "xl"
      ? "h-24 w-16 sm:h-36 sm:w-24 md:h-44 md:w-28 text-6xl sm:text-8xl md:text-9xl rounded-2xl"
      : size === "lg"
        ? "h-16 w-12 sm:h-20 sm:w-14 text-4xl sm:text-5xl rounded-xl"
        : "h-12 w-9 text-2xl rounded-lg";

  return (
    <div
      className="inline-flex flex-col items-center gap-2"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="sr-only">
        {label}: {value}
      </span>
      <div className="flex items-center gap-1.5 sm:gap-2.5" aria-hidden="true">
        {chars.map((char, idx) => (
          <div
            key={idx}
            className={`relative overflow-hidden border border-[var(--border-subtle)] bg-[#0b0c14] text-cream shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center justify-center font-display tracking-tight ${tileClasses}`}
            style={{ perspective: "500px" }}
          >
            {/* Split-flap horizon line */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/55 z-10" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.06] to-transparent" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${idx}-${char}`}
                initial={{ rotateX: -75, opacity: 0, y: -6 }}
                animate={{ rotateX: 0, opacity: 1, y: 0 }}
                exit={{ rotateX: 75, opacity: 0, y: 6 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="relative z-0 block leading-none"
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}
