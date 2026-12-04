import { useEffect, useRef } from 'react';
import { spatialAudioEngine } from '../utils/spatialAudioEngine';

interface AudioVisualizerProps {
  playing: boolean;
  drifting: boolean;
}

/**
 * Web Audio reactive visualizer. Reads the engine's AnalyserNode while audio plays
 * and falls back to a gentle idle ripple otherwise.
 */
export function AudioVisualizer({ playing, drifting }: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const bins = 48;
    const data = new Uint8Array(new ArrayBuffer(Math.max(spatialAudioEngine.binCount, bins)));
    const levels = new Array<number>(bins).fill(0);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (time: number) => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const live = playing && spatialAudioEngine.readSpectrum(data);
      const barW = width / bins;
      for (let i = 0; i < bins; i++) {
        let target: number;
        if (live) {
          // Emphasise lower bins where the soundscapes carry their energy.
          const idx = Math.min(data.length - 1, Math.floor(Math.pow(i / bins, 1.4) * 40));
          target = data[idx] / 255;
        } else {
          const phase = time / (drifting ? 520 : 1100) + i * 0.35;
          target = 0.08 + 0.06 * (Math.sin(phase) + 1);
        }
        levels[i] += (target - levels[i]) * 0.2;
        const h = Math.max(2, levels[i] * height * 0.92);
        const x = i * barW + barW * 0.2;
        const grad = ctx.createLinearGradient(0, height / 2 - h / 2, 0, height / 2 + h / 2);
        grad.addColorStop(0, 'rgba(125,211,252,0.9)');
        grad.addColorStop(1, 'rgba(167,243,208,0.55)');
        ctx.fillStyle = grad;
        const r = barW * 0.3;
        ctx.beginPath();
        ctx.roundRect(x, height / 2 - h / 2, barW * 0.6, h, r);
        ctx.fill();
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [playing, drifting]);

  return (
    <div
      dir="ltr"
      className="relative h-12 w-full overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="audio-visualizer"
        className="h-full w-full"
      />
    </div>
  );
}
