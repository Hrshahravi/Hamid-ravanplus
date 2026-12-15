import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Volumetric blue-white holographic horizon & Fresnel optical refraction shader
// Inspired by HM-dev3/liquid-glass & Hla-aung/liquid-glass Fresnel light dispersion
const FRAG_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uLightMode;
  uniform float uIntensity;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 centered = uv - 0.5;
    float distToPointer = length(uv - uPointer);
    float pointerLens = exp(-distToPointer * 3.4);

    float flow = fbm(vec2(uv.x * 2.4 + uTime * 0.045, uv.y * 2.1 - uTime * 0.03));
    float ripple = fbm(vec2(uv.x * 3.6 - uTime * 0.03 + flow * 0.5, uv.y * 2.8 + uTime * 0.025));

    // Radial Fresnel caustic veil
    float r = length(centered * vec2(1.25, 0.9));
    float fresnel = pow(clamp(1.0 - r * 0.85, 0.0, 1.0), 1.65);

    vec3 darkBase = vec3(0.012, 0.018, 0.032);
    vec3 lightBase = vec3(0.935, 0.962, 0.988);

    vec3 glacial = vec3(0.486, 0.776, 0.933);   // #7cc6ee
    vec3 pearl = vec3(0.839, 0.945, 1.000);     // #d6f1ff
    vec3 irisHint = vec3(0.706, 0.722, 1.000);  // #b4b8ff subtle refraction rim
    vec3 sage = vec3(0.424, 0.769, 0.631);      // #6cc4a1

    float ribbon = smoothstep(0.32, 0.86, flow * 0.65 + ripple * 0.45);
    vec3 holo = mix(glacial, pearl, smoothstep(0.35, 0.9, ripple));
    holo = mix(holo, irisHint, 0.22 * smoothstep(0.45, 0.95, flow));
    holo = mix(holo, sage, 0.16 * fresnel * (0.5 + 0.5 * sin(uTime * 0.35)));

    vec3 darkCol = darkBase + holo * (0.16 * ribbon + 0.11 * fresnel + 0.14 * pointerLens) * uIntensity;
    vec3 lightCol = lightBase - (vec3(1.0) - holo) * (0.12 * ribbon + 0.08 * fresnel) * uIntensity + pearl * 0.08 * pointerLens;

    vec3 finalCol = mix(darkCol, lightCol, uLightMode);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const HolographicShaderStage: React.FC<{
  theme: 'dark' | 'light';
  calmMode: boolean;
  intensity?: number;
  className?: string;
}> = ({ theme, calmMode, intensity = 1, className = '' }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(theme);
  const calmRef = useRef(calmMode);
  const intensityRef = useRef(intensity);
  const pointerRef = useRef({ x: 0.5, y: 0.42 });

  themeRef.current = theme;
  calmRef.current = calmMode;
  intensityRef.current = intensity;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 1200;
    const height = container.clientHeight || 540;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.42) },
      uLightMode: { value: themeRef.current === 'light' ? 1.0 : 0.0 },
      uIntensity: { value: intensityRef.current },
    };

    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT_SHADER,
      fragmentShader: FRAG_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    // Subtle instanced floating dust motes (drawn softly on GPU)
    const particleCount = isSoftwareGl ? 28 : 56;
    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = ((i * 0.6180339) % 1) * 2 - 1;
      positions[i * 3 + 1] = ((i * 0.381966) % 1) * 2 - 1;
      positions[i * 3 + 2] = 0;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      size: 2.2,
      color: themeRef.current === 'light' ? 0x2b7cb8 : 0xd6f1ff,
      transparent: true,
      opacity: 0.36,
      sizeAttenuation: false,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerRef.current.x = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let frameId = 0;
    let disposed = false;
    const startTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 110);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 120);
      }
    };

    const tick = () => {
      if (disposed) return;
      const elapsed = (performance.now() - startTime) / 1000;
      const isCalm = calmRef.current;

      uniforms.uTime.value = isCalm ? 1.5 : elapsed;
      uniforms.uPointer.value.lerp(
        new THREE.Vector2(pointerRef.current.x, pointerRef.current.y),
        0.08
      );
      const targetLight = themeRef.current === 'light' ? 1.0 : 0.0;
      uniforms.uLightMode.value += (targetLight - uniforms.uLightMode.value) * 0.14;
      uniforms.uIntensity.value = intensityRef.current;

      pMat.color.setHex(themeRef.current === 'light' ? 0x2b7cb8 : 0xd6f1ff);
      pMat.opacity = isCalm ? 0.18 : 0.34;
      if (!isCalm) {
        points.position.y = Math.sin(elapsed * 0.18) * 0.04;
        points.position.x = Math.cos(elapsed * 0.14) * 0.03;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 1200;
      const h = container.clientHeight || 540;
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    return () => {
      disposed = true;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      geo.dispose();
      mat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
    />
  );
};
