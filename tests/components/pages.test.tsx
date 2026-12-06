// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { LandingClient } from "@/components/LandingClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import type { ServicePublicSummary } from "@/lib/types";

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

vi.mock("@/components/three/ValleyCanvas", () => ({
  ValleyCanvas: ({ onReady }: { onReady?: () => void }) => {
    if (onReady) setTimeout(onReady, 0);
    return <div data-testid="mock-valley-canvas" />;
  },
}));

const MOCK_SERVICES: ServicePublicSummary[] = [
  {
    slug: "hospital-opd",
    name: "Hospital OPD",
    shortName: "Hospital",
    prefix: "H",
    avgServiceMinutes: 6,
    description: "Outpatient consultation desk.",
    location: "Wing A · Ground Floor",
    accentHex: "#22d3ee",
    paused: false,
    nowServingCode: "H-003",
    nowServingSequence: 3,
    waitingCount: 2,
    estimatedWaitMinutes: 12,
    servedToday: 2,
    avgWaitMinutes: 6,
  },
  {
    slug: "bank",
    name: "City Bank",
    shortName: "Bank",
    prefix: "B",
    avgServiceMinutes: 4,
    description: "Teller windows.",
    location: "Main Hall",
    accentHex: "#a855f7",
    paused: false,
    nowServingCode: "B-003",
    nowServingSequence: 3,
    waitingCount: 2,
    estimatedWaitMinutes: 8,
    servedToday: 2,
    avgWaitMinutes: 4,
  },
  {
    slug: "college-office",
    name: "College Office",
    shortName: "College",
    prefix: "C",
    avgServiceMinutes: 5,
    description: "Student admissions.",
    location: "Admin Block",
    accentHex: "#ec4899",
    paused: true,
    nowServingCode: "C-003",
    nowServingSequence: 3,
    waitingCount: 2,
    estimatedWaitMinutes: 10,
    servedToday: 2,
    avgWaitMinutes: 5,
  },
];

describe("LandingClient and ConfettiBurst", () => {
  it("renders hero headline, services preview, FAQ accordion, and controls", () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ services: MOCK_SERVICES, storageMode: "memory" }),
    }) as unknown as typeof fetch;

    render(
      <ThemeProvider>
        <LandingClient
          initialServices={MOCK_SERVICES}
          initialStorageMode="memory"
        />
      </ThemeProvider>
    );

    expect(screen.getByText("No more waiting.")).toBeInTheDocument();
    expect(screen.getByTestId("mock-valley-canvas")).toBeInTheDocument();
    expect(screen.getAllByText("Hospital OPD").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("City Bank").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("College Office").length).toBeGreaterThanOrEqual(2);

    // Hover & blur arrow button triggers dispersal callback cleanly
    const arrowBtn = screen.getByRole("button", {
      name: /Scroll to services/i,
    });
    fireEvent.mouseEnter(arrowBtn);
    fireEvent.mouseLeave(arrowBtn);

    // Toggle FAQ item
    const secondFaq = screen.getByRole("button", {
      name: /How does the glowing flower represent my turn/i,
    });
    fireEvent.click(secondFaq);
    expect(
      screen.getByText(/Every token is a flower in the night valley/i)
    ).toBeInTheDocument();
  });

  it("renders ConfettiBurst canvas only when active", () => {
    const { container, rerender } = render(<ConfettiBurst active={false} />);
    expect(container.querySelector("canvas")).toBeNull();

    rerender(<ConfettiBurst active />);
    expect(container.querySelector("canvas")).not.toBeNull();
  });
});
