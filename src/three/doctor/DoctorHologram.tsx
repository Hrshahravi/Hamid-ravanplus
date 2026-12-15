import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import type { LocaleCode } from '../../types/mindsync';
import { detectQualityProfile, isWebGLAvailable, renderPixelRatio } from '../quality';
import type { QualityProfile } from '../quality';

/*
 * The 3D doctor of the chat, on Three.js and React Three Fiber.
 *
 * The figure is built here from its own geometry, not a downloaded model: a
 * holographic doctor in a medical coat, with a stethoscope, a clinic badge, eyes
 * that blink and hands that move while the companion speaks. It carries no
 * clinical authority of its own — it is the face of the answer that already
 * exists in the conversation, and its state follows that conversation:
 *
 *   idle       waiting, breathing slowly
 *   listening  the visitor is speaking into the microphone
 *   thinking   the answer is in flight to the model
 *   speaking   the answer is being read aloud; the mouth moves with the words
 *
 * When WebGL is missing, or reduced motion is asked for, the same hologram is
 * drawn as a still card, and the state sentence stays readable either way.
 */

export type HologramState = 'idle' | 'listening' | 'thinking' | 'speaking';

const STATE_FA: Record<HologramState, string> = {
  idle: 'آماده — منتظر پیام شما',
  listening: 'در حال شنیدن صدای شما',
  thinking: 'در حال اندیشیدن',
  speaking: 'در حال خواندن پاسخ',
};

const STATE_EN: Record<HologramState, string> = {
  idle: 'Ready — waiting for your message',
  listening: 'Listening to your voice',
  thinking: 'Thinking',
  speaking: 'Reading the answer aloud',
};

/** A seeded generator, so the dust around the figure is the same every visit. */
function dust(count: number): Float32Array {
  const positions = new Float32Array(count * 3);
  let seed = 7;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let index = 0; index < count; index += 1) {
    const angle = next() * Math.PI * 2;
    const radius = 0.28 + next() * 0.5;
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = 0.1 + next() * 2.0;
    positions[index * 3 + 2] = Math.sin(angle) * radius;
  }
  return positions;
}

function Holo({
  color,
  opacity = 0.5,
  emissive = 0.55,
  accent,
}: {
  color: string;
  opacity?: number;
  emissive?: number;
  accent?: string;
}) {
  return (
    <meshStandardMaterial
      color={color}
      emissive={accent ?? color}
      emissiveIntensity={emissive}
      transparent
      opacity={opacity}
      roughness={0.35}
      metalness={0.1}
      depthWrite={false}
    />
  );
}

/** The doctor: head, coat, stethoscope, badge, hands and their motion. */
function DoctorFigure({
  stateRef,
  accentHex,
}: {
  stateRef: { current: HologramState };
  accentHex: string;
}) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const eyeLeft = useRef<THREE.Mesh>(null);
  const eyeRight = useRef<THREE.Mesh>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const armLeft = useRef<THREE.Group>(null);
  const armRight = useRef<THREE.Group>(null);
  const nextBlink = useRef(2.4);
  const blinkLeft = useRef(0);

  useFrame((frame, delta) => {
    const time = frame.clock.elapsedTime;
    const state = stateRef.current;
    const ease = 1 - Math.exp(-delta * 4);

    if (body.current) {
      // The small breath that stops a still figure reading as a statue.
      body.current.position.y = Math.sin(time * 1.05) * 0.016;
    }

    if (head.current) {
      let yaw = Math.sin(time * 0.42) * 0.16;
      let pitch = Math.sin(time * 0.31 + 1) * 0.03;
      let roll = 0;
      if (state === 'listening') {
        yaw = Math.sin(time * 0.7) * 0.06;
        pitch = 0.09;
        roll = 0.08;
      } else if (state === 'thinking') {
        yaw = -0.12 + Math.sin(time * 0.5) * 0.07;
        pitch = -0.12;
      } else if (state === 'speaking') {
        yaw = Math.sin(time * 0.9) * 0.11;
        pitch = Math.sin(time * 3.6) * 0.05;
      }
      head.current.rotation.y += (yaw - head.current.rotation.y) * ease;
      head.current.rotation.x += (pitch - head.current.rotation.x) * ease;
      head.current.rotation.z += (roll - head.current.rotation.z) * ease;
    }

    // A blink closes both eyes for a moment every few seconds.
    if (time > nextBlink.current) {
      blinkLeft.current = 0.16;
      nextBlink.current = time + 3.1 + Math.abs(Math.sin(time * 1.7)) * 2.6;
    }
    let lid = 1;
    if (blinkLeft.current > 0) {
      blinkLeft.current = Math.max(0, blinkLeft.current - delta);
      lid = blinkLeft.current > 0.08 ? 0.12 : 0.55;
    }
    if (eyeLeft.current) eyeLeft.current.scale.y = lid;
    if (eyeRight.current) eyeRight.current.scale.y = lid;

    /*
     * Lip sync follows the words being read, not a recording of them: while the
     * browser's speech synthesis is speaking, the mouth opens and closes on a
     * speech-like rhythm, and it closes the moment speaking stops.
     */
    if (mouth.current) {
      const open =
        state === 'speaking'
          ? 0.15 + 0.85 * Math.abs(Math.sin(time * 9.3) * Math.sin(time * 3.1))
          : 0;
      const target = 0.05 + open * 0.3;
      mouth.current.scale.y += (target - mouth.current.scale.y) * Math.min(1, delta * 16);
    }

    // The hands lift with an answer, rest otherwise, and still for listening.
    const gesture =
      state === 'speaking'
        ? 0.14 + Math.sin(time * 2.1) * 0.2
        : state === 'thinking'
          ? 0.08
          : Math.sin(time * 0.8) * 0.025;
    if (armLeft.current) {
      armLeft.current.rotation.x += (-0.5 - gesture - armLeft.current.rotation.x) * ease;
      armLeft.current.rotation.z += (-0.16 + (state === 'speaking' ? Math.sin(time * 1.3) * 0.06 : 0) - armLeft.current.rotation.z) * ease;
    }
    if (armRight.current) {
      armRight.current.rotation.x += (-0.5 - gesture - armRight.current.rotation.x) * ease;
      armRight.current.rotation.z += (0.16 - (state === 'speaking' ? Math.sin(time * 1.3) * 0.06 : 0) - armRight.current.rotation.z) * ease;
    }
  });

  return (
    <group ref={body}>
      {/* The medical coat over the torso. */}
      <mesh position={[0, 1.16, 0]}>
        <capsuleGeometry args={[0.24, 0.44, 8, 18]} />
        <Holo color="#d9efff" accent={accentHex} opacity={0.42} emissive={0.5} />
      </mesh>
      {/* The coat's two front panels and its lapels. */}
      <mesh position={[-0.1, 1.16, 0.225]} rotation={[0, 0, 0.08]}>
        <boxGeometry args={[0.2, 0.62, 0.03]} />
        <Holo color="#e8f7ff" accent={accentHex} opacity={0.5} emissive={0.5} />
      </mesh>
      <mesh position={[0.1, 1.16, 0.225]} rotation={[0, 0, -0.08]}>
        <boxGeometry args={[0.2, 0.62, 0.03]} />
        <Holo color="#e8f7ff" accent={accentHex} opacity={0.5} emissive={0.5} />
      </mesh>
      <mesh position={[-0.11, 1.4, 0.235]} rotation={[0, 0, -0.34]}>
        <boxGeometry args={[0.07, 0.2, 0.024]} />
        <Holo color="#9fd6ff" accent={accentHex} opacity={0.62} emissive={0.7} />
      </mesh>
      <mesh position={[0.11, 1.4, 0.235]} rotation={[0, 0, 0.34]}>
        <boxGeometry args={[0.07, 0.2, 0.024]} />
        <Holo color="#9fd6ff" accent={accentHex} opacity={0.62} emissive={0.7} />
      </mesh>
      {/* The shirt beneath the coat. */}
      <mesh position={[0, 1.24, 0.21]}>
        <boxGeometry args={[0.12, 0.34, 0.03]} />
        <Holo color="#bfe6ff" accent={accentHex} opacity={0.4} emissive={0.4} />
      </mesh>
      {/* The stethoscope around the neck, and its chest piece. */}
      <mesh position={[0, 1.39, 0.2]} rotation={[0.35, 0, 0]}>
        <torusGeometry args={[0.13, 0.013, 8, 20, Math.PI]} />
        <Holo color="#8fd0ff" accent={accentHex} opacity={0.8} emissive={0.9} />
      </mesh>
      <mesh position={[0.12, 1.16, 0.24]}>
        <sphereGeometry args={[0.035, 12, 10]} />
        <Holo color="#c9efff" accent={accentHex} opacity={0.85} emissive={1} />
      </mesh>
      {/* The clinic badge on the coat. */}
      <mesh position={[-0.13, 1.13, 0.245]}>
        <boxGeometry args={[0.1, 0.13, 0.02]} />
        <Holo color="#eaf9ff" accent={accentHex} opacity={0.7} emissive={0.9} />
      </mesh>

      {/* The neck and the head, which turns and nods. */}
      <mesh position={[0, 1.51, 0]}>
        <cylinderGeometry args={[0.052, 0.06, 0.1, 12]} />
        <Holo color="#bfe6ff" accent={accentHex} opacity={0.45} emissive={0.4} />
      </mesh>
      <group ref={head} position={[0, 1.67, 0]}>
        <mesh scale={[0.94, 1.1, 0.98]}>
          <sphereGeometry args={[0.16, 20, 18]} />
          <Holo color="#d3ecff" accent={accentHex} opacity={0.5} emissive={0.5} />
        </mesh>
        {/* The hair sits a little back, so the face stays readable. */}
        <mesh position={[0, 0.03, -0.025]} scale={[0.99, 1.02, 0.98]}>
          <sphereGeometry args={[0.164, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <Holo color="#3a6f88" accent={accentHex} opacity={0.55} emissive={0.45} />
        </mesh>
        <mesh ref={eyeLeft} position={[-0.056, 0.02, 0.142]}>
          <sphereGeometry args={[0.023, 12, 10]} />
          <Holo color="#f2fbff" accent="#bfe9ff" opacity={0.95} emissive={1.4} />
        </mesh>
        <mesh ref={eyeRight} position={[0.056, 0.02, 0.142]}>
          <sphereGeometry args={[0.023, 12, 10]} />
          <Holo color="#f2fbff" accent="#bfe9ff" opacity={0.95} emissive={1.4} />
        </mesh>
        <mesh position={[0, -0.008, 0.162]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.018, 0.05, 10]} />
          <Holo color="#a8d8f2" accent={accentHex} opacity={0.5} emissive={0.5} />
        </mesh>
        <mesh ref={mouth} position={[0, -0.066, 0.146]} scale={[1.3, 0.1, 0.6]}>
          <sphereGeometry args={[0.03, 12, 10]} />
          <Holo color="#a9e2ff" accent={accentHex} opacity={0.85} emissive={1.1} />
        </mesh>
      </group>

      {/* Arms: a coat sleeve, a forearm and a hand on each side. */}
      <group ref={armLeft} position={[-0.275, 1.39, 0]} rotation={[-0.5, 0, -0.16]}>
        <mesh position={[0, -0.18, 0]}>
          <capsuleGeometry args={[0.062, 0.24, 6, 12]} />
          <Holo color="#d3ecff" accent={accentHex} opacity={0.42} emissive={0.5} />
        </mesh>
        <mesh position={[0, -0.42, 0.03]} rotation={[-0.25, 0, 0]}>
          <capsuleGeometry args={[0.05, 0.22, 6, 12]} />
          <Holo color="#c6e6fb" accent={accentHex} opacity={0.42} emissive={0.5} />
        </mesh>
        <mesh position={[0, -0.58, 0.08]}>
          <sphereGeometry args={[0.052, 12, 10]} />
          <Holo color="#d9f2ff" accent={accentHex} opacity={0.6} emissive={0.7} />
        </mesh>
      </group>
      <group ref={armRight} position={[0.275, 1.39, 0]} rotation={[-0.5, 0, 0.16]}>
        <mesh position={[0, -0.18, 0]}>
          <capsuleGeometry args={[0.062, 0.24, 6, 12]} />
          <Holo color="#d3ecff" accent={accentHex} opacity={0.42} emissive={0.5} />
        </mesh>
        <mesh position={[0, -0.42, 0.03]} rotation={[-0.25, 0, 0]}>
          <capsuleGeometry args={[0.05, 0.22, 6, 12]} />
          <Holo color="#c6e6fb" accent={accentHex} opacity={0.42} emissive={0.5} />
        </mesh>
        <mesh position={[0, -0.58, 0.08]}>
          <sphereGeometry args={[0.052, 12, 10]} />
          <Holo color="#d9f2ff" accent={accentHex} opacity={0.6} emissive={0.7} />
        </mesh>
      </group>

      {/* Trousers and shoes below the coat. */}
      {[-0.1, 0.1].map((x) => (
        <group key={`leg-${x}`}>
          <mesh position={[x, 0.42, 0]}>
            <cylinderGeometry args={[0.075, 0.062, 0.66, 12]} />
            <Holo color="#9dc4e4" accent={accentHex} opacity={0.36} emissive={0.4} />
          </mesh>
          <mesh position={[x, 0.055, 0.03]} scale={[1, 0.6, 1.5]}>
            <sphereGeometry args={[0.072, 12, 10]} />
            <Holo color="#b9dcf2" accent={accentHex} opacity={0.5} emissive={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** The base, the beam, the rings and the dust of the hologram. */
function HologramBase({
  stateRef,
  accentHex,
  profile,
}: {
  stateRef: { current: HologramState };
  accentHex: string;
  profile: Exclude<QualityProfile, 'accessible'>;
}) {
  const rings = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const orbit = useRef<THREE.Group>(null);
  const dustRef = useRef<THREE.Points>(null);
  const positions = useMemo(
    () => dust(profile === 'high' ? 120 : profile === 'balanced' ? 70 : 36),
    [profile],
  );

  useFrame((frame, delta) => {
    const state = stateRef.current;
    const speed = state === 'thinking' ? 2.6 : state === 'listening' ? 1.4 : 1;
    if (rings.current) rings.current.rotation.y += delta * 0.5 * speed;
    if (inner.current) inner.current.rotation.y -= delta * 0.32 * speed;
    if (orbit.current) {
      orbit.current.rotation.y += delta * (state === 'thinking' ? 2.2 : 0.6);
      orbit.current.rotation.x = Math.sin(frame.clock.elapsedTime * 0.5) * 0.08;
      const pulse = state === 'speaking' ? 1 + Math.sin(frame.clock.elapsedTime * 6) * 0.02 : 1;
      orbit.current.scale.setScalar(pulse);
    }
    if (dustRef.current) {
      dustRef.current.rotation.y += delta * 0.12 * speed;
      dustRef.current.position.y = Math.sin(frame.clock.elapsedTime * 0.6) * 0.04;
    }
  });

  return (
    <group>
      {/* The luminous floor of the hologram. */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.55, 40]} />
        <meshBasicMaterial color={accentHex} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.52, 0.56, 48]} />
        <meshBasicMaterial
          color="#cfeeff"
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* The light beam the figure stands in. */}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.42, 0.5, 2.4, 24, 1, true]} />
        <meshBasicMaterial
          color={accentHex}
          transparent
          opacity={0.05}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Two rings turning opposite ways on the floor of the stage. */}
      <group ref={rings} position={[0, 0.05, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.64, 0.006, 8, 64]} />
          <meshBasicMaterial
            color="#cdefff"
            transparent
            opacity={0.6}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((index) => {
          const angle = (index / 6) * Math.PI * 2;
          return (
            <mesh key={`tick-${index}`} position={[Math.cos(angle) * 0.64, 0, Math.sin(angle) * 0.64]}>
              <sphereGeometry args={[0.016, 8, 6]} />
              <meshBasicMaterial color={accentHex} transparent opacity={0.85} depthWrite={false} />
            </mesh>
          );
        })}
      </group>
      <group ref={inner} position={[0, 0.045, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.78, 0.004, 8, 64]} />
          <meshBasicMaterial
            color={accentHex}
            transparent
            opacity={0.4}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* A ring of light circling the figure, which quickens while it thinks. */}
      <group ref={orbit} position={[0, 1.05, 0]} rotation={[0.3, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.52, 0.0045, 8, 64]} />
          <meshBasicMaterial
            color="#cdefff"
            transparent
            opacity={0.5}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh position={[0.52, 0, 0]}>
          <sphereGeometry args={[0.018, 8, 6]} />
          <meshBasicMaterial color={accentHex} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      </group>

      {/* The dust suspended in the beam. */}
      <points ref={dustRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#d8f2ff"
          size={0.022}
          sizeAttenuation
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

/** The slight look down at the figure, so the whole hologram is in view. */
function Framed() {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.lookAt(0, 1.02, 0);
  }, [camera]);
  return null;
}

function DoctorScene({
  stateRef,
  accentHex,
  profile,
}: {
  stateRef: { current: HologramState };
  accentHex: string;
  profile: Exclude<QualityProfile, 'accessible'>;
}) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <pointLight position={[0.8, 2.2, 1.6]} intensity={6} color="#e6f6ff" distance={6} />
      <pointLight position={[-0.9, 1.2, 1.2]} intensity={4} color={accentHex} distance={5} />
      <Framed />
      <DoctorFigure stateRef={stateRef} accentHex={accentHex} />
      <HologramBase stateRef={stateRef} accentHex={accentHex} profile={profile} />
    </>
  );
}

/** A still hologram: shown when WebGL is missing or motion is reduced. */
function FlatHologram({ accentHex, label }: { accentHex: string; label: string }) {
  return (
    <div
      data-testid="doctor-hologram-fallback"
      aria-hidden="true"
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl"
      style={{
        background: `radial-gradient(120% 90% at 50% 100%, ${accentHex}22 0%, transparent 62%)`,
      }}
    >
      <svg viewBox="0 0 120 150" className="h-full max-h-[220px] w-auto" role="presentation">
        <defs>
          <linearGradient id="holo-coat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e8f8ff" stopOpacity="0.85" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="140" rx="42" ry="7" fill={accentHex} opacity="0.25" />
        <circle cx="60" cy="38" r="19" fill="#d3ecff" opacity="0.5" />
        <path d="M40 34c0-13 8-21 20-21s20 8 20 21c-8-6-26-6-40 0z" fill="#3a6f88" opacity="0.75" />
        <circle cx="53" cy="39" r="2.4" fill="#f2fbff" />
        <circle cx="67" cy="39" r="2.4" fill="#f2fbff" />
        <rect x="55" y="48" width="10" height="3" rx="1.5" fill="#a9e2ff" />
        <path d="M40 66c6-9 34-9 40 0l7 46c-17 7-37 7-54 0z" fill="url(#holo-coat)" />
        <path d="M60 62l-9 20 9 10 9-10z" fill="#9fd6ff" opacity="0.8" />
        <path d="M52 68c0 10 4 15 8 15s8-5 8-15" fill="none" stroke="#8fd0ff" strokeWidth="2" opacity="0.9" />
        <circle cx="72" cy="86" r="3" fill="#c9efff" />
        <rect x="44" y="84" width="10" height="12" rx="2" fill="#eaf9ff" opacity="0.8" />
        <path d="M38 68l-8 30 5 22" fill="none" stroke="#d3ecff" strokeWidth="9" strokeLinecap="round" opacity="0.45" />
        <path d="M82 68l8 30-5 22" fill="none" stroke="#d3ecff" strokeWidth="9" strokeLinecap="round" opacity="0.45" />
        <path d="M50 112l-2 26M70 112l2 26" stroke="#9dc4e4" strokeWidth="10" strokeLinecap="round" opacity="0.4" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function DoctorHologram({
  lang,
  state,
  accentHex,
  name,
}: {
  lang: LocaleCode;
  state: HologramState;
  accentHex: string;
  name: string;
}) {
  const [webgl, setWebgl] = useState(false);
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const stateRef = useRef<HologramState>(state);
  stateRef.current = state;

  // Detection happens after mount, so the static markup stays cheap.
  useEffect(() => {
    setWebgl(isWebGLAvailable());
    setProfile(detectQualityProfile());
  }, []);

  const stateLabel = lang === 'fa' ? STATE_FA[state] : STATE_EN[state];
  const label =
    lang === 'fa'
      ? `هولوگرام سه‌بعدی ${name} — ${stateLabel}`
      : `3D hologram of ${name} — ${stateLabel}`;
  const draw3d = webgl && profile !== 'accessible';
  const dpr = useMemo(
    () =>
      draw3d
        ? renderPixelRatio(
            profile as Exclude<QualityProfile, 'accessible'>,
            typeof window !== 'undefined' ? window.devicePixelRatio : 1,
          )
        : 1,
    [draw3d, profile],
  );

  return (
    <section
      data-testid="doctor-hologram"
      aria-label={label}
      className="relative flex flex-col gap-1.5 rounded-3xl border border-white/10 bg-white/[0.03] p-3"
    >
      <div className="doctor-hologram-stage h-[170px] w-full sm:h-[260px]">
        {draw3d ? (
          <SceneBoundary fallback={<FlatHologram accentHex={accentHex} label={label} />}>
            <Canvas
              dpr={dpr}
              camera={{ position: [0, 1.28, 3.35], fov: 34 }}
              gl={{ alpha: true, antialias: profile === 'high', powerPreference: 'low-power' }}
              style={{ width: '100%', height: '100%' }}
            >
              <DoctorScene
                stateRef={stateRef}
                accentHex={accentHex}
                profile={profile as Exclude<QualityProfile, 'accessible'>}
              />
            </Canvas>
          </SceneBoundary>
        ) : (
          <FlatHologram accentHex={accentHex} label={label} />
        )}
      </div>
      <p
        data-testid="doctor-hologram-state"
        className="text-center text-[11px] text-sky-200"
      >
        {stateLabel}
      </p>
    </section>
  );
}
