// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ambientAudio } from "@/lib/audio";
import { getBrowserId } from "@/lib/client";

function createMockAudioContext() {
  const makeGain = () => ({
    gain: {
      value: 0.1,
      setValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  });
  const makeFilter = () => ({
    type: "lowpass",
    frequency: {
      value: 2200,
      setValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    Q: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
  });
  const makeOsc = () => ({
    type: "sine",
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  });
  return {
    state: "running",
    currentTime: 1,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(makeGain),
    createBiquadFilter: vi.fn(makeFilter),
    createOscillator: vi.fn(makeOsc),
    createBuffer: vi.fn(() => ({
      getChannelData: () => new Float32Array(24000),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      start: vi.fn(),
    })),
  };
}

describe("Web Audio engine & client browserId helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists and reuses a random browserId in localStorage", () => {
    const first = getBrowserId();
    expect(first.length).toBeGreaterThanOrEqual(8);
    expect(getBrowserId()).toBe(first);
  });

  it("toggles ambient drone, muffles via lowpass, and plays chimes", async () => {
    const mockCtx = createMockAudioContext();
    (window as unknown as { AudioContext: unknown }).AudioContext =
      function MockAudioContext() {
        return mockCtx;
      };

    expect(ambientAudio.isPlaying()).toBe(false);
    const on = await ambientAudio.toggle();
    expect(on).toBe(true);
    expect(ambientAudio.isPlaying()).toBe(true);

    ambientAudio.setMuffled(true);
    ambientAudio.setMuffled(false);

    await ambientAudio.playChime("near");
    await ambientAudio.playChime("called");
    expect(mockCtx.createOscillator).toHaveBeenCalled();

    const off = await ambientAudio.toggle();
    expect(off).toBe(false);
  });
});
