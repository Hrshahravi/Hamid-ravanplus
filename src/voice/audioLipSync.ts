import type { AvatarViseme } from './avatarVisemes';

/*
 * Audio-driven mouth shapes for Noor.
 *
 * Two pieces live here:
 *
 * 1. `AudioMouthDriver` — a pure state machine that turns an audio frame into a
 *    small mouth pose (jaw opening and five vowel hints). It uses loudness for
 *    speech activity and jaw, and a simple brightness estimate (energy of the
 *    first difference) as a rough vowel hint. Amplitude alone cannot identify
 *    phonemes; this driver is meant to be blended with the text viseme timing.
 * 2. `SpeechActivityTracker` — the same speech/silence gate for engines whose
 *    audio cannot be captured (browser SpeechSynthesis): boundary events keep the
 *    mouth open and a short hangover closes it during pauses or buffering.
 *
 * `AudioMouthAnalyser` wraps an AnalyserNode around an HTMLAudioElement or a
 * MediaStream so a real audio source can drive the mouth directly in the browser.
 * It creates no audio itself and never runs on the render thread's critical path.
 */
export interface MouthPose {
  jaw: number;
  aa: number;
  E: number;
  I: number;
  O: number;
  U: number;
  energy: number;
  speaking: boolean;
}

export const REST_POSE: MouthPose = {
  jaw: 0,
  aa: 0,
  E: 0,
  I: 0,
  O: 0,
  U: 0,
  energy: 0,
  speaking: false,
};

/**
 * The mouth shape for the avatar from one real-audio pose. The strongest vowel
 * wins when it is clearly present; otherwise an open jaw uses the neutral open
 * shape, and silence closes the mouth.
 */
export function poseToViseme(pose: MouthPose): AvatarViseme {
  if (!pose.speaking && pose.jaw < 0.06 && pose.energy < 0.05) return 'rest';
  const shapes: [AvatarViseme, number][] = [
    ['aa', pose.aa],
    ['E', pose.E],
    ['I', pose.I],
    ['O', pose.O],
    ['U', pose.U],
  ];
  let best: AvatarViseme = 'rest';
  let value = 0.08;
  for (const [shape, level] of shapes) {
    if (level > value) {
      value = level;
      best = shape;
    }
  }
  if (best !== 'rest') return best;
  return pose.jaw > 0.1 ? 'aa' : 'rest';
}

const clamp = (value: number, min = 0, max = 1): number =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;

export function rmsOf(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index];
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * A brightness proxy from 0 (low frequency) to 1 (high frequency): the energy
 * of sample-to-sample changes relative to the signal energy. It is not a
 * formant analysis, only a stable hint for rounding or widening the mouth.
 */
export function brightnessOf(samples: Float32Array): number {
  if (samples.length < 2) return 0;
  let signal = 0;
  let diff = 0;
  for (let index = 1; index < samples.length; index += 1) {
    const value = samples[index];
    const previous = samples[index - 1];
    signal += value * value;
    const delta = value - previous;
    diff += delta * delta;
  }
  if (signal <= 1e-9) return 0;
  return clamp(diff / (signal * 2), 0, 1);
}

export interface AudioMouthDriverOptions {
  /** How long the mouth stays open after the last audible frame. */
  hangoverSeconds?: number;
  /** Below this ratio over the noise floor, a frame counts as silence. */
  onRatio?: number;
  offRatio?: number;
  /** Smoothing time constant in seconds. */
  smoothingSeconds?: number;
}

export class AudioMouthDriver {
  private readonly hangover: number;
  private readonly onRatio: number;
  private readonly offRatio: number;
  private readonly smoothing: number;
  private noiseFloor = 0.004;
  private speaking = false;
  private hold = 0;
  private pose: MouthPose = { ...REST_POSE };

  constructor(options: AudioMouthDriverOptions = {}) {
    this.hangover = options.hangoverSeconds ?? 0.22;
    this.onRatio = options.onRatio ?? 2.8;
    this.offRatio = options.offRatio ?? 1.6;
    this.smoothing = options.smoothingSeconds ?? 0.06;
  }

  /** Processes one frame and returns the smoothed mouth pose. */
  process(samples: Float32Array, deltaSeconds: number): MouthPose {
    const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? Math.min(deltaSeconds, 0.2) : 0.016;
    const rms = rmsOf(samples);
    const brightness = brightnessOf(samples);
    const onThreshold = Math.max(0.006, this.noiseFloor * this.onRatio);
    const offThreshold = Math.max(0.0035, this.noiseFloor * this.offRatio);

    if (!this.speaking) {
      if (rms < onThreshold) {
        // Learn the room noise slowly, only while not speaking.
        this.noiseFloor = this.noiseFloor * 0.995 + rms * 0.005;
      } else {
        this.speaking = true;
        this.hold = this.hangover;
      }
    } else if (rms > offThreshold) {
      this.hold = this.hangover;
    } else {
      this.hold -= dt;
      if (this.hold <= 0) {
        this.speaking = false;
        this.hold = 0;
      }
    }

    const audible = this.speaking && rms > offThreshold;
    const level = audible ? clamp((rms - this.noiseFloor) / 0.18, 0, 1) : 0;
    const wide = brightness > 0.45 ? clamp((brightness - 0.45) / 0.35, 0, 1) : 0;
    const round = brightness < 0.3 ? clamp((0.3 - brightness) / 0.25, 0, 1) : 0;
    const mid = audible && wide === 0 && round === 0 ? 1 : 0;

    const goal: MouthPose = {
      jaw: audible ? 0.12 + level * 0.78 : 0,
      aa: (mid ? 1 : round > 0 && round < 0.35 ? 0.5 : 0) * level * 0.85,
      E: wide * level * 0.55,
      I: wide * level * 0.4,
      O: round * level * 0.62,
      U: round > 0.6 ? level * 0.45 : 0,
      energy: level,
      speaking: this.speaking,
    };

    const a = 1 - Math.exp(-dt / Math.max(0.01, this.smoothing));
    const blend = (from: number, to: number) => clamp(from + (to - from) * a);
    this.pose = {
      jaw: blend(this.pose.jaw, goal.jaw),
      aa: blend(this.pose.aa, goal.aa),
      E: blend(this.pose.E, goal.E),
      I: blend(this.pose.I, goal.I),
      O: blend(this.pose.O, goal.O),
      U: blend(this.pose.U, goal.U),
      energy: blend(this.pose.energy, goal.energy),
      speaking: this.speaking,
    };
    return { ...this.pose };
  }

  /** Interruption: closes the mouth at once, whatever the last frame was. */
  stop(): MouthPose {
    this.speaking = false;
    this.hold = 0;
    this.pose = { ...REST_POSE };
    return { ...this.pose };
  }
}

/**
 * Speech activity for engines whose audio cannot be sampled (SpeechSynthesis):
 * boundaries and start events open the gate, and a hangover closes it in pauses.
 */
export class SpeechActivityTracker {
  private lastActivity = -Infinity;
  private active = false;
  private readonly silenceMs: number;

  constructor(silenceMs = 620) {
    this.silenceMs = Math.max(200, silenceMs);
  }

  onSpeech(nowMs: number): void {
    this.active = true;
    this.lastActivity = nowMs;
  }

  isSpeaking(nowMs: number): boolean {
    if (!this.active) return false;
    if (nowMs - this.lastActivity > this.silenceMs) return false;
    return true;
  }

  onEnd(): void {
    this.active = false;
    this.lastActivity = -Infinity;
  }

  stop(): void {
    this.onEnd();
  }
}

/* ----------------------------------------------------------- browser analyser */

export interface AudioAnalyserLike {
  getFloatTimeDomainData(buffer: Float32Array): void;
  fftSize: number;
}

/**
 * Attaches a Web Audio analyser to a real audio source (an HTMLAudioElement or
 * a MediaStream) and samples its waveform into mouth poses. Call `dispose()`
 * when the source ends so the AudioContext and nodes are released.
 */
export class AudioMouthAnalyser {
  private readonly driver: AudioMouthDriver;
  private readonly context: AudioContext;
  private readonly ownsContext: boolean;
  private readonly analyser: AnalyserNode;
  private readonly source: AudioNode | null;
  private readonly buffer: Float32Array<ArrayBuffer>;
  private readonly stream: MediaStream | null;
  private lastTime = 0;

  constructor(
    source: HTMLAudioElement | MediaStream,
    context?: AudioContext,
    driver?: AudioMouthDriver,
  ) {
    let Ctor: typeof AudioContext | undefined = context
      ? (context.constructor as typeof AudioContext)
      : undefined;
    if (!Ctor && typeof window !== 'undefined') {
      Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    }
    if (!Ctor) throw new Error('Web Audio is not available in this browser.');
    this.ownsContext = !context;
    this.context = context ?? new Ctor();
    this.driver = driver ?? new AudioMouthDriver();
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.2;
    this.buffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    if (typeof MediaStream !== 'undefined' && source instanceof MediaStream) {
      this.stream = source;
      const node = this.context.createMediaStreamSource(source);
      node.connect(this.analyser);
      this.source = node;
    } else {
      this.stream = null;
      const element = source as HTMLAudioElement;
      const node = this.context.createMediaElementSource(element);
      node.connect(this.analyser);
      node.connect(this.context.destination);
      this.source = node;
    }
  }

  async resume(): Promise<void> {
    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch {
        // Some browsers resume only from a gesture; the meter still reads later.
      }
    }
  }

  /** One waveform sample with its raw RMS, turned into a mouth pose. */
  sampleWithRms(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): {
    pose: MouthPose;
    rms: number;
  } {
    const deltaSeconds = this.lastTime ? (nowMs - this.lastTime) / 1000 : 0.016;
    this.lastTime = nowMs;
    this.analyser.getFloatTimeDomainData(this.buffer);
    const rms = rmsOf(this.buffer);
    return { pose: this.driver.process(this.buffer, deltaSeconds), rms };
  }

  /** One waveform sample, turned into a mouth pose. */
  sample(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): MouthPose {
    return this.sampleWithRms(nowMs).pose;
  }

  stop(): MouthPose {
    this.lastTime = 0;
    return this.driver.stop();
  }

  dispose(): void {
    try {
      this.source?.disconnect();
      this.analyser.disconnect();
      if (this.ownsContext) void this.context.close().catch(() => undefined);
    } catch {
      // Already closed.
    }
  }
}

/**
 * A Web Audio mouth fed by decoded audio buffers (AudioBufferSourceNode).
 *
 * On iOS Safari, an analyser fed through createMediaElementSource on an
 * HTMLAudioElement can return silence while the clip plays, which would leave
 * the lips still. A decoded AudioBuffer whose source connects to this analyser
 * gives real PCM on both iOS Safari and Chromium; the analyser passes the
 * sound on to the destination.
 */
export class WebAudioMouth {
  private readonly driver: AudioMouthDriver;
  private readonly analyser: AnalyserNode;
  private readonly buffer: Float32Array<ArrayBuffer>;
  private lastTime = 0;

  constructor(context: AudioContext, driver?: AudioMouthDriver) {
    this.driver = driver ?? new AudioMouthDriver();
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.2;
    this.analyser.connect(context.destination);
    this.buffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
  }

  /** Connect an AudioBufferSourceNode here; its sound reaches the speakers. */
  get input(): AnalyserNode {
    return this.analyser;
  }

  sampleWithRms(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): {
    pose: MouthPose;
    rms: number;
  } {
    const deltaSeconds = this.lastTime ? (nowMs - this.lastTime) / 1000 : 0.016;
    this.lastTime = nowMs;
    this.analyser.getFloatTimeDomainData(this.buffer);
    const rms = rmsOf(this.buffer);
    return { pose: this.driver.process(this.buffer, deltaSeconds), rms };
  }

  sample(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): MouthPose {
    return this.sampleWithRms(nowMs).pose;
  }

  stop(): MouthPose {
    this.lastTime = 0;
    return this.driver.stop();
  }

  dispose(): void {
    try {
      this.analyser.disconnect();
    } catch {
      // Already closed.
    }
  }
}
