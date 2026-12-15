import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MeditationWorld } from '../domain/types';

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

const AURA_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const AURA_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  uniform vec3 uColor;
  uniform float uPulse;
  void main() {
    float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.4);
    float alpha = fresnel * (0.45 + 0.35 * uPulse);
    gl_FragColor = vec4(mix(uColor, vec3(0.84, 0.94, 1.0), 0.35), clamp(alpha, 0.0, 0.85));
  }
`;

export const MeditationCanvas: React.FC<{
  world: MeditationWorld;
  breathScale: number;
  paused: boolean;
}> = ({ world, breathScale, paused }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef(world);
  const breathScaleRef = useRef(breathScale);
  const pausedRef = useRef(paused);

  worldRef.current = world;
  breathScaleRef.current = breathScale;
  pausedRef.current = paused;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 1200;
    const height = container.clientHeight || 640;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(worldRef.current.palette.skyTop);
    const fogColor = new THREE.Color(worldRef.current.palette.fog);
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.03);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 160);
    camera.position.set(0, 3.1, 9.2);
    camera.lookAt(0, 1.3, 0);

    const hemi = new THREE.HemisphereLight(0xd6f1ff, 0x0e1828, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(7, 11, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(
      new THREE.Color(worldRef.current.palette.accent),
      2.1,
      26,
      1.4
    );
    accentLight.position.set(0, 2.5, 0);
    scene.add(accentLight);

    // Reflective water / obsidian slate plane
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 128;
    bumpCanvas.height = 128;
    const bCtx = bumpCanvas.getContext('2d');
    if (bCtx) {
      bCtx.fillStyle = '#808080';
      bCtx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        const v = 100 + Math.floor(Math.random() * 55);
        bCtx.fillStyle = `rgb(${v},${v},${v})`;
        bCtx.fillRect(Math.random() * 128, Math.random() * 128, 12, 2);
      }
    }
    const groundBump = new THREE.CanvasTexture(bumpCanvas);
    groundBump.wrapS = THREE.RepeatWrapping;
    groundBump.wrapT = THREE.RepeatWrapping;
    groundBump.repeat.set(8, 8);

    const groundGeo = new THREE.CircleGeometry(70, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x050b16,
      roughness: 0.38,
      metalness: 0.28,
      bumpMap: groundBump,
      bumpScale: 0.035,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    // Multi-part Sanctuary Group + Fresnel Holographic Aura Shell
    const sanctuaryGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x162232, roughness: 0.82, metalness: 0.12 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd6f1ff, roughness: 0.18, metalness: 0.86 });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(worldRef.current.palette.accent),
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.72 : 0.9,
      emissive: new THREE.Color(worldRef.current.palette.accent),
      emissiveIntensity: 0.42,
    });

    const auraUniforms = {
      uColor: { value: new THREE.Color(worldRef.current.palette.accent) },
      uPulse: { value: 0.5 },
    };
    const auraGeo = new THREE.SphereGeometry(1.08, 28, 28);
    const auraMat = new THREE.ShaderMaterial({
      vertexShader: AURA_VERT,
      fragmentShader: AURA_FRAG,
      uniforms: auraUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const auraShell = new THREE.Mesh(auraGeo, auraMat);
    auraShell.position.y = 1.7;
    sanctuaryGroup.add(auraShell);

    const basePlinthGeo = new THREE.CylinderGeometry(1.85, 2.25, 0.32, 32);
    const basePlinth = new THREE.Mesh(basePlinthGeo, stoneMat);
    basePlinth.position.y = 0.16;
    basePlinth.receiveShadow = true;
    sanctuaryGroup.add(basePlinth);

    const innerStepGeo = new THREE.CylinderGeometry(1.18, 1.38, 0.24, 32);
    const innerStep = new THREE.Mesh(innerStepGeo, stoneMat);
    innerStep.position.y = 0.44;
    sanctuaryGroup.add(innerStep);

    const rimRingGeo = new THREE.TorusGeometry(1.48, 0.03, 12, 48);
    const rimRing = new THREE.Mesh(rimRingGeo, trimMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.33;
    sanctuaryGroup.add(rimRing);

    const waterRippleGeo = new THREE.TorusGeometry(2.85, 0.024, 12, 64);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(worldRef.current.palette.accent),
      transparent: true,
      opacity: 0.38,
    });
    const waterRipple = new THREE.Mesh(waterRippleGeo, rippleMat);
    waterRipple.rotation.x = Math.PI / 2;
    waterRipple.position.y = 0.03;
    sanctuaryGroup.add(waterRipple);

    const breathCoreGeo = new THREE.OctahedronGeometry(0.65, 1);
    const breathCore = new THREE.Mesh(breathCoreGeo, crystalMat);
    breathCore.position.y = 1.7;
    sanctuaryGroup.add(breathCore);

    const orbitRingAGeo = new THREE.TorusGeometry(1.38, 0.025, 12, 64);
    const orbitRingA = new THREE.Mesh(orbitRingAGeo, trimMat);
    orbitRingA.position.y = 1.7;
    orbitRingA.rotation.x = 0.48;
    sanctuaryGroup.add(orbitRingA);

    const orbitRingBGeo = new THREE.TorusGeometry(1.74, 0.018, 12, 64);
    const orbitRingB = new THREE.Mesh(orbitRingBGeo, trimMat);
    orbitRingB.position.y = 1.7;
    orbitRingB.rotation.x = -0.58;
    orbitRingB.rotation.y = 0.64;
    sanctuaryGroup.add(orbitRingB);

    scene.add(sanctuaryGroup);

    // Instanced surrounding horizon monoliths
    const pillarCount = 30;
    const pillarGeo = new THREE.ConeGeometry(0.46, 3.3, 6);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.78, metalness: 0.14 });
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
    const _dummy = new THREE.Object3D();
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2;
      const radius = 11.5 + (i % 4) * 3.8;
      const scale = 0.75 + (i % 5) * 0.28;
      _dummy.position.set(Math.cos(angle) * radius, (3.3 * scale) / 2 - 0.1, Math.sin(angle) * radius);
      _dummy.scale.set(scale, scale, scale);
      _dummy.rotation.y = angle;
      _dummy.updateMatrix();
      pillars.setMatrixAt(i, _dummy.matrix);
    }
    pillars.computeBoundingSphere();
    scene.add(pillars);

    // Instanced floating ambient particles
    const starCount = 120;
    const starGeo = new THREE.SphereGeometry(0.028, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xd6f1ff });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const starMeta = Array.from({ length: starCount }, (_, i) => ({
      angle: (i / starCount) * Math.PI * 2,
      radius: 4.2 + (i % 12) * 0.95,
      height: 0.6 + ((i * 1.37) % 6.2),
      speed: 0.07 + (i % 7) * 0.02,
    }));
    stars.frustumCulled = false;
    scene.add(stars);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const startTime = performance.now();
    let lastFrameTime = startTime;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
      lastFrameTime = now;
      const elapsed = (now - startTime) / 1000;

      const activeWorld = worldRef.current;
      skyColor.set(activeWorld.palette.skyTop);
      fogColor.set(activeWorld.palette.fog);
      scene.background = skyColor;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(fogColor);
      }
      accentLight.color.set(activeWorld.palette.accent);
      crystalMat.color.set(activeWorld.palette.accent);
      crystalMat.emissive.set(activeWorld.palette.accent);
      rippleMat.color.set(activeWorld.palette.accent);
      auraUniforms.uColor.value.set(activeWorld.palette.accent);

      if (!pausedRef.current && !document.hidden) {
        const targetScale = breathScaleRef.current;
        const smooth = 1 - Math.exp(-6 * dt);
        const s = THREE.MathUtils.lerp(breathCore.scale.x, targetScale, smooth);
        breathCore.scale.setScalar(s);
        auraShell.scale.setScalar(0.92 + (s - 0.7) * 0.85);
        auraUniforms.uPulse.value = (s - 0.7) / 0.46;

        breathCore.rotation.y += dt * 0.24;
        orbitRingA.rotation.z += dt * 0.18;
        orbitRingB.rotation.z -= dt * 0.14;
        waterRipple.scale.setScalar(0.95 + (s - 1) * 0.28);

        camera.position.x = Math.sin(elapsed * 0.08) * 1.15;
        camera.position.y = 3.1 + Math.sin(elapsed * 0.12) * 0.22;
        camera.lookAt(0, 1.4, 0);

        for (let i = 0; i < starCount; i++) {
          const m = starMeta[i];
          const a = m.angle + elapsed * m.speed;
          _dummy.position.set(
            Math.cos(a) * m.radius,
            m.height + Math.sin(elapsed * 0.7 + i) * 0.25,
            Math.sin(a) * m.radius
          );
          _dummy.scale.setScalar(0.8 + Math.sin(elapsed + i) * 0.25);
          _dummy.updateMatrix();
          stars.setMatrixAt(i, _dummy.matrix);
        }
        stars.instanceMatrix.needsUpdate = true;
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
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      groundGeo.dispose();
      groundMat.dispose();
      groundBump.dispose();
      basePlinthGeo.dispose();
      innerStepGeo.dispose();
      rimRingGeo.dispose();
      waterRippleGeo.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      breathCoreGeo.dispose();
      orbitRingAGeo.dispose();
      orbitRingBGeo.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      stoneMat.dispose();
      trimMat.dispose();
      rippleMat.dispose();
      crystalMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="meditation-3d-canvas"
      className="w-full h-full min-h-[520px]"
    />
  );
};
