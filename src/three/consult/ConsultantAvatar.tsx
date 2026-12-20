import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import type { LocaleCode } from '../../types/mindsync';
import { detectQualityProfile, isWebGLAvailable, renderPixelRatio } from '../quality';
import type { QualityProfile } from '../quality';

/*
 * The consultation assistant: a male-presenting 3D digital human in a warm,
 * modern psychology consultation room, built procedurally here with Three.js
 * and React Three Fiber (no downloaded avatar model exists in this repository).
 * It is an AI assistant and never a licensed human psychologist; the label under
 * it says so in both languages.
 *
 * Its face follows the conversation state: blinking and subtle eye contact when
 * idle, a small listening tilt, an upward gaze while thinking, and a mouth and
 * brow that move while the answer is read aloud. There is no lip sync to a voice
 * recording: the mouth follows the speaking state and its timing.
 *
 * With WebGL missing or reduced motion on, the same character is a still card.
 */

export type ConsultState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

const STATE_FA: Record<ConsultState, string> = {
  idle: 'آماده — منتظر پیام شما',
  listening: 'در حال شنیدن صدای شما',
  thinking: 'در حال اندیشیدن',
  speaking: 'در حال خواندن پاسخ',
  error: 'ارتباط برقرار نیست — نوشتاری ادامه دهید',
};

const STATE_EN: Record<ConsultState, string> = {
  idle: 'Ready — waiting for your message',
  listening: 'Listening to your voice',
  thinking: 'Thinking',
  speaking: 'Reading the answer aloud',
  error: 'Not connected — carry on in text',
};

function SceneBoundary({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <SceneBoundaryInner fallback={fallback}>
      {children}
    </SceneBoundaryInner>
  );
}

class SceneBoundaryInner extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Skin({ color, roughness = 0.62 }: { color: string; roughness?: number }) {
  return <meshStandardMaterial color={color} roughness={roughness} metalness={0.02} />;
}

/** The consultant: head, hair, brows, eyes, nose, lips, ears, neck, blazer. */
function HumanFigure({ stateRef }: { stateRef: { current: ConsultState } }) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const eyeLeft = useRef<THREE.Group>(null);
  const eyeRight = useRef<THREE.Group>(null);
  const gaze = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const browLeft = useRef<THREE.Mesh>(null);
  const browRight = useRef<THREE.Mesh>(null);
  const nextBlink = useRef(2.2);
  const blinkLeft = useRef(0);

  useFrame((frame, delta) => {
    const time = frame.clock.elapsedTime;
    const state = stateRef.current;
    const ease = 1 - Math.exp(-delta * 4);

    if (body.current) body.current.position.y = Math.sin(time * 0.9) * 0.004;

    if (head.current) {
      let yaw = Math.sin(time * 0.32) * 0.06;
      let pitch = Math.sin(time * 0.24 + 1) * 0.015;
      let roll = 0;
      if (state === 'listening') {
        yaw = Math.sin(time * 0.5) * 0.03;
        pitch = 0.05;
        roll = 0.07;
      } else if (state === 'thinking') {
        yaw = -0.05 + Math.sin(time * 0.4) * 0.03;
        pitch = -0.06;
      } else if (state === 'speaking') {
        yaw = Math.sin(time * 0.6) * 0.045;
        pitch = Math.sin(time * 2.8) * 0.02;
      } else if (state === 'error') {
        pitch = 0.03;
      }
      head.current.rotation.y += (yaw - head.current.rotation.y) * ease;
      head.current.rotation.x += (pitch - head.current.rotation.x) * ease;
      head.current.rotation.z += (roll - head.current.rotation.z) * ease;
    }

    if (gaze.current) {
      gaze.current.position.x = Math.sin(time * 0.5) * 0.003;
      gaze.current.position.y = Math.sin(time * 0.7 + 1) * 0.002;
    }

    // A natural blink, a little faster while thinking or in an error.
    if (time > nextBlink.current) {
      blinkLeft.current = 0.16;
      const gap = state === 'thinking' || state === 'error' ? 2.2 : 3.4;
      nextBlink.current = time + gap + Math.abs(Math.sin(time * 1.3)) * 1.8;
    }
    let lid = 1;
    if (blinkLeft.current > 0) {
      blinkLeft.current = Math.max(0, blinkLeft.current - delta);
      lid = blinkLeft.current > 0.08 ? 0.08 : 0.6;
    }
    if (eyeLeft.current) eyeLeft.current.scale.y = lid;
    if (eyeRight.current) eyeRight.current.scale.y = lid;

    // The mouth and brows follow the speaking state; otherwise the face rests.
    const open =
      state === 'speaking'
        ? 0.12 + 0.88 * Math.abs(Math.sin(time * 8.6) * Math.sin(time * 2.9))
        : state === 'listening'
          ? 0.05
          : 0;
    if (mouth.current) {
      const target = 0.14 + open * 0.55;
      mouth.current.scale.y += (target - mouth.current.scale.y) * Math.min(1, delta * 16);
    }
    const raise = state === 'speaking' ? Math.sin(time * 4) * 0.006 : state === 'thinking' ? 0.008 : 0;
    if (browLeft.current) browLeft.current.position.y = 0.117 + raise;
    if (browRight.current) browRight.current.position.y = 0.117 + raise;
  });

  return (
    <group ref={body}>
      {/* Blazer and shirt: a calm, professional presence. */}
      <mesh position={[0, 0.12, 0]}>
        <capsuleGeometry args={[0.22, 0.42, 8, 24]} />
        <meshStandardMaterial color="#232a36" roughness={0.85} metalness={0.02} />
      </mesh>
      <mesh position={[0, 0.24, 0.185]}>
        <boxGeometry args={[0.16, 0.3, 0.02]} />
        <meshStandardMaterial color="#e6ebf1" roughness={0.8} />
      </mesh>
      <mesh position={[-0.085, 0.3, 0.2]} rotation={[0, 0, -0.38]}>
        <boxGeometry args={[0.07, 0.2, 0.016]} />
        <meshStandardMaterial color="#1b212b" roughness={0.85} />
      </mesh>
      <mesh position={[0.085, 0.3, 0.2]} rotation={[0, 0, 0.38]}>
        <boxGeometry args={[0.07, 0.2, 0.016]} />
        <meshStandardMaterial color="#1b212b" roughness={0.85} />
      </mesh>
      {/* Neck. */}
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.062, 0.07, 0.16, 20]} />
        <Skin color="#c08d6c" />
      </mesh>

      {/* Head, jaw and ears. */}
      <group ref={head} position={[0, 0.72, 0]}>
        <mesh scale={[0.9, 1.08, 0.95]}>
          <sphereGeometry args={[0.155, 32, 28]} />
          <Skin color="#c99a78" />
        </mesh>
        <mesh position={[0, -0.075, 0.03]} scale={[0.78, 0.62, 0.8]}>
          <sphereGeometry args={[0.13, 24, 20]} />
          <Skin color="#c4936f" />
        </mesh>
        {[-0.15, 0.15].map((x) => (
          <mesh key={`ear-${x}`} position={[x, -0.005, 0]} scale={[0.3, 1, 0.62]}>
            <sphereGeometry args={[0.045, 16, 12]} />
            <Skin color="#c08d6c" />
          </mesh>
        ))}

        {/* Short dark hair. */}
        <mesh position={[0, 0.035, -0.02]} scale={[0.95, 0.9, 0.98]}>
          <sphereGeometry args={[0.158, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color="#26201c" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.02, -0.11]} scale={[0.84, 0.7, 0.5]}>
          <sphereGeometry args={[0.12, 20, 14]} />
          <meshStandardMaterial color="#26201c" roughness={0.95} />
        </mesh>

        {/* Eyes: sclera, iris, pupil, and an upper lid that blinks. */}
        {[
          { x: -0.052, ref: eyeLeft },
          { x: 0.052, ref: eyeRight },
        ].map(({ x, ref }) => (
          <group key={`eye-${x}`} ref={ref} position={[x, 0.025, 0.128]}>
            <mesh scale={[1, 1, 0.5]}>
              <sphereGeometry args={[0.026, 20, 16]} />
              <meshStandardMaterial color="#f4f1ec" roughness={0.35} />
            </mesh>
            <group ref={gaze}>
              <mesh position={[0, 0, 0.019]} scale={[1, 1, 0.4]}>
                <sphereGeometry args={[0.013, 18, 14]} />
                <meshStandardMaterial color="#4b3420" roughness={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.025]} scale={[1, 1, 0.4]}>
                <sphereGeometry args={[0.0065, 12, 10]} />
                <meshStandardMaterial color="#120d09" roughness={0.25} />
              </mesh>
            </group>
            {/* Upper lid, the part that closes on a blink. */}
            <mesh position={[0, 0.014, 0.009]} scale={[1, 0.28, 0.7]}>
              <sphereGeometry args={[0.024, 16, 10]} />
              <Skin color="#b98765" />
            </mesh>
          </group>
        ))}
        {/* Brows. */}
        <mesh ref={browLeft} position={[-0.052, 0.117, 0.132]} rotation={[0, 0, 0.08]}>
          <boxGeometry args={[0.052, 0.011, 0.014]} />
          <meshStandardMaterial color="#2e2620" roughness={0.9} />
        </mesh>
        <mesh ref={browRight} position={[0.052, 0.117, 0.132]} rotation={[0, 0, -0.08]}>
          <boxGeometry args={[0.052, 0.011, 0.014]} />
          <meshStandardMaterial color="#2e2620" roughness={0.9} />
        </mesh>
        {/* Nose. */}
        <mesh position={[0, -0.006, 0.156]} rotation={[0.25, 0, 0]}>
          <coneGeometry args={[0.022, 0.07, 16]} />
          <Skin color="#c4936f" />
        </mesh>
        <mesh position={[0, -0.038, 0.17]} scale={[1.1, 0.7, 0.8]}>
          <sphereGeometry args={[0.018, 14, 10]} />
          <Skin color="#bd8a67" />
        </mesh>
        {/* The mouth, which opens with the speaking state. */}
        <mesh ref={mouth} position={[0, -0.08, 0.14]} scale={[1, 0.16, 0.6]}>
          <sphereGeometry args={[0.03, 16, 12]} />
          <meshStandardMaterial color="#8f5a52" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

/** The consultation room: warm walls, a soft lamp, a window and a plant. */
function ClinicRoom() {
  return (
    <>
      <mesh position={[0, 0, -1.4]}>
        <planeGeometry args={[5, 3.6]} />
        <meshStandardMaterial color="#d8c8b2" roughness={0.96} />
      </mesh>
      <mesh position={[0, -1.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5, 3.4]} />
        <meshStandardMaterial color="#7d6752" roughness={0.9} />
      </mesh>
      <mesh position={[-1.9, 0.1, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[3.4, 3.6]} />
        <meshStandardMaterial color="#e3d6c2" roughness={0.96} />
      </mesh>
      <mesh position={[1.9, 0.1, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[3.4, 3.6]} />
        <meshStandardMaterial color="#cfbfa9" roughness={0.96} />
      </mesh>
      {/* A tall, soft window and its warm light. */}
      <mesh position={[-1.86, 0.42, -0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.25, 1.75]} />
        <meshStandardMaterial color="#f3ead6" emissive="#f4e5c3" emissiveIntensity={0.55} roughness={0.4} />
      </mesh>
      {/* A low cabinet and a reading lamp. */}
      <mesh position={[1.25, -0.72, -0.75]}>
        <boxGeometry args={[1.2, 0.68, 0.5]} />
        <meshStandardMaterial color="#8b6c4d" roughness={0.75} />
      </mesh>
      <mesh position={[0.72, -0.1, -0.72]}>
        <cylinderGeometry args={[0.015, 0.015, 0.56, 10]} />
        <meshStandardMaterial color="#4a3a2a" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0.72, 0.2, -0.72]}>
        <coneGeometry args={[0.16, 0.2, 20, 1, true]} />
        <meshStandardMaterial color="#f0dfba" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* A plant by the window. */}
      <mesh position={[-1.35, -0.83, -0.7]}>
        <cylinderGeometry args={[0.14, 0.11, 0.3, 16]} />
        <meshStandardMaterial color="#9a6f58" roughness={0.8} />
      </mesh>
      {[0, 1, 2].map((index) => (
        <mesh
          key={`leaf-${index}`}
          position={[-1.35 + (index - 1) * 0.07, -0.5 + (index % 2) * 0.09, -0.7]}
          rotation={[0.2, 0, (index - 1) * 0.5]}
        >
          <coneGeometry args={[0.06, 0.34, 8]} />
          <meshStandardMaterial color="#3f6e4c" roughness={0.85} />
        </mesh>
      ))}
    </>
  );
}

function Framed() {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.lookAt(0, 0.68, 0);
  }, [camera]);
  return null;
}

function Scene({
  stateRef,
  profile,
}: {
  stateRef: { current: ConsultState };
  profile: Exclude<QualityProfile, 'accessible'>;
}) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <hemisphereLight args={['#f4edd8', '#7b6249', 0.7]} />
      <pointLight position={[-1.6, 1.5, 1.4]} intensity={22} color="#ffe8c0" distance={9} decay={2} />
      <pointLight position={[1.4, 1.2, 1.8]} intensity={9} color="#e6f0ff" distance={8} decay={2} />
      <Framed />
      <ClinicRoom />
      <HumanFigure stateRef={stateRef} />
      {profile !== 'low' && (
        <mesh position={[0, -1.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.6, 40]} />
          <meshStandardMaterial color="#5d4c3d" roughness={0.9} />
        </mesh>
      )}
    </>
  );
}

/** The still card shown with WebGL missing or reduced motion asked for. */
function StillConsultant({ label }: { label: string }) {
  return (
    <div
      data-testid="consult-avatar-fallback"
      role="img"
      aria-label={label}
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#e6d8c4_0%,#cdbba2_62%,#7d6752_62%,#6f5a47_100%)]"
    >
      <svg viewBox="0 0 160 200" className="h-full max-h-[320px] w-auto" aria-hidden="true">
        <defs>
          <linearGradient id="consult-coat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#303845" />
            <stop offset="100%" stopColor="#1d232d" />
          </linearGradient>
        </defs>
        <circle cx="80" cy="44" r="30" fill="#c99a78" />
        <path d="M50 40c0-20 12-32 30-32s30 12 30 32c-10-9-50-9-60 0z" fill="#26201c" />
        <circle cx="70" cy="46" r="3.4" fill="#f4f1ec" />
        <circle cx="90" cy="46" r="3.4" fill="#f4f1ec" />
        <circle cx="70" cy="46" r="1.6" fill="#3a2917" />
        <circle cx="90" cy="46" r="1.6" fill="#3a2917" />
        <path d="M64 36h12M84 36h12" stroke="#2e2620" strokeWidth="3" strokeLinecap="round" />
        <path d="M80 50v12" stroke="#b08060" strokeWidth="3" strokeLinecap="round" />
        <rect x="72" y="70" width="16" height="4" rx="2" fill="#8f5a52" />
        <rect x="66" y="78" width="28" height="26" rx="12" fill="#c08d6c" />
        <path d="M38 126c6-18 26-26 42-26s36 8 42 26l8 62H30z" fill="url(#consult-coat)" />
        <path d="M80 100l-12 22 12 10 12-10z" fill="#e6ebf1" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ConsultantAvatar({
  lang,
  state,
}: {
  lang: LocaleCode;
  state: ConsultState;
}) {
  const [webgl, setWebgl] = useState(false);
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const stateRef = useRef<ConsultState>(state);
  stateRef.current = state;

  useEffect(() => {
    setWebgl(isWebGLAvailable());
    setProfile(detectQualityProfile());
  }, []);

  const label =
    lang === 'fa'
      ? `دستیار مشاورهٔ سه‌بعدی روانپلاس — ${STATE_FA[state]}`
      : `RavanPlus 3D consultation assistant — ${STATE_EN[state]}`;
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
      data-testid="consult-avatar"
      aria-label={label}
      className="relative flex flex-col gap-2 rounded-3xl border border-white/10 bg-white/[0.03] p-3 sm:p-4"
    >
      <div className="consult-stage h-[300px] w-full overflow-hidden rounded-2xl sm:h-[380px] lg:h-[460px]">
        {draw3d ? (
          <SceneBoundary fallback={<StillConsultant label={label} />}>
            <Canvas
              dpr={dpr}
              camera={{ position: [0, 0.82, 2.2], fov: 34 }}
              gl={{ antialias: profile === 'high', powerPreference: 'low-power' }}
              style={{ width: '100%', height: '100%' }}
            >
              <Scene
                stateRef={stateRef}
                profile={profile as Exclude<QualityProfile, 'accessible'>}
              />
            </Canvas>
          </SceneBoundary>
        ) : (
          <StillConsultant label={label} />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p data-testid="consult-state" role="status" className="text-xs font-medium text-sky-200">
          {lang === 'fa' ? STATE_FA[state] : STATE_EN[state]}
        </p>
        <p className="text-[11px] text-slate-400">
          {lang === 'fa'
            ? 'دستیار هوش مصنوعی — نه روان‌شناس دارای مجوز'
            : 'AI assistant — not a licensed psychologist'}
        </p>
      </div>
    </section>
  );
}
