/**
 * Pure Web Audio API synthesizer for Campus P&L.
 * Generates:
 *  - Coin evaporation drop (동전 증발음)
 *  - Part-time wage cash deposit chime (알바비 입금 찰랑음)
 *  - Scholarship tier unlock fanfare (장학금 달성 팡파르)
 *  - Roll-call / scholarship revocation / retake warning alarm (재호명·위기 경고음)
 *  - Burnout power-down (번아웃 기절음)
 *  - Buff activation & POS thermal receipt printer chatter
 */

class CampusSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private lastDepositSoundAt: number = 0;
  private lastEvapSoundAt: number = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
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

  public unlock() {
    this.ensureContext();
  }

  /** Metallic coin evaporation sound (throttled so fast speeds stay pleasant) */
  public playCoinEvaporate(force: boolean = false) {
    const nowMs = performance.now();
    if (!force && nowMs - this.lastEvapSoundAt < 1200) return;
    this.lastEvapSoundAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const hits = [
      { offset: 0, gain: 0.14, f1: 2300, f2: 3450, decay: 0.16 },
      { offset: 0.075, gain: 0.09, f1: 1980, f2: 2920, decay: 0.2 },
    ];

    hits.forEach(({ offset, gain, f1, f2, decay }) => {
      const start = now + offset;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const amp = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f1, start);
      osc1.frequency.exponentialRampToValueAtTime(f1 * 0.88, start + decay);
      osc2.frequency.setValueAtTime(f2, start);
      osc2.frequency.exponentialRampToValueAtTime(f2 * 0.85, start + decay);

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      osc1.connect(amp);
      osc2.connect(amp);
      amp.connect(ctx.destination);
      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + decay + 0.02);
      osc2.stop(start + decay + 0.02);
    });
  }

  /** Crisp ascending double-chime for part-time wage cash deposit */
  public playAlbaDeposit(force: boolean = false) {
    const nowMs = performance.now();
    if (!force && nowMs - this.lastDepositSoundAt < 1400) return;
    this.lastDepositSoundAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { offset: 0, freq: 1174.66, dur: 0.12, gain: 0.13 }, // D6
      { offset: 0.075, freq: 1567.98, dur: 0.22, gain: 0.15 }, // G6
    ];

    notes.forEach(({ offset, freq, dur, gain }) => {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      harmonic.frequency.setValueAtTime(freq * 2, start);

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(amp);
      harmonic.connect(amp);
      amp.connect(ctx.destination);
      osc.start(start);
      harmonic.start(start);
      osc.stop(start + dur + 0.02);
      harmonic.stop(start + dur + 0.02);
    });
  }

  /** Bright ascending major arpeggio fanfare for unlocking a scholarship tier */
  public playScholarshipFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6

    chord.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const dur = idx === chord.length - 1 ? 0.48 : 0.22;

      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const amp = ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq * 1.5, start);

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(idx === chord.length - 1 ? 0.18 : 0.13, start + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(amp);
      osc2.connect(amp);
      amp.connect(ctx.destination);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.03);
      osc2.stop(start + dur + 0.03);
    });
  }

  /** Urgent warning siren for professor roll-call catch, scholarship loss, or retake penalty */
  public playWarningAlarm(severe: boolean = true) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pulses = severe ? [0, 0.14, 0.28] : [0, 0.15];

    pulses.forEach((offset, idx) => {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const amp = ctx.createGain();

      osc.type = 'sawtooth';
      const freq = idx % 2 === 0 ? 840 : 610;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, start + 0.11);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, start);

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(0.15, start + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

      osc.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  /** Descending power-down tone for stamina burnout */
  public playBurnout() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.42);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.16, now + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /** Crisp buff activation tone (coffee / jokbo / mode toggle) */
  public playBuffActivate() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.12, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** POS thermal receipt printer chatter + paper tear zip */
  public playReceiptPrint() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const start = now + i * 0.032;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(165 + (i % 3) * 45, start);

      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(0.04, start + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.024);

      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.028);
    }

    const bufferSize = Math.floor(ctx.sampleRate * 0.11);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(2800, now + 0.27);
    bandpass.Q.setValueAtTime(1.4, now + 0.27);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.08, now + 0.27);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    noise.start(now + 0.27);
    noise.stop(now + 0.39);
  }
}

export const soundEngine = new CampusSoundEngine();
