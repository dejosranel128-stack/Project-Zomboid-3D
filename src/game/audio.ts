import { MUTE_KEY, PowerupKind, WeaponId, ZombieType, readStore, writeStore } from './types';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private initialized = false;
  public muted: boolean;

  constructor() {
    this.muted = readStore(MUTE_KEY, '0') === '1';
  }

  unlock(): void {
    if (!this.initialized) {
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);

        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        // Rain bed
        const rain = this.ctx.createBufferSource();
        rain.buffer = this.noiseBuf;
        rain.loop = true;
        const rainFilter = this.ctx.createBiquadFilter();
        rainFilter.type = 'bandpass';
        rainFilter.frequency.value = 1150;
        rainFilter.Q.value = 0.6;
        this.rainGain = this.ctx.createGain();
        this.rainGain.gain.value = 0;
        rain.connect(rainFilter);
        rainFilter.connect(this.rainGain);
        this.rainGain.connect(this.master);
        rain.start();

        // Low dread drone
        this.droneOsc = this.ctx.createOscillator();
        this.droneOsc.type = 'sawtooth';
        this.droneOsc.frequency.value = 44;
        this.droneFilter = this.ctx.createBiquadFilter();
        this.droneFilter.type = 'lowpass';
        this.droneFilter.frequency.value = 95;
        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = 0;
        this.droneOsc.connect(this.droneFilter);
        this.droneFilter.connect(this.ambientGain);
        this.ambientGain.connect(this.master);
        this.droneOsc.start();

        this.initialized = true;
      } catch {
        // ignore audio init error in restricted sandboxes
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    writeStore(MUTE_KEY, m ? '1' : '0');
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  updateAmbience(active: boolean, intensity: number, rainAmt: number, lowHp: boolean): void {
    if (!this.initialized || !this.ctx || !this.rainGain || !this.ambientGain || !this.droneOsc || !this.droneFilter) return;
    const t = this.ctx.currentTime;
    const targetRain = active ? 0.015 + rainAmt * 0.055 : 0.022;
    const targetDrone = active ? 0.032 + intensity * 0.048 + (lowHp ? 0.042 : 0) : 0.016;
    this.rainGain.gain.setTargetAtTime(targetRain, t, 0.4);
    this.ambientGain.gain.setTargetAtTime(targetDrone, t, 0.4);
    this.droneOsc.frequency.setTargetAtTime(lowHp ? 52 : 42 + intensity * 6, t, 0.6);
    this.droneFilter.frequency.setTargetAtTime(lowHp ? 145 : 90 + intensity * 42, t, 0.5);
  }

  private noise(duration: number, filterType: BiquadFilterType, freq: number, freqEnd: number, vol: number, q = 1): void {
    if (!this.initialized || this.muted || !this.ctx || !this.noiseBuf || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t, Math.random() * 1.1, duration);
  }

  private tone(type: OscillatorType, f1: number, f2: number, duration: number, vol: number, delay = 0): void {
    if (!this.initialized || this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playShoot(id: WeaponId): void {
    if (!this.initialized || this.muted) return;
    if (id === 'pistol') {
      this.noise(0.09, 'bandpass', 1800, 420, 0.34, 0.8);
      this.tone('triangle', 260, 62, 0.075, 0.25);
    } else if (id === 'shotgun') {
      this.noise(0.24, 'lowpass', 1600, 180, 0.58, 0.7);
      this.tone('sawtooth', 165, 38, 0.16, 0.36);
      this.noise(0.045, 'bandpass', 2400, 900, 0.12, 2.5);
      this.tone('square', 920, 520, 0.035, 0.06, 0.19);
      this.tone('square', 680, 1180, 0.04, 0.07, 0.28);
    } else if (id === 'smg') {
      this.noise(0.055, 'bandpass', 2200 + rand(-250, 250), 500, 0.23, 1.0);
      this.tone('triangle', 310 + rand(-30, 30), 85, 0.045, 0.16);
    } else {
      this.noise(0.18, 'bandpass', 2400, 320, 0.48, 0.65);
      this.tone('sawtooth', 390, 50, 0.14, 0.32);
    }
  }

  playEmpty(): void {
    this.tone('square', 1400, 900, 0.03, 0.08);
  }

  playReloadStart(): void {
    this.tone('triangle', 520, 240, 0.07, 0.12);
  }

  playReloadDone(perfect: boolean): void {
    if (perfect) {
      this.tone('triangle', 660, 880, 0.09, 0.18);
      this.tone('triangle', 990, 1320, 0.14, 0.22, 0.06);
    } else {
      this.tone('square', 420, 620, 0.06, 0.11);
      this.tone('square', 780, 540, 0.05, 0.09, 0.05);
    }
  }

  playMelee(): void {
    this.noise(0.14, 'bandpass', 900, 260, 0.24, 1.2);
    this.tone('sine', 220, 75, 0.11, 0.18);
  }

  playHit(heavy = false): void {
    this.noise(heavy ? 0.1 : 0.05, 'lowpass', heavy ? 700 : 1200, 160, heavy ? 0.25 : 0.13, 1);
    this.tone('triangle', heavy ? 130 : 190, 55, heavy ? 0.09 : 0.05, heavy ? 0.16 : 0.09);
  }

  playKill(type: ZombieType): void {
    if (type === 'brute') {
      this.tone('sawtooth', 120, 34, 0.38, 0.3);
      this.noise(0.28, 'lowpass', 650, 120, 0.3, 1);
    } else if (type === 'sprinter') {
      this.tone('sawtooth', 620, 180, 0.16, 0.1);
    } else if (type === 'spitter') {
      this.noise(0.22, 'bandpass', 1800, 420, 0.22, 1.6);
    } else {
      this.tone('sawtooth', 170 + rand(-25, 25), 72, 0.12, 0.09);
    }
  }

  playBeep(pitch: number): void {
    this.tone('square', pitch, pitch * 0.96, 0.055, 0.09);
  }

  playExplosion(): void {
    this.noise(0.75, 'lowpass', 900, 75, 0.72, 0.5);
    this.tone('sine', 120, 24, 0.62, 0.55);
    this.tone('sawtooth', 88, 28, 0.45, 0.28);
  }

  playThunder(): void {
    this.noise(1.15, 'lowpass', 360, 62, 0.38, 0.6);
    this.tone('sine', 72, 28, 0.9, 0.22);
  }

  playDash(): void {
    this.noise(0.16, 'bandpass', 1400, 320, 0.18, 0.9);
  }

  playPlayerHurt(): void {
    this.tone('sawtooth', 150, 42, 0.22, 0.34);
    this.noise(0.18, 'lowpass', 620, 140, 0.26, 0.9);
  }

  playPickup(kind: PowerupKind): void {
    if (kind === 'medkit') {
      this.tone('triangle', 440, 554, 0.14, 0.18);
      this.tone('triangle', 659, 880, 0.2, 0.2, 0.07);
    } else if (kind === 'flare') {
      this.tone('sawtooth', 330, 660, 0.28, 0.16);
      this.tone('triangle', 880, 440, 0.32, 0.18, 0.12);
    } else if (kind === 'ammo') {
      this.tone('square', 580, 820, 0.06, 0.09);
      this.tone('square', 780, 1080, 0.07, 0.09, 0.05);
    } else {
      this.tone('triangle', 523, 784, 0.14, 0.16);
      this.tone('triangle', 784, 1046, 0.2, 0.18, 0.08);
    }
  }

  playCombo(tier: number): void {
    const notes = [523, 587, 659, 784, 880, 1046];
    const f = notes[Math.min(notes.length - 1, tier)];
    this.tone('sine', f, f * 1.02, 0.16, 0.11);
  }

  playWave(): void {
    this.tone('sawtooth', 110, 108, 0.75, 0.14);
    this.tone('sawtooth', 165, 162, 0.85, 0.12, 0.08);
    this.tone('triangle', 220, 196, 0.95, 0.08, 0.18);
  }

  playGameOver(): void {
    this.tone('sawtooth', 146, 73, 1.1, 0.22);
    this.tone('triangle', 110, 55, 1.35, 0.24, 0.15);
  }

  dispose(): void {
    try {
      this.droneOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
