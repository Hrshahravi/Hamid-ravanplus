import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { requestClinicShadowRefresh } from './clinicPerf';
import {
  disposePsychologistClone,
  installPsychologistTargets,
  loadPsychologistAsset,
  PSYCHOLOGIST_MODEL,
  releasePsychologistAsset,
  relaxPsychologistArms,
  retainPsychologistAsset,
  subscribePsychologistUpgrade,
  type PsychologistAsset,
  type PsychologistLevel,
} from '../avatar/psychologist';
import { updateNoorHologramTime } from '../avatar/hologram';

/*
 * The people of the clinic rooms.
 *
 * The therapist is the same Noor as the chat and consultation pages: the
 * Microsoft Rocketbox Business_Female_01 (MIT) premium rig
 * (public/models/ravanplus-noor-lite.glb, upgraded to the HD maps when ready,
 * with the previous CC0 Grab3D woman as fallback), seated in the room's own
 * chair or posed at its desk. The adolescent and the child keep the Ready
 * Player Me avatar and the smaller CC0 character so the other rooms still
 * hold more than one person.
 *
 * Each is a real GLB under public/models, fetched once on first use and cloned
 * per person, so nothing of it is in the application shell.
 *
 * A seated person is posed bone by bone — thighs forward out of the hips, knees
 * closed, forearms on the lap — then set by the hips on the seat height and
 * lifted if any part of the posed body would pass through the floor. Bone names
 * are matched by suffix against every naming convention the three rigs use.
 */

export type Human = 'therapist' | 'adolescent' | 'child';

interface ModelSpec {
  file: string;
  /** The height this person stands, in metres. */
  height: number;
}

const MODELS: Record<Human, ModelSpec> = {
  therapist: { file: PSYCHOLOGIST_MODEL, height: 1.7 },
  adolescent: { file: 'models/avatar.glb', height: 1.72 },
  child: { file: 'models/kira.glb', height: 1.24 },
};

interface Asset {
  scene: THREE.Group;
  /** The model's own height, so it is scaled by its real size. */
  height?: number;
  animations?: THREE.AnimationClip[];
  /** Set for the shared Noor; the other room people have no level. */
  level?: PsychologistLevel;
}

const pending = new Map<string, Promise<Asset | null>>();

function modelUrl(file: string): string {
  if (typeof document === 'undefined') return file;
  return new URL(file, document.baseURI).href;
}

function load(file: string, renderer?: THREE.WebGLRenderer): Promise<Asset | null> {
  if (file === PSYCHOLOGIST_MODEL) {
    // The same shared request as the chat and consultation pages: one Noor,
    // one parsed rig, with each room mounting its own clone.
    return loadPsychologistAsset(renderer, 'balanced').then((loaded) => {
      if (!loaded) return null;
      loaded.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(loaded.scene, true);
      const height = box.getSize(new THREE.Vector3()).y;
      return {
        scene: loaded.scene,
        height: height > 0.4 ? height : 1.7,
        animations: [],
        level: loaded.level,
      };
    });
  }
  const cached = pending.get(file);
  if (cached) return cached;
  const request = new Promise<Asset | null>((resolve) => {
    new GLTFLoader().load(
      modelUrl(file),
      (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const height = box.getSize(new THREE.Vector3()).y;
        resolve({
          scene: gltf.scene,
          height: height > 0.4 ? height : 1.8,
          animations: gltf.animations,
        });
      },
      undefined,
      () => resolve(null),
    );
  });
  pending.set(file, request);
  return request;
}

/*
 * Every name a joint carries in the three rigs. Matched with endsWith, never
 * includes: `leftupleg`.endsWith('leftleg') is false, so the thigh and the shin
 * cannot be confused, which is what made every person stand up out of their chair
 * when a contains match found the thigh while the shin was asked for.
 */
const JOINTS: Record<string, string[]> = {
  hips: ['hips', 'pelvis'],
  head: ['head'],
  spine: ['spine2', 'spine_02'],
  leftThigh: ['leftupleg', 'thigh_l', 'l thigh'],
  rightThigh: ['rightupleg', 'thigh_r', 'r thigh'],
  leftShin: ['leftleg', 'calf_l', 'shin_l', 'l calf'],
  rightShin: ['rightleg', 'calf_r', 'shin_r', 'r calf'],
  leftFoot: ['leftfoot', 'foot_l', 'l foot'],
  rightFoot: ['rightfoot', 'foot_r', 'r foot'],
  leftArm: ['leftarm', 'upperarm_l', 'l upperarm'],
  rightArm: ['rightarm', 'upperarm_r', 'r upperarm'],
  leftForeArm: ['leftforearm', 'lowerarm_l', 'l forearm'],
  rightForeArm: ['rightforearm', 'lowerarm_r', 'r forearm'],
};

function bone(root: THREE.Object3D, joint: string): THREE.Object3D | null {
  const names = (JOINTS[joint] ?? [joint.toLowerCase()]).map((part) =>
    part.toLowerCase().replace(/[\s_-]/g, ''),
  );
  let found: THREE.Object3D | null = null;
  root.traverse((node) => {
    if (found) return;
    const candidate = node as THREE.Bone;
    if (!candidate.isBone) return;
    const name = candidate.name.toLowerCase().replace(/[\s_-]/g, '');
    if (names.some((part) => name.endsWith(part))) found = candidate;
  });
  return found;
}

interface Pose {
  /** Height of the seat this person sits on; 0 stands them on the floor. */
  seat?: number;
  /** The height this person stands, so the clone's scale is known. */
  height: number;
  /** The model's own height, so the clone's scale is known. */
  ownHeight: number;
  /** HumanForge Noor already has relaxed arms from relaxPsychologistArms. */
  hf?: boolean;
}

/**
 * Poses the rig and sets it on its furniture.
 *
 * Every rotation is added to the bone's own rest rotation, so proportions and the
 * rest pose are kept instead of flattened, and a missing bone leaves that limb
 * alone. A seated person ends with the hips at the seat height, and the whole
 * figure is then lifted if any part of it would pass through the floor, so no
 * limb sinks into the furniture or the boards.
 */
function pose(model: THREE.Group, { seat = 0, height, ownHeight, hf = false }: Pose): void {
  const scale = height / ownHeight;
  const turn = (node: THREE.Object3D | null, x: number, y: number, z: number) => {
    if (!node) return;
    node.rotation.x += x;
    node.rotation.y += y;
    node.rotation.z += z;
  };
  const hipsBone = bone(model, 'hips');
  const rocketbox = Boolean(hipsBone && hipsBone.name.toLowerCase().includes('bip01'));
  const boundsOf = (target: THREE.Object3D) =>
    new THREE.Box3().setFromObject(target, rocketbox);

  if (seat > 0) {
    if (rocketbox) {
      // Rocketbox Biped: the thigh's local Z is the sit hinge; the calf takes
      // the opposite turn to hang down in front of the seat.
      for (const side of ['left', 'right'] as const) {
        turn(bone(model, `${side}Thigh`), 0, 0, 1.45);
        turn(bone(model, `${side}Shin`), 0, 0, -1.45);
      }
    } else {
      // Sitting: the thighs swing forward out of the hips, the knees close and the
      // shins come down in front of the seat, so the feet reach the floor.
      for (const side of ['left', 'right'] as const) {
        turn(bone(model, `${side}Thigh`), 1.5, 0, 0);
        turn(bone(model, `${side}Shin`), -1.45, 0, 0);
        turn(bone(model, `${side}Foot`), 0.28, 0, 0);
        if (!hf) {
          // The upper arms rest beside the body, the forearms fold onto the lap.
          turn(bone(model, `${side}Arm`), 0, 0, (side === 'left' ? 1 : -1) * 0.18);
          turn(bone(model, `${side}ForeArm`), 0.55, 0, -0.1);
        }
      }
      // A person who is sitting leans back a little rather than perching upright.
      turn(bone(model, 'spine'), -0.06, 0, 0);
    }
  } else if (!rocketbox && !hf) {
    for (const side of ['left', 'right'] as const) {
      // The arms come down out of the rest pose towards the body.
      turn(bone(model, `${side}Arm`), 0, 0, (side === 'left' ? 1 : -1) * 0.26);
      turn(bone(model, `${side}ForeArm`), 0.16, 0, 0);
    }
  }

  model.updateMatrixWorld(true);

  // A seated person is placed by the hips; a standing one by their feet.
  if (seat > 0 && hipsBone) {
    model.position.y += seat - hipsBone.getWorldPosition(new THREE.Vector3()).y;
  } else {
    model.position.y -= boundsOf(model).min.y / scale;
  }

  /*
   * Nothing may pass through the floor. With the hips on the seat a leg of a
   * differently proportioned rig can reach below it, so the whole figure is lifted
   * by exactly that much: the feet rest on the floor instead of sinking in.
   */
  model.updateMatrixWorld(true);
  const lowest = boundsOf(model).min.y;
  if (lowest < -0.002) model.position.y -= lowest;
}

export function Avatar({
  human,
  at,
  facing = 0,
  seat = 0,
  turnTowards = 0,
  animate = true,
}: {
  human: Human;
  at: [number, number];
  facing?: number;
  /** Height of the seat they sit on; 0 stands them on the floor. */
  seat?: number;
  /** A last turn of the head, so they look towards the room. */
  turnTowards?: number;
  animate?: boolean;
}) {
  const spec = MODELS[human];
  const gl = useThree((state) => state.gl);
  const [asset, setAsset] = useState<Asset | null>(null);
  const head = useRef<THREE.Object3D | null>(null);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const phase = useMemo(() => (at[0] * 0.7 + at[1] * 1.3) % 6, [at]);
  const spineBone = useRef<THREE.Bone | null>(null);
  const spineBase = useRef(new THREE.Euler());
  const faceBlink = useRef<Array<{ mesh: THREE.Mesh; index: number }>>([]);
  const faceSmile = useRef<Array<{ mesh: THREE.Mesh; index: number }>>([]);
  const blinkTimer = useRef({ next: 2.4 + ((at[0] * 3 + at[1]) % 3), t: -1 });

  useEffect(() => {
    let alive = true;
    load(spec.file, gl).then((loaded) => {
      if (alive) setAsset(loaded);
    });
    return () => {
      alive = false;
    };
  }, [spec.file, gl]);

  useEffect(
    () =>
      subscribePsychologistUpgrade((upgraded) => {
        if (human !== 'therapist') return;
        setAsset((current) =>
          current && current.level === 'lite'
            ? {
                ...current,
                scene: upgraded.scene,
                level: upgraded.level,
              }
            : current,
        );
      }),
    [human],
  );

  const figure = useMemo(() => {
    if (!asset) return null;
    const clone = cloneRig(asset.scene) as THREE.Group;
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const hologram = materials.every((material) => material?.name?.startsWith('noor-hologram'));
        mesh.castShadow = !hologram;
        mesh.receiveShadow = !hologram;
      }
    });
    if (human === 'therapist') {
      installPsychologistTargets(clone);
      relaxPsychologistArms(clone);
    }
    const ownHeight = asset.height ?? spec.height;
    pose(clone, {
      seat,
      height: spec.height,
      ownHeight,
      hf: human === 'therapist' && asset.level === 'hf',
    });
    if (human === 'therapist') {
      spineBone.current = bone(clone, 'spine') as THREE.Bone | null;
      if (spineBone.current) spineBase.current.copy(spineBone.current.rotation);
      faceBlink.current = [];
      faceSmile.current = [];
      clone.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
        for (const [rawName, index] of Object.entries(mesh.morphTargetDictionary)) {
          const name = rawName.toLowerCase();
          if (/eyeblink|^blink$/i.test(name)) faceBlink.current.push({ mesh, index });
          else if (/smile/i.test(name)) faceSmile.current.push({ mesh, index });
        }
      });
    }
    // The pose placed the clone in the model's own units, so its offset is scaled
    // with it: scaling a clone without scaling its offset lifts a seated person
    // off the seat and drops a standing one through the floor.
    clone.scale.multiplyScalar(spec.height / ownHeight);
    clone.position.multiplyScalar(spec.height / ownHeight);
    head.current = bone(clone, 'head');

    // A model that brings its own animation keeps it, for standing only: its
    // clips are standing cycles, so a seated person uses the pose above.
    mixer.current = null;
    const animations = asset.animations ?? [];
    if (animations.length > 0 && animate && seat === 0) {
      const player = new THREE.AnimationMixer(clone);
      player.clipAction(animations[0]).play();
      mixer.current = player;
    }
    return clone;
  }, [asset, seat, animate, spec.height, spec.file]);

  useEffect(() => {
    if (!asset || human !== 'therapist') return;
    const shared = asset as PsychologistAsset;
    retainPsychologistAsset(shared);
    return () => releasePsychologistAsset(shared);
  }, [asset, human]);

  useEffect(
    () => () => {
      if (figure && human === 'therapist') disposePsychologistClone(figure);
      head.current = null;
      spineBone.current = null;
      faceBlink.current = [];
      faceSmile.current = [];
      mixer.current?.stopAllAction();
      mixer.current = null;
    },
    [figure, human],
  );

  // A figure arriving (or leaving) changes what casts shadows: refresh once.
  useEffect(() => {
    if (!figure) return;
    requestClinicShadowRefresh();
    return () => requestClinicShadowRefresh();
  }, [figure]);

  useFrame((state, delta) => {
    if (!figure) return;
    if (human === 'therapist') updateNoorHologramTime(state.clock.elapsedTime);
    if (mixer.current) {
      mixer.current.update(delta);
      return;
    }
    if (!animate) return;
    // The smallest motion that stops a person reading as a statue: the breath and
    // a slow turn of the head, never a sway of the whole body.
    const time = state.clock.elapsedTime + phase;
    if (head.current) {
      head.current.rotation.y = Math.sin(time * 0.21) * 0.09 + turnTowards;
      head.current.rotation.x = Math.sin(time * 0.17 + 1.2) * 0.03;
    }
    if (spineBone.current) {
      spineBone.current.rotation.x = spineBase.current.x + Math.sin(time * 1.05) * 0.008;
    }
    if (human === 'therapist') {
      const clock = blinkTimer.current;
      let blink = 0;
      if (clock.t < 0) {
        if (time > clock.next) {
          clock.t = 0;
          clock.next = time + 2.7 + Math.abs(Math.sin(time * 1.37)) * 2.3;
        }
      } else {
        clock.t += delta;
        const frame = clock.t;
        if (frame < 0.06) blink = frame / 0.06;
        else if (frame < 0.13) blink = 1;
        else if (frame < 0.3) blink = 1 - (frame - 0.13) / 0.17;
        else clock.t = -1;
      }
      for (const control of faceBlink.current) {
        const influences = control.mesh.morphTargetInfluences;
        if (influences) influences[control.index] = blink;
      }
      const smile = 0.07 + Math.sin(time * 0.55) * 0.025;
      for (const control of faceSmile.current) {
        const influences = control.mesh.morphTargetInfluences;
        if (influences) influences[control.index] = smile;
      }
    }
  });

  if (!figure) return null;

  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <primitive object={figure} />
    </group>
  );
}
