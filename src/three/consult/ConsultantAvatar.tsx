import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LocaleCode } from '../../types/mindsync';
import type { AvatarViseme } from '../../voice/avatarVisemes';
import { detectQualityProfile, isWebGLAvailable, renderPixelRatio } from '../quality';
import type { QualityProfile } from '../quality';

/*
 * The RavanPlus psychologist avatar is a new rigged GLB built by
 * scripts/buildAvatar.py from a CC0 realistic base and its own newly modelled
 * clinic badge (public/models/ravanplus-psychologist.glb). It is not the old
 * Mixamo woman in public/models/psychologist.glb. It is an AI assistant, not a
 * licensed person.
 *
 * Its head and available mouth controls follow the real conversation state;
 * when the browser reports a character boundary, the matching Persian viseme
 * blendshape (aa/E/I/O/U) is driven from that boundary. A browser without
 * boundaries falls back to a letter clock from the same answer. The model is
 * lazy-loaded, and reduced motion, missing WebGL or a failed asset shows a still
 * card.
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

interface ConsultantAsset {
  scene: THREE.Group;
}

interface FaceControl {
  mesh: THREE.Mesh;
  index: number;
}

let consultantAssetRequest: Promise<ConsultantAsset | null> | null = null;

function loadConsultantAsset(): Promise<ConsultantAsset | null> {
  if (consultantAssetRequest) return consultantAssetRequest;
  consultantAssetRequest = new Promise((resolve) => {
    const url = new URL('models/ravanplus-psychologist.glb', document.baseURI).href;
    new GLTFLoader().load(
      url,
      (gltf) => resolve({ scene: gltf.scene }),
      undefined,
      () => resolve(null),
    );
  });
  return consultantAssetRequest;
}

function SceneBoundary({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return <SceneBoundaryInner fallback={fallback}>{children}</SceneBoundaryInner>;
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

function HumanFigure({
  stateRef,
  visemeRef,
  onAssetFailure,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  onAssetFailure: () => void;
}) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Object3D | null>(null);
  const jaw = useRef<THREE.Object3D | null>(null);
  const headBase = useRef(new THREE.Euler());
  const jawBase = useRef(0);
  const visemeControls = useRef<Record<string, FaceControl[]>>({});
  const fallbackMouthControls = useRef<FaceControl[]>([]);
  const smileControls = useRef<FaceControl[]>([]);
  const blinkControls = useRef<FaceControl[]>([]);
  const [asset, setAsset] = useState<ConsultantAsset | null>(null);
  const nextBlink = useRef(2.2);
  const blinkLeft = useRef(0);

  useEffect(() => {
    let alive = true;
    void loadConsultantAsset().then((loaded) => {
      if (!alive) return;
      if (!loaded) {
        onAssetFailure();
        return;
      }
      setAsset(loaded);
    });
    return () => {
      alive = false;
    };
  }, [onAssetFailure]);

  const figure = useMemo(() => {
    if (!asset) return null;
    const clone = cloneRig(asset.scene) as THREE.Group;
    const bounds = new THREE.Box3().setFromObject(clone);
    const height = bounds.getSize(new THREE.Vector3()).y;
    const scale = height > 0.1 ? 1.12 / height : 0.66;
    clone.scale.setScalar(scale);
    clone.position.y = -0.3 - bounds.min.y * scale;
    clone.traverse((node) => {
      const bone = node as THREE.Bone;
      if (bone.isBone) {
        const name = bone.name.toLowerCase();
        if (!head.current && /head$/.test(name)) {
          head.current = bone;
          headBase.current.copy(bone.rotation);
        }
        if (!jaw.current && /(^|:)(jaw|mandible)$/.test(name)) {
          jaw.current = bone;
          jawBase.current = bone.rotation.x;
        }
      }
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const dictionary = mesh.morphTargetDictionary;
        if (dictionary && mesh.morphTargetInfluences) {
          const addViseme = (key: string, control: FaceControl) => {
            const list = visemeControls.current[key] ?? [];
            list.push(control);
            visemeControls.current[key] = list;
          };
          for (const [name, index] of Object.entries(dictionary)) {
            const control = { mesh, index };
            if (/blink|eye.?close/i.test(name)) {
              blinkControls.current.push(control);
            } else if (/smile/i.test(name)) {
              smileControls.current.push(control);
            } else if (/viseme[._]?aa$/i.test(name)) {
              addViseme('aa', control);
            } else if (/viseme[._]?e$/i.test(name)) {
              addViseme('E', control);
            } else if (/viseme[._]?i$/i.test(name)) {
              addViseme('I', control);
            } else if (/viseme[._]?o$/i.test(name)) {
              addViseme('O', control);
            } else if (/viseme[._]?u$/i.test(name)) {
              addViseme('U', control);
            } else if (/mouth.?open|mouth_a/i.test(name)) {
              fallbackMouthControls.current.push(control);
            }
          }
        }
      }
    });
    return clone;
  }, [asset]);

  useEffect(
    () => () => {
      head.current = null;
      jaw.current = null;
      visemeControls.current = {};
      fallbackMouthControls.current = [];
      smileControls.current = [];
      blinkControls.current = [];
    },
    [],
  );

  useFrame((frame, delta) => {
    const time = frame.clock.elapsedTime;
    const state = stateRef.current;
    const ease = 1 - Math.exp(-delta * 4);
    let blink = 0;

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
      head.current.rotation.y += (headBase.current.y + yaw - head.current.rotation.y) * ease;
      head.current.rotation.x += (headBase.current.x + pitch - head.current.rotation.x) * ease;
      head.current.rotation.z += (headBase.current.z + roll - head.current.rotation.z) * ease;
    }

    if (time > nextBlink.current) {
      blinkLeft.current = 0.16;
      const gap = state === 'thinking' || state === 'error' ? 2.2 : 3.4;
      nextBlink.current = time + gap + Math.abs(Math.sin(time * 1.3)) * 1.8;
    }
    if (blinkLeft.current > 0) {
      blinkLeft.current = Math.max(0, blinkLeft.current - delta);
      blink = blinkLeft.current > 0.08 ? 0.95 : (blinkLeft.current / 0.08) * 0.95;
    }

    /*
     * Lip movement follows the viseme the speech hook measured from the
     * answer's own letters (a browser boundary) or, when there is no boundary,
     * its fallback letter clock. The mouth shapes are eased so one shape never
     * snaps into the next.
     */
    const viseme: AvatarViseme = state === 'speaking' ? visemeRef.current : 'rest';
    const shapeEase = Math.min(1, delta * 14);
    for (const name of ['aa', 'E', 'I', 'O', 'U'] as const) {
      const target = viseme === name ? 0.72 : 0;
      for (const control of visemeControls.current[name] ?? []) {
        if (!control.mesh.morphTargetInfluences) continue;
        const current = control.mesh.morphTargetInfluences[control.index] ?? 0;
        control.mesh.morphTargetInfluences[control.index] =
          current + (target - current) * shapeEase;
      }
    }
    const fallbackOpen =
      state === 'speaking' && viseme === 'rest'
        ? 0.10 + 0.20 * Math.abs(Math.sin(time * 6.8))
        : 0;
    for (const control of fallbackMouthControls.current) {
      if (!control.mesh.morphTargetInfluences) continue;
      const current = control.mesh.morphTargetInfluences[control.index] ?? 0;
      control.mesh.morphTargetInfluences[control.index] =
        current + (fallbackOpen - current) * shapeEase;
    }
    const smileTarget =
      state === 'idle' || state === 'listening' ? 0.16 : state === 'speaking' ? 0.08 : 0;
    for (const control of smileControls.current) {
      if (!control.mesh.morphTargetInfluences) continue;
      const current = control.mesh.morphTargetInfluences[control.index] ?? 0;
      control.mesh.morphTargetInfluences[control.index] =
        current + (smileTarget - current) * Math.min(1, delta * 6);
    }
    if (jaw.current) {
      const jawOpen =
        state === 'speaking' && (viseme === 'aa' || viseme === 'O' || viseme === 'U')
          ? 0.08
          : 0;
      jaw.current.rotation.x +=
        (jawBase.current + jawOpen - jaw.current.rotation.x) * Math.min(1, delta * 12);
    }
    for (const control of blinkControls.current) {
      if (control.mesh.morphTargetInfluences) control.mesh.morphTargetInfluences[control.index] = blink;
    }
  });

  if (!figure) return null;
  return (
    <group ref={body}>
      <primitive object={figure} />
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
      <mesh position={[-1.86, 0.42, -0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.25, 1.75]} />
        <meshStandardMaterial color="#f3ead6" emissive="#f4e5c3" emissiveIntensity={0.55} roughness={0.4} />
      </mesh>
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
  visemeRef,
  profile,
  onAssetFailure,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  profile: Exclude<QualityProfile, 'accessible'>;
  onAssetFailure: () => void;
}) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <hemisphereLight args={['#f4edd8', '#7b6249', 0.7]} />
      <pointLight position={[-1.6, 1.5, 1.4]} intensity={22} color="#ffe8c0" distance={9} decay={2} />
      <pointLight position={[1.4, 1.2, 1.8]} intensity={9} color="#e6f0ff" distance={8} decay={2} />
      <Framed />
      <ClinicRoom />
      <HumanFigure stateRef={stateRef} visemeRef={visemeRef} onAssetFailure={onAssetFailure} />
      {profile !== 'low' && (
        <mesh position={[0, -1.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.6, 40]} />
          <meshStandardMaterial color="#5d4c3d" roughness={0.9} />
        </mesh>
      )}
    </>
  );
}

/** The still card shown with WebGL missing, reduced motion or a failed model. */
function StillConsultant({ label }: { label: string }) {
  return (
    <div
      data-testid="consult-avatar-fallback"
      role="img"
      aria-label={label}
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl bg-[linear-gradient(180deg,#e8dfd0_0%,#d3c2ad_62%,#806e5b_62%,#6f5a47_100%)]"
    >
      <svg viewBox="0 0 160 200" className="h-full max-h-[320px] w-auto" aria-hidden="true">
        <defs>
          <linearGradient id="consult-coat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ebe5d8" />
            <stop offset="100%" stopColor="#d4c9b5" />
          </linearGradient>
        </defs>
        <path d="M48 58c-5-29 9-48 32-48s37 19 32 49l-2 47H49z" fill="#35271f" />
        <circle cx="80" cy="45" r="27" fill="#c99a78" />
        <path d="M53 43c3-24 15-34 28-34 16 0 28 13 29 34-11-9-18-13-29-13s-18 5-28 13z" fill="#35271f" />
        <circle cx="70" cy="47" r="3" fill="#f5f0e8" />
        <circle cx="90" cy="47" r="3" fill="#f5f0e8" />
        <circle cx="70" cy="47" r="1.4" fill="#3a2917" />
        <circle cx="90" cy="47" r="1.4" fill="#3a2917" />
        <path d="M64 37h12M84 37h12" stroke="#35271f" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M80 51v10" stroke="#b08060" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M73 69q7 4 14 0" fill="none" stroke="#8f5a52" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M67 73h26l8 24H59z" fill="#c08d6c" />
        <path d="M39 126c6-18 25-27 41-27s35 9 41 27l8 62H31z" fill="url(#consult-coat)" />
        <path d="M80 101l-12 22 12 11 12-11z" fill="#b49a7c" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ConsultantAvatar({
  lang,
  state,
  viseme = 'rest',
}: {
  lang: LocaleCode;
  state: ConsultState;
  viseme?: AvatarViseme;
}) {
  const [webgl, setWebgl] = useState(false);
  const [profile, setProfile] = useState<QualityProfile>('accessible');
  const [assetFailed, setAssetFailed] = useState(false);
  const stateRef = useRef<ConsultState>(state);
  stateRef.current = state;
  const visemeRef = useRef<AvatarViseme>(viseme);
  visemeRef.current = viseme;

  useEffect(() => {
    setWebgl(isWebGLAvailable());
    setProfile(detectQualityProfile());
  }, []);

  const onAssetFailure = useCallback(() => setAssetFailed(true), []);
  const label =
    lang === 'fa'
      ? `همراه هوش مصنوعی سه‌بعدی روان‌پلاس — ${STATE_FA[state]}`
      : `RavanPlus 3D AI companion — ${STATE_EN[state]}`;
  const draw3d = webgl && profile !== 'accessible' && !assetFailed;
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
                visemeRef={visemeRef}
                profile={profile as Exclude<QualityProfile, 'accessible'>}
                onAssetFailure={onAssetFailure}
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
