// Pure Web Audio API ambient drone & queue chime synthesizer (zero audio files)

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private running = false;
  private muted = true;
  private muffled = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private startDroneNodes(ctx: AudioContext) {
    if (this.running) return;
    this.running = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(this.muffled ? 280 : 2200, ctx.currentTime);
    lowpass.Q.setValueAtTime(0.8, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    lowpass.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.lowpass = lowpass;
    this.masterGain = masterGain;

    // Detuned sine oscillators for warm night-valley drone (A2, detuned A2, E3, A3)
    const freqs = [110, 110.42, 164.81, 220.25];
    const gains = [0.28, 0.24, 0.16, 0.09];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(gains[idx], ctx.currentTime);

      // Slow subtle breathing LFO on gain
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.07 + idx * 0.025, ctx.currentTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(gains[idx] * 0.25, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);

      osc.connect(g);
      g.connect(lowpass);

      osc.start();
      lfo.start();
    });

    // Filtered soft wind noise buffer
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Brownish smoothing
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(340, ctx.currentTime);
    noiseFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.14, ctx.currentTime);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(lowpass);
    noise.start();
  }

  async toggle(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    this.startDroneNodes(ctx);

    const now = ctx.currentTime;
    if (this.muted) {
      this.muted = false;
      this.masterGain?.gain.cancelScheduledValues(now);
      this.masterGain?.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now
      );
      this.masterGain?.gain.exponentialRampToValueAtTime(0.16, now + 0.75);
    } else {
      this.muted = true;
      this.masterGain?.gain.cancelScheduledValues(now);
      this.masterGain?.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now
      );
      this.masterGain?.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    }
    return !this.muted;
  }

  setMuffled(muffled: boolean) {
    this.muffled = muffled;
    if (!this.ctx || !this.lowpass) return;
    const now = this.ctx.currentTime;
    this.lowpass.frequency.cancelScheduledValues(now);
    this.lowpass.frequency.setValueAtTime(
      Math.max(80, this.lowpass.frequency.value),
      now
    );
    this.lowpass.frequency.exponentialRampToValueAtTime(
      muffled ? 260 : 2200,
      now + 0.45
    );
  }

  isPlaying(): boolean {
    return !this.muted;
  }

  async playChime(kind: "near" | "called") {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    const now = ctx.currentTime;
    const notes =
      kind === "called" ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];

    notes.forEach((freq, i) => {
      const start = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }
}

export const ambientAudio = new AmbientAudioEngine();
