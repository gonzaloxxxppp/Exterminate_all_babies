class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playSwat() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(350, now + 0.08);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playHitAndCry() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Punchy slap impact
    const slapOsc = ctx.createOscillator();
    const slapGain = ctx.createGain();
    slapOsc.type = "triangle";
    slapOsc.frequency.setValueAtTime(220, now);
    slapOsc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    slapGain.gain.setValueAtTime(0.4, now);
    slapGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    slapOsc.connect(slapGain);
    slapGain.connect(ctx.destination);
    slapOsc.start(now);
    slapOsc.stop(now + 0.1);

    // Funny synthesized "*Cries in baby*" wail
    const cryOsc = ctx.createOscillator();
    const vibrato = ctx.createOscillator();
    const vibratoGain = ctx.createGain();
    const cryGain = ctx.createGain();

    cryOsc.type = "sawtooth";
    cryOsc.frequency.setValueAtTime(520, now + 0.04);
    cryOsc.frequency.linearRampToValueAtTime(760, now + 0.14);
    cryOsc.frequency.linearRampToValueAtTime(460, now + 0.34);

    vibrato.frequency.setValueAtTime(22, now + 0.04);
    vibratoGain.gain.setValueAtTime(28, now + 0.04);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(cryOsc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1100, now + 0.04);
    filter.Q.setValueAtTime(2.5, now + 0.04);

    cryGain.gain.setValueAtTime(0.001, now);
    cryGain.gain.linearRampToValueAtTime(0.14, now + 0.06);
    cryGain.gain.exponentialRampToValueAtTime(0.008, now + 0.38);

    cryOsc.connect(filter);
    filter.connect(cryGain);
    cryGain.connect(ctx.destination);

    vibrato.start(now + 0.04);
    cryOsc.start(now + 0.04);
    vibrato.stop(now + 0.38);
    cryOsc.stop(now + 0.38);
  }

  public playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [340, 270, 190, 120];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.11;
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.008, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }
}

export const soundManager = new SoundManager();
