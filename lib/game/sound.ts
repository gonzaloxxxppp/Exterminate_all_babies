type SoundClipKey =
  | "intro"
  | "laugh1"
  | "laugh2"
  | "cry1"
  | "cry2";

const CLIP_PATHS: Record<SoundClipKey, string> = {
  intro: "/audio/intro.mp3",
  laugh1: "/audio/laugh-1.mp3",
  laugh2: "/audio/laugh-2.mp3",
  cry1: "/audio/cry-1.mp3",
  cry2: "/audio/cry-2.mp3",
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private buffers = new Map<SoundClipKey, AudioBuffer>();
  private loadingStarted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private duckUntil = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.45, this.ctx.currentTime);
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadClips(this.ctx);
    }
    return this.ctx;
  }

  private async preloadClips(ctx: AudioContext) {
    await Promise.all(
      (Object.entries(CLIP_PATHS) as Array<[SoundClipKey, string]>).map(
        async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            this.buffers.set(key, decoded);
          } catch {
            // Keep synthesized fallback if clip fails to load
          }
        },
      ),
    );
  }

  private duckMusicFor(seconds: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const end = now + seconds;
    if (end <= this.duckUntil) return;
    this.duckUntil = end;

    const g = this.musicGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.14, now + 0.05);
    g.setValueAtTime(0.14, Math.max(now + 0.06, end - 0.12));
    g.linearRampToValueAtTime(0.45, end);
  }

  private playBuffer(key: SoundClipKey, volume = 0.9): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const buffer = this.buffers.get(key);
    if (!buffer) return false;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);

    this.duckMusicFor(Math.min(1.6, buffer.duration));
    return true;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playIntroVoice() {
    if (this.muted || typeof window === "undefined") return;
    if (this.playBuffer("intro", 0.95)) return;

    this.ensureContext();
    try {
      const audio = new Audio(CLIP_PATHS.intro);
      audio.volume = 0.95;
      void audio.play().catch(() => {});
    } catch {
      // Ignore Audio errors
    }
  }

  public startMusic() {
    if (this.muted || this.musicPlaying || typeof window === "undefined") return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.musicPlaying = true;
    this.musicStep = 0;

    const bassNotes = [
      130.81, 0, 196.0, 0, 164.81, 0, 196.0, 0,
      174.61, 0, 220.0, 0, 196.0, 0, 246.94, 0,
      130.81, 0, 196.0, 0, 164.81, 0, 196.0, 0,
      196.0, 0, 246.94, 0, 130.81, 0, 196.0, 0,
    ];
    const leadNotes = [
      523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 0,
      698.46, 0, 880.0, 783.99, 698.46, 659.25, 587.33, 0,
      523.25, 659.25, 783.99, 0, 880.0, 783.99, 659.25, 523.25,
      587.33, 0, 698.46, 659.25, 523.25, 0, 523.25, 0,
    ];

    const stepMs = 135;
    const playStep = () => {
      if (!this.musicPlaying || this.muted) return;
      const audioCtx = this.ensureContext();
      if (!audioCtx || !this.musicGain) return;

      const idx = this.musicStep % bassNotes.length;
      const now = audioCtx.currentTime;

      const bassFreq = bassNotes[idx];
      if (bassFreq > 0) {
        this.playPianoNote(audioCtx, bassFreq, now, 0.14, 0.06, "triangle");
      }

      const leadFreq = leadNotes[idx];
      if (leadFreq > 0) {
        this.playPianoNote(audioCtx, leadFreq, now, 0.12, 0.065, "triangle");
      }

      this.musicStep += 1;
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, stepMs);
  }

  public stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playPianoNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType,
  ) {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  public playSwat() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.075);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.075);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.008, now + 0.075);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playBabyGiggle() {
    const key: SoundClipKey = Math.random() < 0.5 ? "laugh1" : "laugh2";
    if (this.playBuffer(key, 0.95)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.1, 0.2].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const pitch = 680 + i * 55;
      osc.frequency.setValueAtTime(pitch, now + offset);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.28, now + offset + 0.04);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.08, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.004, now + offset + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
    });
  }

  public playHitAndCry() {
    const key: SoundClipKey = Math.random() < 0.5 ? "cry1" : "cry2";
    if (this.playBuffer(key, 0.98)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = "triangle";
    punchOsc.frequency.setValueAtTime(240, now);
    punchOsc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    punchGain.gain.setValueAtTime(0.4, now);
    punchGain.gain.exponentialRampToValueAtTime(0.01, now + 0.085);
    punchOsc.connect(punchGain);
    punchGain.connect(ctx.destination);
    punchOsc.start(now);
    punchOsc.stop(now + 0.09);
  }

  public playGameOver() {
    this.stopMusic();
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
