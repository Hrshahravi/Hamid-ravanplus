import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import {
  QUALITY_SETTINGS,
  QUALITY_SAMPLE_SECONDS,
  QualityProfile,
  QualityState,
  initialQualityState,
  nextQualityState,
  renderPixelRatio,
} from './quality';
import { breathScale } from '../utils/breathingCycle';

interface SanctuarySceneProps {
  profile: Exclude<QualityProfile, 'accessible'>;
  breathing: boolean;
  breathingElapsed: number;
  onQualityChange?: (profile: Exclude<QualityProfile, 'accessible'>) => void;
}

/**
 * Applies the profile's pixel ratio to the live renderer. The Canvas's dpr prop
 * is only read at creation, so a profile change needs setDpr to take effect.
 */
function RenderScaleSync({ profile }: { profile: QualityProfile }) {
  const setDpr = useThree((state) => state.setDpr);

  useEffect(() => {
    const devicePixelRatio =
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    setDpr(renderPixelRatio(profile, devicePixelRatio));
  }, [profile, setDpr]);

  return null;
}

/**
 * Watches the measured frame rate and only proposes a change once it settles,
 * so the picture never flickers between quality profiles.
 */
function QualityWatcher({
  profile,
  onChange,
}: {
  profile: Exclude<QualityProfile, 'accessible'>;
  onChange: (profile: Exclude<QualityProfile, 'accessible'>) => void;
}) {
  const state = useRef<QualityState>(initialQualityState(profile));
  const frames = useRef(0);
  const seconds = useRef(0);

  useFrame((_, delta) => {
    frames.current += 1;
    seconds.current += delta;
    if (seconds.current < QUALITY_SAMPLE_SECONDS) return;
    const fps = frames.current / seconds.current;
    frames.current = 0;
    seconds.current = 0;
    const next = nextQualityState(state.current, fps);
    state.current = next;
    if (next.profile !== profile) {
      onChange(next.profile as Exclude<QualityProfile, 'accessible'>);
    }
  });

  return null;
}

function BreathOrb({
  breathing,
  elapsedSeconds,
}: {
  breathing: boolean;
  elapsedSeconds: number;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.MeshStandardMaterial>(null);
  const idle = useRef(0);

  useFrame((_, delta) => {
    idle.current += delta;
    // The shared 4-2-6 clock drives the 3D orb, so it matches the 2D orb exactly.
    const scale = breathing
      ? breathScale(elapsedSeconds)
      : 1 + Math.sin(idle.current * 0.45) * 0.02;
    mesh.current?.scale.setScalar(scale);
    if (glow.current) glow.current.emissiveIntensity = 1.05 + (scale - 1) * 2.4;
  });

  return (
    <mesh ref={mesh} position={[0, 1.35, 0.4]}>
      <sphereGeometry args={[0.55, 48, 48]} />
      <meshStandardMaterial
        ref={glow}
        color="#bfe3dc"
        emissive="#4f9d92"
        emissiveIntensity={1.05}
        roughness={0.18}
        metalness={0.1}
        transparent
        opacity={0.92}
      />
    </mesh>
  );
}

function Motes({ count }: { count: number }) {
  const points = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      array[i * 3] = (Math.random() - 0.5) * 14;
      array[i * 3 + 1] = Math.random() * 5;
      array[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
    }
    return array;
  }, [count]);

  useFrame((_, delta) => {
    if (points.current) points.current.rotation.y += delta * 0.015;
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.035}
        color="#b9d8ef"
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
}

/** Slow cinematic drift plus a small parallax toward the pointer. */
function CinematicRig({ enabled }: { enabled: boolean }) {
  const { camera, pointer } = useThree();
  const focus = useMemo(() => new THREE.Vector3(0, 1.4, 0), []);

  useFrame((state, delta) => {
    const drift = enabled ? Math.sin(state.clock.elapsedTime * 0.06) * 0.55 : 0;
    const x = THREE.MathUtils.damp(camera.position.x, drift + pointer.x * 0.6, 2.2, delta);
    const y = THREE.MathUtils.damp(camera.position.y, 1.7 + pointer.y * 0.25, 2.2, delta);
    camera.position.set(x, y, 6.1);
    camera.lookAt(focus);
  });

  return null;
}

export default function SanctuaryScene({
  profile,
  breathing,
  breathingElapsed,
  onQualityChange,
}: SanctuarySceneProps) {
  const settings = QUALITY_SETTINGS[profile];
  const [pageHidden, setPageHidden] = useState(false);

  // Stop rendering while the tab is hidden so the GPU and battery are idle.
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <Canvas
      aria-hidden="true"
      frameloop={pageHidden ? 'never' : 'always'}
      dpr={settings.dpr}
      shadows={settings.shadows}
      camera={{ position: [0, 1.7, 6.1], fov: 42, near: 0.1, far: 40 }}
      gl={{ antialias: settings.antialias, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor('#070b14', 0);
      }}
    >
      <fog attach="fog" args={['#070b14', 8, 24]} />
      <ambientLight intensity={0.55} color="#9fb6d9" />
      <directionalLight
        position={[4, 7, 3]}
        intensity={settings.shadows ? 1.6 : 1.1}
        color="#f3e3c8"
        castShadow={settings.shadows}
        shadow-mapSize={[1024, 1024]}
      />
      <pointLight position={[-3, 2, -1]} intensity={6} distance={12} color="#7cc4b2" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={settings.shadows}>
        <circleGeometry args={[16, 64]} />
        <meshStandardMaterial color="#0b1420" roughness={0.42} metalness={0.55} />
      </mesh>

      <mesh position={[0, 2.4, -4.6]}>
        <torusGeometry args={[2.7, 0.04, 16, 96]} />
        <meshStandardMaterial
          color="#7cc4b2"
          emissive="#2f6f66"
          emissiveIntensity={0.55}
          metalness={0.9}
          roughness={0.25}
        />
      </mesh>

      <BreathOrb breathing={breathing} elapsedSeconds={breathingElapsed} />
      <RenderScaleSync profile={profile} />
      {onQualityChange && (
        <QualityWatcher profile={profile} onChange={onQualityChange} />
      )}
      {settings.motes > 0 && <Motes count={settings.motes} />}
      <CinematicRig enabled />
    </Canvas>
  );
}
