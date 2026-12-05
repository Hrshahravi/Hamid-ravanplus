import { SpatialDirection } from '../types/mindsync';
import { computeSpatialCoordinates } from './companionEngine';
import { spatialPositionFor, SpatialPosition, breathCutoffHz } from './spatialAudio';

const HRTF_MODEL: PanningModelType = 'HRTF';

class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private panner: PannerNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private breathFilter: BiquadFilterNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private isPlaying = false;
  private hrtfActive = false;

  /** Fills `out` with 0-255 frequency magnitudes. Returns false when nothing is playing. */
  public readSpectrum(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  public get binCount(): number {
    return this.analyser?.frequencyBinCount ?? 64;
  }

  /** True once the running graph really uses an HRTF PannerNode. */
  public get isSpatial3D(): boolean {
    return this.hrtfActive;
  }

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  private buildNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'sine'): AudioBuffer {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (type === 'sine') {
      return buffer;
    }
    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (type === 'brown') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.4;
      } else {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
      }
    }
    return buffer;
  }

  /**
   * Points the listener down -Z. Older Safari lacks the AudioParam form, so the
   * legacy setOrientation call stays as a fallback.
   */
  private orientListener(ctx: AudioContext): void {
    const listener = ctx.listener as AudioListener & {
      forwardX?: AudioParam;
      upX?: AudioParam;
      setOrientation?: (
        fx: number,
        fy: number,
        fz: number,
        ux: number,
        uy: number,
        uz: number,
      ) => void;
    };
    if (listener.forwardX && listener.upX) {
      const now = ctx.currentTime;
      listener.forwardX.setValueAtTime(0, now);
      listener.forwardY?.setValueAtTime(0, now);
      listener.forwardZ?.setValueAtTime(-1, now);
      listener.upX.setValueAtTime(0, now);
      listener.upY?.setValueAtTime(1, now);
      listener.upZ?.setValueAtTime(0, now);
      return;
    }
    listener.setOrientation?.(0, 0, -1, 0, 1, 0);
  }

  /**
   * Writes the source position on the HRTF panner: immediately at start, and
   * smoothly afterwards. Falls back to the legacy setPosition API.
   */
  private applyPosition(node: PannerNode, position: SpatialPosition, smooth: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const params = node as PannerNode & {
      positionX?: AudioParam;
      positionY?: AudioParam;
      positionZ?: AudioParam;
    };
    if (params.positionX && params.positionY && params.positionZ) {
      if (smooth) {
        params.positionX.setTargetAtTime(position.x, now, 0.06);
        params.positionY.setTargetAtTime(position.y, now, 0.06);
        params.positionZ.setTargetAtTime(position.z, now, 0.06);
      } else {
        params.positionX.setValueAtTime(position.x, now);
        params.positionY.setValueAtTime(position.y, now);
        params.positionZ.setValueAtTime(position.z, now);
      }
      return;
    }
    node.setPosition(position.x, position.y, position.z);
  }

  public start(params: {
    baseFrequencyHz: number;
    harmonicHz: number;
    noiseType: 'pink' | 'brown' | 'sine';
    volume: number;
    direction: SpatialDirection;
    azimuthDeg: number;
  }): boolean {
    this.stop();
    if (!this.ensureContext() || !this.ctx) return false;

    const coords = computeSpatialCoordinates(params.direction, params.azimuthDeg);
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.01, params.volume * 0.22),
      ctx.currentTime + 0.35,
    );

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 0.4;
    this.filter.frequency.setValueAtTime(coords.cutoffHz, ctx.currentTime);

    this.panner = ctx.createPanner();
    this.panner.panningModel = HRTF_MODEL;
    this.panner.distanceModel = 'inverse';
    this.panner.refDistance = 1;
    this.panner.maxDistance = 24;
    this.panner.rolloffFactor = 0.8;
    this.hrtfActive = this.panner.panningModel === HRTF_MODEL;
    this.orientListener(ctx);
    this.applyPosition(
      this.panner,
      spatialPositionFor(params.direction, params.azimuthDeg),
      false,
    );

    this.breathFilter = ctx.createBiquadFilter();
    this.breathFilter.type = 'lowpass';
    this.breathFilter.Q.value = 0.6;
    this.breathFilter.frequency.setValueAtTime(1100, ctx.currentTime);

    this.filter.connect(this.breathFilter);
    this.breathFilter.connect(this.panner);
    this.panner.connect(this.masterGain);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.82;
    this.masterGain.connect(this.analyser);
    this.masterGain.connect(ctx.destination);

    this.oscPrimary = ctx.createOscillator();
    this.oscPrimary.type = 'sine';
    this.oscPrimary.frequency.setValueAtTime(params.baseFrequencyHz, ctx.currentTime);
    const oscGain1 = ctx.createGain();
    oscGain1.gain.value = 0.16;
    this.oscPrimary.connect(oscGain1);
    oscGain1.connect(this.filter);
    this.oscPrimary.start();

    this.oscHarmonic = ctx.createOscillator();
    this.oscHarmonic.type = 'triangle';
    this.oscHarmonic.frequency.setValueAtTime(params.harmonicHz, ctx.currentTime);
    const oscGain2 = ctx.createGain();
    oscGain2.gain.value = 0.05;
    this.oscHarmonic.connect(oscGain2);
    oscGain2.connect(this.filter);
    this.oscHarmonic.start();

    if (params.noiseType !== 'sine') {
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.35;
      this.noiseSource = ctx.createBufferSource();
      this.noiseSource.buffer = this.buildNoiseBuffer(ctx, params.noiseType);
      this.noiseSource.loop = true;
      this.noiseSource.connect(noiseGain);
      noiseGain.connect(this.filter);
      this.noiseSource.start();
    }

    this.isPlaying = true;
    return true;
  }

  public updateSpatial(
    direction: SpatialDirection,
    azimuthDeg: number,
    volume: number,
    muted = false,
  ): void {
    if (!this.isPlaying || !this.ctx) return;
    const coords = computeSpatialCoordinates(direction, azimuthDeg);
    const now = this.ctx.currentTime;

    if (this.panner) {
      this.applyPosition(this.panner, spatialPositionFor(direction, azimuthDeg), true);
    }
    this.filter?.frequency.setTargetAtTime(coords.cutoffHz, now, 0.1);

    const target = muted || volume <= 0 ? 0 : Math.max(0.005, volume * 0.22);
    const gain = this.masterGain?.gain;
    if (gain) {
      // Drop the start-up ramp so volume / mute changes always win.
      const current = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current, now);
      gain.setTargetAtTime(target, now, 0.08);
    }
  }

  /**
   * Matches the sound to the 4-2-6 breath so it breathes with the orb.
   * `scale` comes from the shared breathingCycle module (1 → 1.18).
   */
  public setBreath(scale: number): void {
    if (!this.isPlaying || !this.ctx || !this.breathFilter) return;
    const safe = Number.isFinite(scale) ? Math.min(1.18, Math.max(1, scale)) : 1;
    this.breathFilter.frequency.setTargetAtTime(
      breathCutoffHz(safe),
      this.ctx.currentTime,
      0.22,
    );
  }

  /** True when this browser can play Web Audio at all. */
  public get supported(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext,
    );
  }

  /** Call from a click handler so iOS / Safari allow the context to start. */
  public unlock(): void {
    this.ensureContext();
  }

  public stop(): void {
    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      this.noiseSource?.stop();
    } catch {
      // Ignore already-stopped audio nodes
    }
    this.oscPrimary?.disconnect();
    this.oscHarmonic?.disconnect();
    this.noiseSource?.disconnect();
    this.filter?.disconnect();
    this.breathFilter?.disconnect();
    this.panner?.disconnect();
    this.masterGain?.disconnect();
    this.analyser?.disconnect();
    this.analyser = null;
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.noiseSource = null;
    this.filter = null;
    this.breathFilter = null;
    this.panner = null;
    this.masterGain = null;
    this.isPlaying = false;
    this.hrtfActive = false;
  }
}

export const spatialAudioEngine = new SpatialAudioEngine();
