import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LocaleCode } from '../../types/mindsync';
import type { AvatarViseme } from '../../voice/avatarVisemes';
import { detectQualityProfile, isWebGLAvailable, renderPixelRatio } from '../quality';
import type { QualityProfile } from '../quality';
import { QualityWatcher, RenderScaleSync } from '../QualitySync';
import {
  disposePsychologistClone,
  installPsychologistTargets,
  loadPsychologistAsset,
  psychologistBone,
  releasePsychologistAsset,
  relaxPsychologistArms,
  retainPsychologistAsset,
  subscribePsychologistUpgrade,
  type PsychologistAsset,
} from '../avatar/psychologist';

/*
 * The RavanPlus psychologist avatar is the shared premium Noor: Microsoft
 * Rocketbox Business_Female_01 (MIT), built by scripts/buildPremiumAvatar.py
 * into public/models/ravanplus-noor-lite.glb and progressively upgraded to
 * ravanplus-noor-hd.glb. The lite rig loads first and the previous CC0 Grab3D
 * woman (ravanplus-clinician.glb) remains the fallback. It is an AI assistant,
 * not a licensed person.
 *
 * Premium Noor has 80 bones (body, fingers and facial bones), 52 ARKit facial
 * targets and five Persian visemes. The real morph targets drive blinking,
 * eye gaze, brows, cheeks, jaw, lips and the smile/listening states; the
 * fallback GLB keeps its runtime mouth/smile/blink targets. The model is
 * lazy-loaded, adapts its pixel ratio to measured FPS, and reduced motion,
 * missing WebGL or a failed asset shows a still card.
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

interface FaceControl {
  mesh: THREE.Mesh;
  index: number;
}

function easeFace(controls: FaceControl[], target: number, ease: number): void {
  for (const control of controls) {
    const influences = control.mesh.morphTargetInfluences;
    if (!influences) continue;
    const current = influences[control.index] ?? 0;
    influences[control.index] = current + (target - current) * ease;
  }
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
  onAssetReady,
  loadDelay = 0,
  quality,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  onAssetFailure: () => void;
  onAssetReady: () => void;
  loadDelay?: number;
  quality: Exclude<QualityProfile, 'accessible'>;
}) {
  const gl = useThree((state) => state.gl);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Object3D | null>(null);
  const jaw = useRef<THREE.Object3D | null>(null);
  const headBase = useRef(new THREE.Euler());
  const jawBase = useRef(0);
  const visemeControls = useRef<Record<string, FaceControl[]>>({});
  const fallbackMouthControls = useRef<FaceControl[]>([]);
  const smileControls = useRef<FaceControl[]>([]);
  const blinkControls = useRef<FaceControl[]>([]);
  const gazeInLeft = useRef<FaceControl[]>([]);
  const gazeInRight = useRef<FaceControl[]>([]);
  const gazeOutLeft = useRef<FaceControl[]>([]);
  const gazeOutRight = useRef<FaceControl[]>([]);
  const gazeUp = useRef<FaceControl[]>([]);
  const gazeDown = useRef<FaceControl[]>([]);
  const browInnerUp = useRef<FaceControl[]>([]);
  const browDown = useRef<FaceControl[]>([]);
  const browOuterUp = useRef<FaceControl[]>([]);
  const cheekSquint = useRef<FaceControl[]>([]);
  const eyeWide = useRef<FaceControl[]>([]);
  const mouthPress = useRef<FaceControl[]>([]);
  const jawOpen = useRef<FaceControl[]>([]);
  const mouthFunnel = useRef<FaceControl[]>([]);
  const mouthPucker = useRef<FaceControl[]>([]);
  const [asset, setAsset] = useState<PsychologistAsset | null>(null);
  const nextBlink = useRef(2.2);
  const blinkLeft = useRef(0);
  const armLeft = useRef<THREE.Bone | null>(null);
  const armRight = useRef<THREE.Bone | null>(null);
  const armLeftBase = useRef(new THREE.Euler());
  const armRightBase = useRef(new THREE.Euler());

  useEffect(() => {
    let alive = true;
    // The chat opens at once; the 13 MB rig starts loading just after its
    // first paint, so it never holds the composer or a first answer back.
    const start = () => {
      void loadPsychologistAsset(gl, quality).then((loaded) => {
        if (!alive) return;
        if (!loaded) {
          onAssetFailure();
          return;
        }
        setAsset(loaded);
        onAssetReady();
      });
    };
    const timer = window.setTimeout(start, loadDelay);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [gl, onAssetFailure, onAssetReady, loadDelay, quality]);

  useEffect(
    () =>
      subscribePsychologistUpgrade((upgraded) => {
        setAsset((current) => (current && current.level === 'lite' ? upgraded : current));
      }),
    [],
  );

  const figure = useMemo(() => {
    if (!asset) return null;
    const clone = cloneRig(asset.scene) as THREE.Group;
    installPsychologistTargets(clone);
    relaxPsychologistArms(clone);
    const leftArm = psychologistBone(clone, 'LeftArm');
    const rightArm = psychologistBone(clone, 'RightArm');
    armLeft.current = leftArm;
    armRight.current = rightArm;
    if (leftArm) armLeftBase.current.copy(leftArm.rotation);
    if (rightArm) armRightBase.current.copy(rightArm.rotation);
    clone.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(clone, asset.level !== 'fallback');
    const height = bounds.getSize(new THREE.Vector3()).y;
    const scale = height > 0.1 ? 1.12 / height : 0.66;
    clone.scale.setScalar(scale);
    clone.position.y = -0.3 - bounds.min.y * scale;
    if (typeof window !== 'undefined') {
      (window as unknown as { __RAVANPLUS_NOOR__?: unknown }).__RAVANPLUS_NOOR__ = {
        level: asset.level,
        height,
        scale,
        minY: bounds.min.y,
        maxY: bounds.max.y,
        positionY: clone.position.y,
      };
    }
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
          for (const [rawName, index] of Object.entries(dictionary)) {
            const name = rawName.toLowerCase();
            const control = { mesh, index };
            if (/blink|eye.?close/i.test(name)) {
              blinkControls.current.push(control);
            } else if (/smile/i.test(name)) {
              smileControls.current.push(control);
            } else if (/vi[._]?10[._]?aa$|viseme[._]?aa$/i.test(name)) {
              addViseme('aa', control);
            } else if (/vi[._]?11[._]?e$|viseme[._]?e$/i.test(name)) {
              addViseme('E', control);
            } else if (/vi[._]?12[._]?i$|viseme[._]?i$/i.test(name)) {
              addViseme('I', control);
            } else if (/vi[._]?13[._]?o$|viseme[._]?o$/i.test(name)) {
              addViseme('O', control);
            } else if (/vi[._]?14[._]?u$|viseme[._]?u$/i.test(name)) {
              addViseme('U', control);
            } else if (/eyelookinleft/.test(name)) {
              gazeInLeft.current.push(control);
            } else if (/eyelookinright/.test(name)) {
              gazeInRight.current.push(control);
            } else if (/eyelookoutleft/.test(name)) {
              gazeOutLeft.current.push(control);
            } else if (/eyelookoutright/.test(name)) {
              gazeOutRight.current.push(control);
            } else if (/eyelookup/.test(name)) {
              gazeUp.current.push(control);
            } else if (/eyelookdown/.test(name)) {
              gazeDown.current.push(control);
            } else if (/browinnerup/.test(name)) {
              browInnerUp.current.push(control);
            } else if (/browdown/.test(name)) {
              browDown.current.push(control);
            } else if (/browouterup/.test(name)) {
              browOuterUp.current.push(control);
            } else if (/cheeksquint/.test(name)) {
              cheekSquint.current.push(control);
            } else if (/eyewide/.test(name)) {
              eyeWide.current.push(control);
            } else if (/mouthpress/.test(name)) {
              mouthPress.current.push(control);
            } else if (/mouthfunnel/.test(name)) {
              mouthFunnel.current.push(control);
            } else if (/mouthpucker/.test(name)) {
              mouthPucker.current.push(control);
            } else if (/jawopen/.test(name)) {
              jawOpen.current.push(control);
            } else if (/mouth.?open|mouth_a/i.test(name)) {
              fallbackMouthControls.current.push(control);
            }
          }
        }
      }
    });
    return clone;
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    retainPsychologistAsset(asset);
    return () => releasePsychologistAsset(asset);
  }, [asset]);

  useEffect(
    () => () => {
      if (figure) disposePsychologistClone(figure);
      head.current = null;
      jaw.current = null;
      armLeft.current = null;
      armRight.current = null;
      visemeControls.current = {};
      fallbackMouthControls.current = [];
      smileControls.current = [];
      blinkControls.current = [];
      gazeInLeft.current = [];
      gazeInRight.current = [];
      gazeOutLeft.current = [];
      gazeOutRight.current = [];
      gazeUp.current = [];
      gazeDown.current = [];
      browInnerUp.current = [];
      browDown.current = [];
      browOuterUp.current = [];
      cheekSquint.current = [];
      eyeWide.current = [];
      mouthPress.current = [];
      jawOpen.current = [];
      mouthFunnel.current = [];
      mouthPucker.current = [];
    },
    [figure],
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
     * Premium Noor uses the GLB's real ARKit + Persian viseme blendshapes:
     * lips, jaw, cheeks, brows, eyelids and eye gaze. The fallback GLB keeps
     * its runtime mouthOpen target and is the only path with vertex-built
     * shapes; nothing deforms the premium face's vertices on the CPU.
     */
    const viseme: AvatarViseme = state === 'speaking' ? visemeRef.current : 'rest';
    const shapeEase = Math.min(1, delta * 14);
    const hasVisemeShapes = (['aa', 'E', 'I', 'O', 'U'] as const).some(
      (name) => (visemeControls.current[name]?.length ?? 0) > 0,
    );
    for (const name of ['aa', 'E', 'I', 'O', 'U'] as const) {
      easeFace(visemeControls.current[name] ?? [], viseme === name ? 0.72 : 0, shapeEase);
    }
    const mouthAmount: Record<AvatarViseme, number> = {
      aa: 0.55,
      E: 0.3,
      I: 0.18,
      O: 0.48,
      U: 0.4,
      rest: 0,
    };
    const fallbackOpen =
      state === 'speaking'
        ? hasVisemeShapes
          ? viseme === 'rest'
            ? 0.10 + 0.20 * Math.abs(Math.sin(time * 6.8))
            : 0
          : viseme === 'rest'
            ? 0.18 + 0.24 * Math.abs(Math.sin(time * 6.8))
            : mouthAmount[viseme] * (0.88 + 0.12 * Math.abs(Math.sin(time * 9)))
        : 0;
    easeFace(fallbackMouthControls.current, fallbackOpen, shapeEase);

    // A calm smile when idle/listening, softer while reading the answer.
    const smileTarget =
      state === 'listening' ? 0.18 : state === 'idle' ? 0.13 : state === 'speaking' ? 0.08 : 0;
    easeFace(smileControls.current, smileTarget, Math.min(1, delta * 6));

    // Eye contact: forward with a slow drift; glance up while thinking and
    // keep the eyes on the speaker while listening.
    const gazeYaw =
      state === 'thinking'
        ? -0.16 + Math.sin(time * 0.35) * 0.08
        : Math.sin(time * 0.22) * 0.12;
    const gazePitch =
      state === 'thinking'
        ? 0.16
        : state === 'listening'
          ? 0.04
          : Math.sin(time * 0.18) * 0.03;
    const lookRight = Math.max(0, gazeYaw) * 0.45;
    const lookLeft = Math.max(0, -gazeYaw) * 0.45;
    easeFace(gazeInLeft.current, lookRight, shapeEase);
    easeFace(gazeOutLeft.current, lookLeft, shapeEase);
    easeFace(gazeInRight.current, lookLeft, shapeEase);
    easeFace(gazeOutRight.current, lookRight, shapeEase);
    easeFace(gazeUp.current, Math.max(0, gazePitch) * 0.5, shapeEase);
    easeFace(gazeDown.current, Math.max(0, -gazePitch) * 0.5, shapeEase);

    // Listening lifts the brows and widens the eyes a little; thinking softens
    // the brows and presses the lips; a smile lifts the cheeks.
    const expressionEase = Math.min(1, delta * 6);
    easeFace(
      browInnerUp.current,
      state === 'listening' ? 0.22 : state === 'idle' ? 0.08 : 0.02,
      expressionEase,
    );
    easeFace(browDown.current, state === 'thinking' ? 0.18 : 0, expressionEase);
    easeFace(
      browOuterUp.current,
      state === 'listening' ? 0.12 : state === 'idle' ? 0.04 : 0,
      expressionEase,
    );
    easeFace(
      cheekSquint.current,
      state === 'speaking' ? 0.06 : state === 'idle' || state === 'listening' ? 0.12 : 0,
      expressionEase,
    );
    easeFace(eyeWide.current, state === 'listening' ? 0.08 : 0, expressionEase);
    easeFace(mouthPress.current, state === 'thinking' ? 0.12 : 0, expressionEase);

    // A small jaw opening under the viseme shapes gives the speech its depth.
    const jawAmount =
      viseme === 'aa'
        ? 0.2
        : viseme === 'O'
          ? 0.15
          : viseme === 'U'
            ? 0.12
            : viseme === 'E'
              ? 0.06
              : viseme === 'I'
                ? 0.04
                : 0;
    easeFace(jawOpen.current, state === 'speaking' ? jawAmount : 0, shapeEase);
    easeFace(
      mouthFunnel.current,
      state === 'speaking' && (viseme === 'O' || viseme === 'U') ? 0.12 : 0,
      shapeEase,
    );
    easeFace(
      mouthPucker.current,
      state === 'speaking' && (viseme === 'U' || viseme === 'O') ? 0.08 : 0,
      shapeEase,
    );
    if (jaw.current) {
      const jawOpenBone =
        state === 'speaking' && (viseme === 'aa' || viseme === 'O' || viseme === 'U')
          ? 0.08
          : 0;
      jaw.current.rotation.x +=
        (jawBase.current + jawOpenBone - jaw.current.rotation.x) * Math.min(1, delta * 12);
    }
    // The hands stay relaxed at the sides and lift a little with an answer.
    const gesture =
      state === 'speaking'
        ? Math.sin(time * 1.8) * 0.035
        : state === 'listening'
          ? 0.012 + Math.sin(time * 0.8) * 0.008
          : Math.sin(time * 0.55) * 0.008;
    if (armLeft.current) armLeft.current.rotation.z = armLeftBase.current.z + gesture;
    if (armRight.current) armRight.current.rotation.z = armRightBase.current.z - gesture;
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
function ClinicRoom({ accentHex }: { accentHex: string }) {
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
      {/* A tiny room-specific lamp, so the active room is felt and not only read. */}
      <pointLight position={[1.3, 0.9, 0.2]} intensity={2.4} color={accentHex} distance={4} decay={2} />
      <mesh position={[-1.86, 1.35, -0.42]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.18, 0.18]} />
        <meshStandardMaterial color={accentHex} emissive={accentHex} emissiveIntensity={0.8} roughness={0.5} />
      </mesh>
    </>
  );
}

function Framed({ lookAtY = 0.68 }: { lookAtY?: number }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.lookAt(0, lookAtY, 0);
  }, [camera, lookAtY]);
  return null;
}

function Scene({
  stateRef,
  visemeRef,
  profile,
  onAssetFailure,
  onAssetReady,
  loadDelay,
  onQualityChange,
  accentHex,
  lookAtY,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  profile: Exclude<QualityProfile, 'accessible'>;
  onAssetFailure: () => void;
  onAssetReady: () => void;
  loadDelay: number;
  onQualityChange: (profile: Exclude<QualityProfile, 'accessible'>) => void;
  accentHex: string;
  lookAtY: number;
}) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <hemisphereLight args={['#f4edd8', '#7b6249', 0.7]} />
      <pointLight position={[-1.6, 1.5, 1.4]} intensity={22} color="#ffe8c0" distance={9} decay={2} />
      <pointLight position={[1.4, 1.2, 1.8]} intensity={9} color="#e6f0ff" distance={8} decay={2} />
      <RenderScaleSync profile={profile} />
      <QualityWatcher profile={profile} onChange={onQualityChange} />
      <Framed lookAtY={lookAtY} />
      <ClinicRoom accentHex={accentHex} />
      <HumanFigure
        stateRef={stateRef}
        visemeRef={visemeRef}
        onAssetFailure={onAssetFailure}
        onAssetReady={onAssetReady}
        loadDelay={loadDelay}
        quality={profile}
      />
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
function StillConsultant({ label, testId }: { label: string; testId: string }) {
  return (
    <div
      data-testid={testId}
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
  variant = 'consult',
  accentHex = '#8ee7e1',
  name,
}: {
  lang: LocaleCode;
  state: ConsultState;
  viseme?: AvatarViseme;
  /** The chat page keeps its own doctor-hologram test ids and compact stage. */
  variant?: 'consult' | 'chat';
  accentHex?: string;
  name?: string;
}) {
  const [webgl, setWebgl] = useState(false);
  const [detected, setDetected] = useState<QualityProfile>('accessible');
  const [profile, setProfile] = useState<Exclude<QualityProfile, 'accessible'>>('balanced');
  const [assetFailed, setAssetFailed] = useState(false);
  const [avatarReady, setAvatarReady] = useState(false);
  const stateRef = useRef<ConsultState>(state);
  stateRef.current = state;
  const visemeRef = useRef<AvatarViseme>(viseme);
  visemeRef.current = viseme;
  const chat = variant === 'chat';

  useEffect(() => {
    setWebgl(isWebGLAvailable());
    const detectedProfile = detectQualityProfile();
    setDetected(detectedProfile);
    if (detectedProfile !== 'accessible') {
      setProfile(detectedProfile as Exclude<QualityProfile, 'accessible'>);
    }
  }, []);

  const onQualityChange = useCallback(
    (next: Exclude<QualityProfile, 'accessible'>) => setProfile(next),
    [],
  );
  const onAssetFailure = useCallback(() => setAssetFailed(true), []);
  const onAssetReady = useCallback(() => setAvatarReady(true), []);
  const loadDelay = chat ? 1200 : 0;
  const stateLabel = lang === 'fa' ? STATE_FA[state] : STATE_EN[state];
  const displayName = name ?? (lang === 'fa' ? 'نور' : 'Noor');
  const label = chat
    ? lang === 'fa'
      ? `هولوگرام سه‌بعدی ${displayName} — ${stateLabel}`
      : `3D hologram of ${displayName} — ${stateLabel}`
    : lang === 'fa'
      ? `همراه هوش مصنوعی سه‌بعدی روان‌پلاس — ${stateLabel}`
      : `RavanPlus 3D AI companion — ${stateLabel}`;
  const draw3d = webgl && detected !== 'accessible' && !assetFailed;
  const dpr = useMemo(
    () =>
      draw3d
        ? renderPixelRatio(
            profile,
            typeof window !== 'undefined' ? window.devicePixelRatio : 1,
          )
        : 1,
    [draw3d, profile],
  );
  const camera = chat
    ? { position: [0, 0.86, 2.1] as [number, number, number], fov: 34 }
    : { position: [0, 0.82, 2.2] as [number, number, number], fov: 34 };
  const lookAtY = chat ? 0.72 : 0.68;
  const fallbackTestId = chat ? 'doctor-hologram-fallback' : 'consult-avatar-fallback';
  const stateTestId = chat ? 'doctor-hologram-state' : 'consult-state';

  return (
    <section
      data-testid={chat ? 'doctor-hologram' : 'consult-avatar'}
      data-avatar-ready={avatarReady ? 'true' : 'false'}
      aria-label={label}
      className={
        chat
          ? 'relative flex flex-col gap-1.5 rounded-3xl border border-white/10 bg-white/[0.03] p-3'
          : 'relative flex flex-col gap-2 rounded-3xl border border-white/10 bg-white/[0.03] p-3 sm:p-4'
      }
    >
      <div
        className={
          chat
            ? 'doctor-hologram-stage h-[170px] w-full overflow-hidden rounded-2xl sm:h-[260px]'
            : 'consult-stage h-[300px] w-full overflow-hidden rounded-2xl sm:h-[380px] lg:h-[460px]'
        }
      >
        {draw3d ? (
          <SceneBoundary fallback={<StillConsultant label={label} testId={fallbackTestId} />}>
            <Canvas
              dpr={dpr}
              camera={camera}
              gl={{ antialias: profile === 'high', powerPreference: 'low-power' }}
              style={{ width: '100%', height: '100%' }}
            >
              <Scene
                stateRef={stateRef}
                visemeRef={visemeRef}
                profile={profile}
                onAssetFailure={onAssetFailure}
                onAssetReady={onAssetReady}
                loadDelay={loadDelay}
                onQualityChange={onQualityChange}
                accentHex={accentHex}
                lookAtY={lookAtY}
              />
            </Canvas>
          </SceneBoundary>
        ) : (
          <StillConsultant label={label} testId={fallbackTestId} />
        )}
      </div>
      <div
        className={
          chat
            ? 'flex items-center justify-center gap-2 px-1'
            : 'flex flex-wrap items-center justify-between gap-2 px-1'
        }
      >
        <p
          data-testid={stateTestId}
          role="status"
          className={
            chat ? 'text-center text-[11px] text-sky-200' : 'text-xs font-medium text-sky-200'
          }
        >
          {stateLabel}
        </p>
        {!chat && (
          <p className="text-[11px] text-slate-400">
            {lang === 'fa'
              ? `${displayName} — دستیار هوش مصنوعی، نه روان‌شناس دارای مجوز`
              : `${displayName} — AI assistant, not a licensed psychologist`}
          </p>
        )}
      </div>
    </section>
  );
}
