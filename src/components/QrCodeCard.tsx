"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeCardProps {
  path: string;
  code: string;
}

export function QrCodeCard({ path, code }: QrCodeCardProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [fullUrl, setFullUrl] = useState<string>(path);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const origin = window.location.origin;
    const url = `${origin}${path}`;
    setFullUrl(url);

    QRCode.toString(url, {
      type: "svg",
      width: 156,
      margin: 1,
      color: {
        dark: "#151510",
        light: "#f5efe2",
      },
    })
      .then((svg) => setSvgMarkup(svg))
      .catch(() => setSvgMarkup(""));
  }, [path]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard might be unavailable
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center backdrop-blur-md">
      <div
        className="overflow-hidden rounded-xl bg-cream p-2 shadow-inner"
        aria-label={`QR code linking to live token ${code}`}
        dangerouslySetInnerHTML={svgMarkup ? { __html: svgMarkup } : undefined}
      />
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Scan to track on mobile
        </p>
        <button
          type="button"
          onClick={copyLink}
          className="mt-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:border-cyanGlow/60"
        >
          {copied ? "Link copied" : "Copy token link"}
        </button>
      </div>
    </div>
  );
}
