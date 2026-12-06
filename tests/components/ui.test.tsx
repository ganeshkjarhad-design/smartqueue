// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DemoStoreNotice } from "@/components/DemoStoreNotice";
import { FlipDigits } from "@/components/FlipDigits";
import { QrCodeCard } from "@/components/QrCodeCard";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ThemeProvider } from "@/components/ThemeProvider";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("UI Components & Accessibility", () => {
  it("renders FlipDigits with an accessible aria-live announcement", () => {
    render(<FlipDigits value="H-004" label="Now serving for Hospital OPD" />);
    const srText = screen.getByText("Now serving for Hospital OPD: H-004");
    expect(srText).toBeInTheDocument();
    const liveContainer = srText.closest('[aria-live="polite"]');
    expect(liveContainer).toHaveAttribute("aria-atomic", "true");
  });

  it("renders DemoStoreNotice only for in-memory storage", () => {
    const { rerender } = render(<DemoStoreNotice storageMode="memory" />);
    expect(
      screen.getByText(/Demo data may reset \(in-memory store\)/i)
    ).toBeInTheDocument();

    rerender(<DemoStoreNotice storageMode="redis" />);
    expect(
      screen.queryByText(/Demo data may reset/i)
    ).not.toBeInTheDocument();
  });

  it("toggles dark and light theme via SiteHeader and SiteFooter", () => {
    render(
      <ThemeProvider>
        <SiteHeader variant="page" />
        <SiteFooter />
      </ThemeProvider>
    );

    expect(document.documentElement.dataset.theme).toBe("dark");
    const headerToggle = screen.getByRole("button", {
      name: /Switch to light mode/i,
    });
    fireEvent.click(headerToggle);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(
      screen.getByRole("button", { name: /Theme: Light/i })
    ).toBeInTheDocument();
  });

  it("generates an SVG QR code and supports copying the token URL", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<QrCodeCard path="/token/hospital-opd-6-abc123" code="H-006" />);

    await waitFor(() => {
      const qr = screen.getByLabelText("QR code linking to live token H-006");
      expect(qr.querySelector("svg")).not.toBeNull();
    });

    const copyBtn = screen.getByRole("button", { name: /Copy token link/i });
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("/token/hospital-opd-6-abc123")
      );
      expect(screen.getByText("Link copied")).toBeInTheDocument();
    });
  });
});
