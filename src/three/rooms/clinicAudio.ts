import type { SurfaceKind, ZoneKind } from './clinicWorld';

/*
 * The clinic's quiet procedural soundscape.
 *
 * No sound files are downloaded: footsteps, door hinges and the room tone are
 * synthesised with Web Audio after the visitor's first gesture. Every source is
 * deliberately soft and short so the clinic stays calm, and the door/footstep
 * levels fall off with distance and pan with the room side.
 */

export interface AmbienceProfile {
  filter: number;
  gain: number;
  tone: number;
}

const ROOM_AMBIENCE: Record<string, AmbienceProfile> = {
  'child-adolescent': { filter: 560, gain: 0.045, tone: 174 },
  'clinical-psychology': { filter: 340, gain: 0.038, tone: 147 },
  'individual-therapy': { filter: 290, gain: 0.034, tone: 131 },
  'couples-family': { filter: 310, gain: 0.036, tone: 139 },
  'sex-therapy': { filter: 210, gain: 0.03, tone: 110 },
  'anxiety-stress': { filter: 260, gain: 0.032, tone: 123 },
  'trauma-grief': { filter: 230, gain: 0.03, tone: 116 },
  addiction: { filter: 190, gain: 0.03, tone: 104 },
};

const CORRIDOR_AMBIENCE: AmbienceProfile = { filter: 180, gain: 0.032, tone: 98 };
const LOBBY_AMBIENCE: AmbienceProfile = { filter: 260, gain: 0.038, tone: 124 };

export function ambienceFor(roomId: string | null, zone: ZoneKind): AmbienceProfile {
  if (roomId && ROOM_AMBIENCE[roomId]) return ROOM_AMBIENCE[roomId];
  return zone === 'lobby' ? LOBBY_AMBIENCE : CORRIDOR_AMBIENCE;
}

/** Inverse-square style falloff for a source measured in metres from the listener. */
export function distanceAttenuation(distance: number, near = 1.2): number {
  const d = Math.max(0, Number.isFinite(distance) ? distance : near);
  const normalised = d / near;
  return 1 / (1 + normalised * normalised);
}

export function doorLevel(distance: number): number {
  return 0.24 * distanceAttenuation(distance, 1.8);
}

export function footstepLevel(speed: number): number {
  const normal = Math.max(0, Math.min(1.6, speed / 2.4));
  return 0.13 * (0.55 + normal * 0.45);
}

function createNoiseBuffer(context: AudioContext): AudioBuffer {
  const seconds = 2;
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x9e3779b9;
  let last = 0;
  for (let index = 0; index < data.length; index += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    // Brown-ish noise is gentler than white noise for room air.
    last = (last + 0.035 * white) / 1.035;
    data[index] = last * 3.2;
  }
  return buffer;
}

export class ClinicAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceTone: OscillatorNode | null = null;
  private toneGain: GainNode | null = null;
  private started = false;
  private enabled = true;
  private ambienceKey = '';

  get isStarted(): boolean {
    return this.started;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  async start(): Promise<void> {
    if (this.started || typeof window === 'undefined') return;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const context = new Ctor();
      this.context = context;
      this.noise = createNoiseBuffer(context);
      this.master = context.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0.0001;
      this.master.connect(context.destination);

      // Room air: looping soft noise through a low-pass filter.
      const air = context.createBufferSource();
      air.buffer = this.noise;
      air.loop = true;
      this.ambienceFilter = context.createBiquadFilter();
      this.ambienceFilter.type = 'lowpass';
      this.ambienceFilter.frequency.value = CORRIDOR_AMBIENCE.filter;
      this.ambienceFilter.Q.value = 0.6;
      this.ambienceGain = context.createGain();
      this.ambienceGain.gain.value = 0;
      air.connect(this.ambienceFilter).connect(this.ambienceGain).connect(this.master);
      air.start();

      // A very quiet low tone gives each room its own character.
      this.ambienceTone = context.createOscillator();
      this.ambienceTone.type = 'sine';
      this.ambienceTone.frequency.value = CORRIDOR_AMBIENCE.tone;
      this.toneGain = context.createGain();
      this.toneGain.gain.value = 0;
      this.ambienceTone.connect(this.toneGain).connect(this.master);
      this.ambienceTone.start();

      this.started = true;
      if (context.state === 'suspended') await context.resume().catch(() => undefined);
    } catch {
      this.started = false;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(enabled ? 0.55 : 0.0001, now, 0.08);
    if (enabled && this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
  }

  setAmbience(roomId: string | null, zone: ZoneKind): void {
    if (!this.context || !this.ambienceFilter || !this.ambienceGain || !this.ambienceTone || !this.toneGain) return;
    const key = `${zone}:${roomId ?? ''}`;
    if (key === this.ambienceKey) return;
    this.ambienceKey = key;
    const profile = ambienceFor(roomId, zone);
    const now = this.context.currentTime;
    this.ambienceFilter.frequency.setTargetAtTime(profile.filter, now, 0.6);
    this.ambienceGain.gain.setTargetAtTime(profile.gain, now, 0.8);
    this.ambienceTone.frequency.setTargetAtTime(profile.tone, now, 1.2);
    this.toneGain.gain.setTargetAtTime(profile.gain * 0.22, now, 1.2);
  }

  footstep(surface: SurfaceKind, side: -1 | 1, speed: number): void {
    if (!this.context || !this.master || !this.noise || !this.enabled) return;
    const context = this.context;
    const now = context.currentTime;
    const level = footstepLevel(speed);
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.value = 620;
      filter.Q.value = 1.1;
    } else if (surface === 'rug') {
      filter.type = 'lowpass';
      filter.frequency.value = 260;
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.8;
    }
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (surface === 'stone' ? 0.09 : 0.14));
    const pan = context.createStereoPanner();
    pan.pan.value = side * 0.18;
    source.connect(filter).connect(gain).connect(pan).connect(this.master);
    source.start(now, 0.1, 0.18);
    source.stop(now + 0.2);
  }

  door(opening: boolean, distance: number, side: -1 | 0 | 1 = 0): void {
    if (!this.context || !this.master || !this.noise || !this.enabled) return;
    const context = this.context;
    const now = context.currentTime;
    const level = Math.max(0.0002, doorLevel(distance) * 1.5);

    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 380 : 260, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 760 : 180, now + (opening ? 0.24 : 0.18));
    filter.Q.value = 2.2;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (opening ? 0.32 : 0.24));
    const pan = context.createStereoPanner();
    pan.pan.value = side * 0.35;
    source.connect(filter).connect(gain).connect(pan).connect(this.master);
    source.start(now, 0.2, 0.4);
    source.stop(now + 0.45);

    // The latch click.
    const click = context.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(opening ? 170 : 120, now);
    click.frequency.exponentialRampToValueAtTime(70, now + 0.08);
    const clickGain = context.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.exponentialRampToValueAtTime(level * 0.8, now + 0.01);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    click.connect(clickGain).connect(this.master);
    click.start(now);
    click.stop(now + 0.15);
  }

  stop(): void {
    try {
      this.ambienceTone?.stop();
    } catch {
      // already stopped
    }
    this.context?.close().catch(() => undefined);
    this.context = null;
    this.master = null;
    this.noise = null;
    this.ambienceGain = null;
    this.ambienceFilter = null;
    this.ambienceTone = null;
    this.toneGain = null;
    this.started = false;
    this.ambienceKey = '';
  }
}
