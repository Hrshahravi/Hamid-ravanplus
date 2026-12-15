// Procedural Web Audio API soundscape generator (zero external audio 404s)
class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private oceanGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private bowlGain: GainNode | null = null;
  private oceanLfo: OscillatorNode | null = null;
  private activeNodes: AudioNode[] = [];
  private isPlaying = false;

  private ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Generate reusable 3-second soft pink-ish noise buffer
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      output[i] = (b0 + b1 + b2 + white * 0.02) * 0.45;
    }

    // 1. Rain layer (bandpass filtered noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1350;
    rainFilter.Q.value = 0.7;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.25;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start();

    // 2. Ocean swells layer (lowpass + slow LFO)
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = noiseBuffer;
    oceanSrc.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 340;
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.25;
    const oceanLfo = ctx.createOscillator();
    oceanLfo.frequency.value = 0.11; // ~9s wave swell
    const lfoAmp = ctx.createGain();
    lfoAmp.gain.value = 180;
    oceanLfo.connect(lfoAmp).connect(oceanFilter.frequency);
    oceanLfo.start();
    oceanSrc.connect(oceanFilter).connect(oceanGain).connect(master);
    oceanSrc.start();

    // 3. Wind layer (warm low-mid filter)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 2.2;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.2;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();

    // 4. Singing bowl harmonic drone (174Hz + 261Hz warm fifth)
    const bowlOsc1 = ctx.createOscillator();
    bowlOsc1.type = 'sine';
    bowlOsc1.frequency.value = 174;
    const bowlOsc2 = ctx.createOscillator();
    bowlOsc2.type = 'sine';
    bowlOsc2.frequency.value = 261;
    const bowlGain = ctx.createGain();
    bowlGain.gain.value = 0.08;
    bowlOsc1.connect(bowlGain);
    bowlOsc2.connect(bowlGain);
    bowlGain.connect(master);
    bowlOsc1.start();
    bowlOsc2.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.rainGain = rainGain;
    this.oceanGain = oceanGain;
    this.windGain = windGain;
    this.bowlGain = bowlGain;
    this.oceanLfo = oceanLfo;
    this.activeNodes.push(rainSrc, oceanSrc, windSrc, bowlOsc1, bowlOsc2, oceanLfo);
  }

  public start(mix: { rain: number; ocean: number; wind: number; bowl: number }) {
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.updateMix(mix);
    this.masterGain.gain.setTargetAtTime(0.45, this.ctx.currentTime, 0.35);
    this.isPlaying = true;
  }

  public stop() {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.25);
    this.isPlaying = false;
  }

  public updateMix(mix: { rain: number; ocean: number; wind: number; bowl: number }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rainGain?.gain.setTargetAtTime(mix.rain * 0.55, t, 0.15);
    this.oceanGain?.gain.setTargetAtTime(mix.ocean * 0.65, t, 0.15);
    this.windGain?.gain.setTargetAtTime(mix.wind * 0.45, t, 0.15);
    this.bowlGain?.gain.setTargetAtTime(mix.bowl * 0.14, t, 0.15);
  }

  public triggerBellChime() {
    this.ensureContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, this.ctx.currentTime);
    g.gain.setValueAtTime(0.001, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.14, this.ctx.currentTime + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 2.8);
    osc.connect(g).connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 2.9);
  }

  public getPlaying() {
    return this.isPlaying;
  }
}

export const soundscapeEngine = new SoundscapeEngine();
