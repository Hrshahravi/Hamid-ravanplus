import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { LocaleCode } from '../../types/mindsync';
import type { AvatarViseme } from '../../voice/avatarVisemes';
import {
  approachExpressionTargetsInto,
  blinkIntervalFor,
  expressionForTurn,
  expressionTargets,
  gazeSteadinessFor,
  type AvatarExpression,
  type ExpressionTargets,
} from '../../voice/avatarExpression';
import { detectQualityProfile, isWebGLAvailable, renderPixelRatio } from '../quality';
import type { QualityProfile } from '../quality';
import { QualityWatcher, RenderScaleSync } from '../QualitySync';
import { ClinicStage, StageEnvironment } from './ClinicStage';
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
import { updateNoorHologramTime } from '../avatar/hologram';

/*
 * The RavanPlus psychologist avatar is the shared Noor: a CC0 HumanForge adult
 * woman (with the earlier Rocketbox and Grab3D GLBs as fallbacks), rendered as
 * a luminous cyan digital-woman hologram. The real skeleton, facial blendshapes
 * and expression/lip-sync targets stay live; the hologram material replaces
 * only the surface. It is an AI assistant, not a licensed person.
 *
 * The model is lazy-loaded, adapts its pixel ratio to measured FPS, and reduced
 * motion, missing WebGL or a failed asset shows a hologram still card.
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

/** Hoisted frame constants so useFrame allocates nothing for them. */
const VISEME_SHAPES = ['aa', 'E', 'I', 'O', 'U'] as const;
const MOUTH_AMOUNT: Record<AvatarViseme, number> = {
  aa: 0.55,
  E: 0.3,
  I: 0.18,
  O: 0.48,
  U: 0.4,
  rest: 0,
};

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
  expressionRef,
  onAssetFailure,
  onAssetReady,
  loadDelay = 0,
  quality,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  expressionRef: { current: AvatarExpression };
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
  const mouthClose = useRef<FaceControl[]>([]);
  const mouthLowerDown = useRef<FaceControl[]>([]);
  const mouthUpperUp = useRef<FaceControl[]>([]);
  const mouthStretch = useRef<FaceControl[]>([]);
  const [asset, setAsset] = useState<PsychologistAsset | null>(null);
  const blinkClock = useRef({ t: -1, next: 2.2, double: false });
  const armLeft = useRef<THREE.Bone | null>(null);
  const armRight = useRef<THREE.Bone | null>(null);
  const armLeftBase = useRef(new THREE.Euler());
  const armRightBase = useRef(new THREE.Euler());
  const spine = useRef<THREE.Bone | null>(null);
  const spineBase = useRef(new THREE.Euler());
  const neck = useRef<THREE.Bone | null>(null);
  const neckBase = useRef(new THREE.Euler());
  const clavicleLeft = useRef<THREE.Bone | null>(null);
  const clavicleRight = useRef<THREE.Bone | null>(null);
  const clavicleLeftBase = useRef(new THREE.Euler());
  const clavicleRightBase = useRef(new THREE.Euler());
  const forearmLeft = useRef<THREE.Bone | null>(null);
  const forearmRight = useRef<THREE.Bone | null>(null);
  const forearmLeftBase = useRef(new THREE.Euler());
  const forearmRightBase = useRef(new THREE.Euler());
  const handLeft = useRef<THREE.Bone | null>(null);
  const handRight = useRef<THREE.Bone | null>(null);
  const handLeftBase = useRef(new THREE.Euler());
  const handRightBase = useRef(new THREE.Euler());
  const gaze = useRef({ yaw: 0, pitch: 0, next: 0 });
  /** The expression targets actually applied, smoothed frame by frame. */
  const faceNow = useRef<ExpressionTargets>(expressionTargets('neutral'));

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

    const namedBones = new Map<string, THREE.Bone>();
    clone.traverse((node) => {
      const bone = node as THREE.Bone;
      if (!bone.isBone) return;
      namedBones.set(bone.name.toLowerCase().replace(/[\s_-]/g, ''), bone);
    });
    const findBone = (...suffixes: string[]): THREE.Bone | null => {
      for (const suffix of suffixes) {
        for (const [name, bone] of namedBones) {
          if (name.endsWith(suffix)) return bone;
        }
      }
      return null;
    };
    const bind = (
      bone: THREE.Bone | null,
      target: { current: THREE.Bone | null },
      base: { current: THREE.Euler },
    ) => {
      target.current = bone;
      if (bone) base.current.copy(bone.rotation);
    };
    bind(findBone('spine2', 'spine1', 'spine'), spine, spineBase);
    bind(findBone('neck'), neck, neckBase);
    bind(findBone('lclavicle', 'leftshoulder'), clavicleLeft, clavicleLeftBase);
    bind(findBone('rclavicle', 'rightshoulder'), clavicleRight, clavicleRightBase);
    bind(findBone('lforearm', 'leftforearm'), forearmLeft, forearmLeftBase);
    bind(findBone('rforearm', 'rightforearm'), forearmRight, forearmRightBase);
    bind(findBone('lhand', 'lefthand'), handLeft, handLeftBase);
    bind(findBone('rhand', 'righthand'), handRight, handRightBase);

    clone.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(clone, asset.level !== 'fallback');
    const height = bounds.getSize(new THREE.Vector3()).y;
    // Real human scale in metres: the clinic stage is built around a 1.70 m
    // standing figure, so the old squeezed 1.12 m showroom scale is gone.
    const scale = height > 0.1 ? 1.7 / height : 1;
    clone.scale.setScalar(scale);
    clone.position.set(0, -bounds.min.y * scale, 0);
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
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const hologram = materials.every((material) => material?.name?.startsWith('noor-hologram'));
        mesh.castShadow = !hologram;
        mesh.receiveShadow = !hologram;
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
            } else if (/cheeksquint/.test(name) || /eyesquint/.test(name)) {
              cheekSquint.current.push(control);
            } else if (/eyewide/.test(name)) {
              eyeWide.current.push(control);
            } else if (/mouthpress/.test(name)) {
              mouthPress.current.push(control);
            } else if (/mouthfunnel/.test(name)) {
              mouthFunnel.current.push(control);
            } else if (/mouthpucker/.test(name)) {
              mouthPucker.current.push(control);
            } else if (/mouthclose/.test(name)) {
              mouthClose.current.push(control);
            } else if (/mouthlowerdown/.test(name)) {
              mouthLowerDown.current.push(control);
            } else if (/mouthupperup/.test(name)) {
              mouthUpperUp.current.push(control);
            } else if (/mouthstretch/.test(name)) {
              mouthStretch.current.push(control);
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
      spine.current = null;
      neck.current = null;
      clavicleLeft.current = null;
      clavicleRight.current = null;
      forearmLeft.current = null;
      forearmRight.current = null;
      handLeft.current = null;
      handRight.current = null;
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
      mouthClose.current = [];
      mouthLowerDown.current = [];
      mouthUpperUp.current = [];
      mouthStretch.current = [];
      faceNow.current = expressionTargets('neutral');
    },
    [figure],
  );

  useFrame((frame, delta) => {
    const time = frame.clock.elapsedTime;
    updateNoorHologramTime(time);
    const state = stateRef.current;
    const ease = 1 - Math.exp(-delta * 3.4);
    const breath = Math.sin(time * 1.12);
    /*
     * The turn's expression shapes the face through the real blendshapes. A
     * caller that leaves the default neutral still gets an attentive face while
     * listening and a focused one while thinking.
     */
    const expressionNow =
      expressionRef.current === 'neutral' ? expressionForTurn({ state }) : expressionRef.current;
    faceNow.current = approachExpressionTargetsInto(
      faceNow.current,
      faceNow.current,
      expressionTargets(expressionNow),
      delta,
    );
    const face = faceNow.current;

    // Breathing and weight: a still frame should still look alive.
    if (body.current) body.current.position.y = breath * 0.0022;
    if (spine.current) spine.current.rotation.x = spineBase.current.x + breath * 0.011;
    if (neck.current) neck.current.rotation.x = neckBase.current.x + breath * 0.004;
    if (clavicleLeft.current) {
      clavicleLeft.current.rotation.z =
        clavicleLeftBase.current.z +
        breath * 0.007 +
        (state === 'speaking' ? Math.sin(time * 1.5) * 0.004 : 0);
    }
    if (clavicleRight.current) {
      clavicleRight.current.rotation.z =
        clavicleRightBase.current.z -
        breath * 0.007 -
        (state === 'speaking' ? Math.sin(time * 1.5) * 0.004 : 0);
    }

    if (head.current) {
      let yaw = Math.sin(time * 0.31) * 0.055 + Math.sin(time * 0.13 + 2) * 0.018;
      let pitch = Math.sin(time * 0.23 + 1) * 0.014;
      let roll = 0;
      if (state === 'listening') {
        yaw = Math.sin(time * 0.45) * 0.025;
        pitch = 0.04 + Math.sin(time * 1.15) * 0.022;
        roll = 0.06 + Math.sin(time * 0.4) * 0.015;
      } else if (state === 'thinking') {
        yaw = -0.06 + Math.sin(time * 0.37) * 0.03;
        pitch = -0.07;
        roll = Math.sin(time * 0.3) * 0.03;
      } else if (state === 'speaking') {
        yaw = Math.sin(time * 0.58) * 0.04;
        pitch = Math.sin(time * 2.6) * 0.018;
        roll = Math.sin(time * 0.7 + 1) * 0.02;
      } else if (state === 'error') {
        pitch = 0.03;
      }
      // A small, expression-aware head tilt keeps the face engaged without swaying.
      roll += face.headTilt * 0.8;
      yaw += face.headTilt * 0.15;
      // Attentive listening carries a barely-there nod, never a bob.
      if (expressionNow === 'attentive') pitch += Math.sin(time * 1.15) * 0.011;
      head.current.rotation.y += (headBase.current.y + yaw - head.current.rotation.y) * ease;
      head.current.rotation.x += (headBase.current.x + pitch - head.current.rotation.x) * ease;
      head.current.rotation.z += (headBase.current.z + roll - head.current.rotation.z) * ease;
    }

    // A natural blink clock: a quick close, a held beat and a slower open,
    // with an occasional double blink. The old constant-width pulse read as a
    // twitch in the review pictures.
    const blinkState = blinkClock.current;
    let blink = 0;
    if (blinkState.t < 0) {
      if (time > blinkState.next) {
        blinkState.t = 0;
        blinkState.double = Math.abs(Math.sin(time * 12.9898)) > 0.82;
      }
    } else {
      blinkState.t += delta;
      const phase = blinkState.t;
      if (phase < 0.055) blink = phase / 0.055;
      else if (phase < 0.115) blink = 1;
      else if (phase < 0.27) blink = 1 - (phase - 0.115) / 0.155;
      else if (blinkState.double) {
        blinkState.double = false;
        blinkState.t = 0;
      } else {
        blinkState.t = -1;
        const blinkPace = blinkIntervalFor(expressionNow);
        blinkState.next =
          time +
          blinkPace.base +
          Math.abs(Math.sin(time * 0.7)) * blinkPace.jitter +
          Math.abs(Math.sin(time * 2.3)) * 0.7;
      }
    }

    /*
     * Premium Noor uses the GLB's real ARKit + Persian viseme blendshapes:
     * lips, jaw, cheeks, brows, eyelids and eye gaze. The fallback GLB keeps
     * its runtime mouthOpen target and is the only path with vertex-built
     * shapes; nothing deforms the premium face's vertices on the CPU.
     */
    const viseme: AvatarViseme = state === 'speaking' ? visemeRef.current : 'rest';
    const shapeEase = Math.min(1, delta * 14);
    const hasVisemeShapes = VISEME_SHAPES.some(
      (name) => (visemeControls.current[name]?.length ?? 0) > 0,
    );
    for (const name of VISEME_SHAPES) {
      easeFace(visemeControls.current[name] ?? [], viseme === name ? 0.68 : 0, shapeEase);
    }
    const fallbackOpen =
      state === 'speaking'
        ? hasVisemeShapes
          ? viseme === 'rest'
            ? 0.08 + 0.16 * Math.abs(Math.sin(time * 6.8))
            : 0
          : viseme === 'rest'
            ? 0.16 + 0.2 * Math.abs(Math.sin(time * 6.8))
            : MOUTH_AMOUNT[viseme] * (0.88 + 0.12 * Math.abs(Math.sin(time * 9)))
        : 0;
    easeFace(fallbackMouthControls.current, fallbackOpen, shapeEase);

    // The turn's expression sets a calm, subtle smile, softer while reading.
    const smileTarget = state === 'speaking' ? face.smile * 0.75 : face.smile;
    easeFace(smileControls.current, smileTarget, Math.min(1, delta * 6));

    // Eye contact with small saccades: mostly on the speaker, up and aside
    // while thinking, drifting gently otherwise.
    const gazeState = gaze.current;
    if (time > gazeState.next) {
      gazeState.next = time + 1.7 + Math.abs(Math.sin(time * 0.83)) * 2.4;
      if (state === 'thinking') {
        gazeState.yaw = -0.16 + Math.sin(time * 0.4) * 0.06;
        gazeState.pitch = 0.16;
      } else if (state === 'listening') {
        gazeState.yaw = Math.sin(time * 0.5) * 0.022;
        gazeState.pitch = 0.015;
      } else if (state === 'speaking') {
        gazeState.yaw = Math.sin(time * 0.37) * 0.07;
        gazeState.pitch = Math.sin(time * 0.29) * 0.03;
      } else {
        gazeState.yaw = Math.sin(time * 0.47) * 0.12;
        gazeState.pitch = Math.sin(time * 0.31) * 0.035;
      }
    }
    // Steadier eye contact for attentive, serious and empathetic expressions.
    const gazeSteady = gazeSteadinessFor(expressionNow);
    const gazeDamp = state === 'thinking' ? 0.85 : 1 - gazeSteady * 0.35;
    const gazeYaw = gazeState.yaw * gazeDamp;
    const gazePitch = gazeState.pitch * gazeDamp;
    const lookRight = Math.max(0, gazeYaw) * 0.45;
    const lookLeft = Math.max(0, -gazeYaw) * 0.45;
    easeFace(gazeInLeft.current, lookRight, shapeEase);
    easeFace(gazeOutLeft.current, lookLeft, shapeEase);
    easeFace(gazeInRight.current, lookLeft, shapeEase);
    easeFace(gazeOutRight.current, lookRight, shapeEase);
    easeFace(gazeUp.current, Math.max(0, gazePitch) * 0.5, shapeEase);
    easeFace(gazeDown.current, Math.max(0, -gazePitch) * 0.5, shapeEase);

    // Brows, cheeks, eyes and lips follow the turn's ExpressionTargets, always soft.
    const expressionEase = Math.min(1, delta * 10);
    const browMicro = Math.sin(time * 0.55) * 0.008;
    easeFace(browInnerUp.current, Math.max(0, face.browInnerUp + browMicro), expressionEase);
    easeFace(browDown.current, face.browDown, expressionEase);
    easeFace(browOuterUp.current, face.browOuterUp, expressionEase);
    easeFace(cheekSquint.current, face.cheekSquint, expressionEase);
    easeFace(eyeWide.current, face.eyeWide, expressionEase);
    easeFace(mouthPress.current, face.mouthPress, expressionEase);

    // A model without the Persian viseme shapes (the ARKit-only Noor) speaks
    // through the standard jaw, funnel, pucker, stretch and lip shapes.
    const arkitSpeech = !hasVisemeShapes && jawOpen.current.length > 0;
    const arkitOpen =
      state === 'speaking'
        ? viseme === 'aa'
          ? 0.42
          : viseme === 'O'
            ? 0.28
            : viseme === 'E'
              ? 0.16
              : viseme === 'U'
                ? 0.16
                : viseme === 'I'
                  ? 0.09
                  : 0.05 + 0.07 * Math.abs(Math.sin(time * 6.8))
        : 0;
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
    easeFace(jawOpen.current, arkitSpeech ? arkitOpen : state === 'speaking' ? jawAmount : 0, shapeEase);
    const funnelTarget = arkitSpeech
      ? state === 'speaking'
        ? viseme === 'O'
          ? 0.46
          : viseme === 'U'
            ? 0.26
            : 0
        : 0
      : state === 'speaking' && (viseme === 'O' || viseme === 'U')
        ? 0.12
        : 0;
    easeFace(mouthFunnel.current, funnelTarget, shapeEase);
    const puckerTarget = arkitSpeech
      ? state === 'speaking'
        ? viseme === 'U'
          ? 0.36
          : viseme === 'O'
            ? 0.08
            : 0
        : 0
      : state === 'speaking' && (viseme === 'U' || viseme === 'O')
        ? 0.08
        : 0;
    easeFace(mouthPucker.current, puckerTarget, shapeEase);
    if (arkitSpeech) {
      const speaking = state === 'speaking';
      easeFace(mouthStretch.current, speaking && (viseme === 'E' || viseme === 'I') ? 0.2 : 0, shapeEase);
      easeFace(mouthLowerDown.current, speaking && viseme === 'aa' ? 0.22 : 0, shapeEase);
      easeFace(mouthUpperUp.current, speaking && (viseme === 'aa' || viseme === 'E') ? 0.08 : 0, shapeEase);
      easeFace(mouthClose.current, 0, shapeEase);
    }
    if (jaw.current) {
      const jawOpenBone =
        state === 'speaking' && (viseme === 'aa' || viseme === 'O' || viseme === 'U')
          ? 0.08
          : 0;
      jaw.current.rotation.x +=
        (jawBase.current + jawOpenBone - jaw.current.rotation.x) * Math.min(1, delta * 12);
    }

    // Shoulders, arms and hands stay relaxed and make small answering
    // movements instead of freezing at the sides.
    const gesture =
      state === 'speaking'
        ? Math.sin(time * 1.7) * 0.038
        : state === 'listening'
          ? 0.01 + Math.sin(time * 0.8) * 0.008
          : Math.sin(time * 0.55) * 0.008;
    if (armLeft.current) armLeft.current.rotation.z = armLeftBase.current.z + gesture;
    if (armRight.current) armRight.current.rotation.z = armRightBase.current.z - gesture;
    if (forearmLeft.current) {
      forearmLeft.current.rotation.x =
        forearmLeftBase.current.x + gesture * 0.7 + Math.sin(time * 0.6) * 0.01;
    }
    if (forearmRight.current) {
      forearmRight.current.rotation.x =
        forearmRightBase.current.x + gesture * 0.7 + Math.sin(time * 0.64 + 0.8) * 0.01;
    }
    if (handLeft.current) {
      handLeft.current.rotation.x = handLeftBase.current.x + Math.sin(time * 1.05) * 0.022;
      handLeft.current.rotation.z = handLeftBase.current.z + Math.sin(time * 0.83 + 1) * 0.018;
    }
    if (handRight.current) {
      handRight.current.rotation.x = handRightBase.current.x + Math.sin(time * 0.97 + 0.5) * 0.022;
      handRight.current.rotation.z = handRightBase.current.z + Math.sin(time * 0.76 + 0.4) * 0.018;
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

/** Framing presets for the stage. `face` and `full` are inspection views. */
type StageView = 'bust' | 'face' | 'full';

function readStageView(): StageView {
  if (typeof window === 'undefined') return 'bust';
  const value = new URLSearchParams(window.location.search).get('noor');
  return value === 'face' || value === 'full' ? value : 'bust';
}

interface CameraGoal {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

function cameraGoal(view: StageView, aspect: number): CameraGoal {
  if (view === 'face') {
    return { position: [0, 1.53, 0.72], target: [0, 1.5, 0], fov: 24 };
  }
  if (view === 'full') {
    return { position: [0.55, 1.08, 3.5], target: [0, 0.9, 0], fov: 30 };
  }
  if (aspect > 1.7) {
    // Wide, short stage (the chat strip): a close head-and-shoulders portrait.
    return { position: [0.06, 1.5, 1.0], target: [0, 1.48, 0], fov: 30 };
  }
  if (aspect > 1.05) {
    return { position: [0.16, 1.46, 1.38], target: [0, 1.38, 0], fov: 30 };
  }
  // Portrait consultation stage: waist up, with the clinic around her.
  return { position: [0.28, 1.38, 1.9], target: [0, 1.25, 0], fov: 31 };
}

function StageCamera({ view }: { view: StageView }) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const goal = useMemo(
    () => cameraGoal(view, size.width / Math.max(1, size.height)),
    [view, size.width, size.height],
  );
  const target = useMemo(() => new THREE.Vector3(...goal.target), [goal]);
  const look = useRef(new THREE.Vector3(...goal.target));
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      camera.position.set(...goal.position);
      look.current.copy(target);
      camera.lookAt(look.current);
    }
    if (Math.abs(camera.fov - goal.fov) > 0.05) {
      camera.fov = goal.fov;
      camera.updateProjectionMatrix();
    }
  }, [camera, goal, target]);

  useFrame((_, delta) => {
    const ease = 1 - Math.exp(-4.5 * delta);
    camera.position.x += (goal.position[0] - camera.position.x) * ease;
    camera.position.y += (goal.position[1] - camera.position.y) * ease;
    camera.position.z += (goal.position[2] - camera.position.z) * ease;
    look.current.lerp(target, ease);
    camera.lookAt(look.current);
  });
  return null;
}

function HologramProjector() {
  const ring = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ring.current) ring.current.rotation.y = clock.elapsedTime * 0.35;
  });
  return (
    <group position={[0, 0.018, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.335, 64]} />
        <meshBasicMaterial color="#63fff5" transparent opacity={0.55} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <group ref={ring}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.45, 64, 1, 0, Math.PI * 1.45]} />
          <meshBasicMaterial color="#2bdfe9" transparent opacity={0.42} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.29, 48]} />
        <meshBasicMaterial color="#0c4a56" transparent opacity={0.22} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Soft floating data motes around the hologram, cheap on software WebGL. */
function HologramMotes() {
  const motes = useMemo(() => {
    const count = 34;
    const positions = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      const angle = index * 2.399963 + 0.4;
      const radius = 0.36 + ((index * 13) % 17) / 60;
      positions[index * 3] = Math.cos(angle) * radius;
      positions[index * 3 + 1] = 0.55 + ((index * 7) % 23) / 16;
      positions[index * 3 + 2] = Math.sin(angle) * radius * 0.6;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);
  const cloud = useRef<THREE.Points>(null);
  useEffect(() => () => motes.dispose(), [motes]);
  useFrame(({ clock }) => {
    if (!cloud.current) return;
    cloud.current.rotation.y = clock.elapsedTime * 0.14;
  });
  return (
    <points ref={cloud} geometry={motes} renderOrder={0}>
      <pointsMaterial
        color="#8ffcf4"
        size={0.018}
        sizeAttenuation
        transparent
        opacity={0.55}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

function Scene({
  stateRef,
  visemeRef,
  expressionRef,
  profile,
  onAssetFailure,
  onAssetReady,
  loadDelay,
  onQualityChange,
  accentHex,
  view,
}: {
  stateRef: { current: ConsultState };
  visemeRef: { current: AvatarViseme };
  expressionRef: { current: AvatarExpression };
  profile: Exclude<QualityProfile, 'accessible'>;
  onAssetFailure: () => void;
  onAssetReady: () => void;
  loadDelay: number;
  onQualityChange: (profile: Exclude<QualityProfile, 'accessible'>) => void;
  accentHex: string;
  view: StageView;
}) {
  return (
    <>
      {/* Cinematic clinic lighting kept cheap for phones: a warm key,
          ambient/hemisphere fill and the studio reflections on every 3D
          profile (stronger on high), so balanced materials keep their sheen.
          Real shadows are replaced by the baked contact shadows in the set. */}
      <StageEnvironment
        enabled
        intensity={profile === 'high' ? 0.58 : profile === 'balanced' ? 0.42 : 0.28}
      />
      <ambientLight intensity={0.34} color="#fff0dd" />
      <hemisphereLight args={['#f7ead8', '#332a22', 0.62]} />
      <directionalLight position={[-2.4, 2.8, 1.8]} intensity={2.7} color="#ffe6c8" />
      <RenderScaleSync profile={profile} />
      <QualityWatcher profile={profile} onChange={onQualityChange} />
      <StageCamera view={view} />
      <ClinicStage accentHex={accentHex} />
      <HologramProjector />
      <HologramMotes />
      <HumanFigure
        stateRef={stateRef}
        visemeRef={visemeRef}
        expressionRef={expressionRef}
        onAssetFailure={onAssetFailure}
        onAssetReady={onAssetReady}
        loadDelay={loadDelay}
        quality={profile}
      />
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
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl bg-[radial-gradient(circle_at_50%_38%,#0d3038_0%,#07151d_58%,#040b10_100%)]"
    >
      <svg viewBox="0 0 200 240" className="h-full max-h-[340px] w-auto" aria-hidden="true">
        <defs>
          <radialGradient id="holo-halo" cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#5ffbf2" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#2bd8e4" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#2bd8e4" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="holo-line" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c8fffb" />
            <stop offset="55%" stopColor="#55f7ee" />
            <stop offset="100%" stopColor="#1aa9c4" />
          </linearGradient>
          <linearGradient id="holo-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7efff5" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#117c94" stopOpacity="0.07" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="95" r="82" fill="url(#holo-halo)" />
        <circle cx="100" cy="93" r="72" fill="none" stroke="#52f7ee" strokeOpacity="0.24" strokeWidth="1" />
        <circle
          cx="100"
          cy="93"
          r="84"
          fill="none"
          stroke="#52f7ee"
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="4 9"
        />
        {/* long dark hair as luminous hologram outline */}
        <path
          d="M55 91c-7-44 16-66 45-66s52 22 45 66c5 39 13 71 7 122-16-11-24-42-27-79-4 17-12 31-25 41-13-10-21-24-25-41-3 37-11 68-27 79-6-51 2-83 7-122z"
          fill="url(#holo-fill)"
          stroke="url(#holo-line)"
          strokeWidth="1.5"
        />
        {/* face oval */}
        <path
          d="M68 88c0-30 13-47 32-47s32 17 32 47c0 34-14 62-32 62s-32-28-32-62z"
          fill="url(#holo-fill)"
          stroke="#a7fffa"
          strokeWidth="1.6"
        />
        {/* hairline */}
        <path
          d="M70 80c4-24 15-35 30-35s26 11 30 35c-9-12-18-17-30-17s-21 5-30 17z"
          fill="#0a2b35"
          stroke="#68fbf1"
          strokeOpacity="0.7"
          strokeWidth="1.1"
        />
        {/* brows and luminous eyes */}
        <path d="M77 92c5-3 11-3 16 0M107 92c5-3 11-3 16 0" stroke="#8efff7" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <path d="M78 101c4-4 11-4 15 0-4 4-11 4-15 0zM107 101c4-4 11-4 15 0-4 4-11 4-15 0z" fill="#d9fffd" stroke="#6efcf3" strokeWidth="1" />
        <circle cx="85.5" cy="101" r="2.1" fill="#0b4a58" />
        <circle cx="114.5" cy="101" r="2.1" fill="#0b4a58" />
        {/* nose and lips */}
        <path d="M100 104c-1 8-3 14-5 18 3 2 7 2 10 0" fill="none" stroke="#7bf9f0" strokeOpacity="0.8" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M90 133c6-3 14-3 20 0-5 6-15 6-20 0z" fill="#7efff5" fillOpacity="0.32" stroke="#a9fffa" strokeWidth="1.2" />
        {/* neck, shoulders and hologram projector lines */}
        <path d="M90 148v15M110 148v15" stroke="#6ff9ef" strokeOpacity="0.55" strokeWidth="1.4" />
        <path
          d="M40 240c3-36 25-57 60-59 35 2 57 23 60 59"
          fill="url(#holo-fill)"
          stroke="url(#holo-line)"
          strokeWidth="1.6"
        />
        {[168, 180, 192, 204, 216, 228].map((y) => (
          <path
            key={y}
            d={`M28 ${y}h144`}
            stroke="#7afff5"
            strokeOpacity={y % 24 === 0 ? 0.16 : 0.08}
            strokeWidth="1"
          />
        ))}
        <ellipse cx="100" cy="230" rx="64" ry="6" fill="#5dfcf2" fillOpacity="0.18" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ConsultantAvatar({
  lang,
  state,
  viseme = 'rest',
  expression = 'neutral',
  variant = 'consult',
  accentHex = '#8ee7e1',
  name,
}: {
  lang: LocaleCode;
  state: ConsultState;
  viseme?: AvatarViseme;
  expression?: AvatarExpression;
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
  const expressionRef = useRef<AvatarExpression>(expression);
  expressionRef.current = expression;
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
  const dpr = useMemo(() => {
    if (!draw3d) return 1;
    const device =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : 1;
    const base = renderPixelRatio(profile, device);
    if (profile === 'low') return Math.max(0.6, base * 0.82);
    return base;
  }, [draw3d, profile]);
  const camera = chat
    ? { position: [0.06, 1.5, 1.0] as [number, number, number], fov: 30 }
    : { position: [0.28, 1.38, 1.9] as [number, number, number], fov: 31 };
  const view = useMemo(() => readStageView(), []);
  const fallbackTestId = chat ? 'doctor-hologram-fallback' : 'consult-avatar-fallback';
  const stateTestId = chat ? 'doctor-hologram-state' : 'consult-state';

  return (
    <section
      data-testid={chat ? 'doctor-hologram' : 'consult-avatar'}
      data-avatar-ready={avatarReady ? 'true' : 'false'}
      data-expression={expression}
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
            ? 'doctor-hologram-stage relative h-[230px] w-full overflow-hidden rounded-2xl sm:h-[320px]'
            : 'consult-stage relative h-[340px] w-full overflow-hidden rounded-2xl sm:h-[430px] lg:h-[520px]'
        }
      >
        {draw3d ? (
          <SceneBoundary fallback={<StillConsultant label={label} testId={fallbackTestId} />}>
            <Canvas
              dpr={dpr}
              camera={camera}
              gl={{ antialias: profile === 'high', powerPreference: 'low-power' }}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.08;
                gl.outputColorSpace = THREE.SRGBColorSpace;
              }}
              style={{ width: '100%', height: '100%' }}
            >
              <Scene
                stateRef={stateRef}
                visemeRef={visemeRef}
                expressionRef={expressionRef}
                profile={profile}
                onAssetFailure={onAssetFailure}
                onAssetReady={onAssetReady}
                loadDelay={loadDelay}
                onQualityChange={onQualityChange}
                accentHex={accentHex}
                view={view}
              />
            </Canvas>
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(90,252,240,0.2)_0%,rgba(42,165,185,0.06)_40%,transparent_64%)]" />
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(150,255,248,0.03)_0px,rgba(150,255,248,0.03)_1px,transparent_1px,transparent_4px)] opacity-55" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,transparent_48%,rgba(8,12,10,0.45)_100%)]" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#0a1512]/50 to-transparent" />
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
