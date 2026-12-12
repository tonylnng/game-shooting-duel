import { AmmoType, PickupKind } from '../core/types';

export class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playUiClick(): void {
    this.tone(620, 840, 0.055, 'triangle', 0.12);
  }

  public playSniperShot(ammo: AmmoType): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    // White-noise muzzle crack
    this.noiseBurst(ammo === 'BUNKER_BUSTER' ? 0.34 : ammo === 'SCATTER_SHOT' ? 0.28 : 0.2, 0.32, 1450);

    if (ammo === 'ARMOR_PIERCING') {
      this.tone(1100, 210, 0.19, 'sawtooth', 0.24);
    } else if (ammo === 'BUNKER_BUSTER') {
      this.tone(240, 48, 0.32, 'sawtooth', 0.34);
    } else if (ammo === 'SCATTER_SHOT') {
      this.tone(420, 95, 0.24, 'square', 0.28);
    } else {
      this.tone(360, 72, 0.2, 'sawtooth', 0.26);
    }
  }

  public playRicochet(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(950, now);
    osc.frequency.exponentialRampToValueAtTime(2450, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.26);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playExplosion(): void {
    this.noiseBurst(0.52, 0.42, 480);
    this.tone(145, 32, 0.48, 'sine', 0.38);
  }

  public playWallHit(material: 'WOOD' | 'BRICK' | 'STEEL'): void {
    if (material === 'STEEL') {
      this.playRicochet();
    } else if (material === 'WOOD') {
      this.noiseBurst(0.11, 0.18, 950);
      this.tone(280, 130, 0.09, 'square', 0.15);
    } else {
      this.noiseBurst(0.14, 0.22, 720);
      this.tone(190, 85, 0.12, 'triangle', 0.18);
    }
  }

  public playBodyImpact(headshot = false): void {
    this.noiseBurst(0.12, 0.24, 600);
    if (headshot) {
      this.tone(880, 1320, 0.14, 'triangle', 0.24);
    } else {
      this.tone(180, 65, 0.16, 'sine', 0.28);
    }
  }

  public playDecoyBaited(): void {
    this.tone(440, 660, 0.09, 'triangle', 0.2);
    setTimeout(() => this.tone(660, 990, 0.12, 'triangle', 0.22), 75);
  }

  public playLaserLockWarning(): void {
    this.tone(980, 1180, 0.075, 'square', 0.15);
    setTimeout(() => this.tone(1180, 1420, 0.085, 'square', 0.17), 110);
  }

  public playDiveRoll(): void {
    this.noiseBurst(0.14, 0.14, 520);
    this.tone(260, 420, 0.12, 'sine', 0.14);
  }

  public playPickup(kind: PickupKind): void {
    if (kind === 'MEDKIT') {
      this.tone(520, 860, 0.14, 'sine', 0.2);
    } else if (kind === 'AMMO_AP' || kind === 'AMMO_BUSTER' || kind === 'AMMO_SCATTER') {
      this.tone(640, 1240, 0.16, 'triangle', 0.22);
    } else {
      this.tone(740, 980, 0.08, 'sine', 0.16);
    }
  }

  public playPackRip(): void {
    this.noiseBurst(0.24, 0.22, 2200);
    setTimeout(() => this.tone(523, 1046, 0.24, 'triangle', 0.24), 120);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.tone(freq, freq * 1.02, 0.18, 'triangle', 0.22), idx * 110);
    });
  }

  public playDefeat(): void {
    const notes = [392, 349, 311, 261];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.tone(freq, freq * 0.96, 0.22, 'sawtooth', 0.16), idx * 130);
    });
  }

  private tone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, volume: number, cutoffHz: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.38));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoffHz;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }
}
