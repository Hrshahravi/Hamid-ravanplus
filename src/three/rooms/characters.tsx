import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';

/*
 * The people of the child and adolescent room.
 *
 * These are not figures built from primitives: the room uses a real rigged human
 * avatar, the Ready Player Me model that ships with three.js for exactly this
 * (public/models/avatar.glb, fetched once, kept out of the app shell, and cloned
 * per person). It brings its own skeleton, skin, hair, clothes and detailed
 * face, and the clone keeps all of it.
 *
 * A seated person is posed here bone by bone — thighs forward from the hips,
 * knees closed, forearms on the lap — because this model carries no animation
 * clips. If a future model does carry one, that clip is played instead and the
 * hand pose is skipped. Bone lookups are suffix matches on the standard human
 * names and every one is optional, so an unexpected rig leaves the rest sound.
 */

const MODEL = 'models/avatar.glb';

interface Asset {
  scene: THREE.Group;
  /** The model's own height, so a person is placed by their real size. */
  height: number;
  /** Whatever animation the model arrived with, played as it is. */
  animations: THREE.AnimationClip[];
}

let pending: Promise<Asset | null> | null = null;

function modelUrl(): string {
  if (typeof document === 'undefined') return MODEL;
  return new URL(MODEL, document.baseURI).href;
}

function load(): Promise<Asset | null> {
  if (pending) return pending;
  pending = new Promise<Asset | null>((resolve) => {
    new GLTFLoader().load(
      modelUrl(),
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
  return pending;
}

/**
 * The first bone whose name ends with one of these names, if the rig has one.
 *
 * Suffix matching, not "contains": `LeftLeg`.endsWith('leftleg') is true while
 * `LeftUpLeg`.endsWith('leftleg') is false. A contains match found the thigh
 * when the shin was asked for, so the two rotations cancelled and every person
 * stood up out of their chair. A rig may prefix its bones (`mixamorig:LeftLeg`),
 * which a suffix still matches.
 */
function bone(root: THREE.Object3D, ...names: string[]): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((node) => {
    if (found) return;
    const candidate = node as THREE.Bone;
    if (!candidate.isBone) return;
    const name = candidate.name.toLowerCase();
    if (names.some((part) => name.endsWith(part))) found = candidate;
  });
  return found;
}

/** How a figure is set down: on a seat of this height, or standing. */
interface Pose {
  seat?: number;
  standing?: boolean;
}

/**
 * Poses the rig. Every rotation is added to the bone's own rest rotation, so the
 * avatar's proportions and its rest pose are kept instead of flattened, and a
 * missing bone simply leaves that limb alone.
 */
function pose(model: THREE.Group, { seat = 0, standing = false, scale }: Pose & { scale: number }): void {
  const turn = (node: THREE.Object3D | null, x: number, y: number, z: number) => {
    if (!node) return;
    node.rotation.x += x;
    node.rotation.y += y;
    node.rotation.z += z;
  };

  if (seat > 0) {
    // Sitting: the thighs swing forward out of the hips and the knees close, so
    // the shins come down to the floor in front of the seat.
    for (const side of ['left', 'right']) {
      turn(bone(model, `${side}upleg`), 1.45, 0, 0);
      turn(bone(model, `${side}leg`), -1.42, 0, 0);
      turn(bone(model, `${side}foot`), 0.3, 0, 0);
      // The upper arms rest beside the body and the forearms fold onto the lap.
      turn(bone(model, `${side}shoulder`, `${side}arm`), 0, 0, (side === 'left' ? 1 : -1) * 0.16);
      turn(bone(model, `${side}forearm`), 0.5, 0, 0);
    }
  } else {
    const arms = standing ? 0.3 : 0.2;
    for (const side of ['left', 'right']) {
      // The arms come down out of the model's own rest pose towards the body.
      turn(bone(model, `${side}shoulder`, `${side}arm`), 0, 0, (side === 'left' ? 1 : -1) * arms);
      turn(bone(model, `${side}forearm`), 0.14, 0, 0);
    }
  }

  /*
   * A seated person is set by the hips, not by the lowest vertex: their feet may
   * be flat, tucked or slightly raised, and what must be true is that the hips
   * land on the seat. A standing person is set by the floor, so their feet rest
   * on it. Both are measured from the posed geometry rather than assumed.
   */
  model.updateMatrixWorld(true);
  const hips = seat > 0 ? bone(model, 'hips') : null;
  if (hips) {
    const where = hips.getWorldPosition(new THREE.Vector3());
    model.position.y += seat - where.y;
  } else {
    const bounds = new THREE.Box3().setFromObject(model);
    model.position.y = -bounds.min.y / scale;
  }
}

export interface Variant {
  /** Tint of the clothes, so three people are not three copies of one person. */
  outfit?: string;
  /** Skin tone, as a multiply over the model's own skin map. */
  skin?: string;
  hair?: string;
}

/**
 * Recolours one clone. The model arrives with a single wardrobe and one skin, so
 * without this every person in the room is the same person; the tint multiplies
 * the model's own texture, which keeps the shading and the detail underneath.
 */
function tint(clone: THREE.Object3D, variant: Variant): void {
  const { outfit, skin, hair } = variant;
  if (!outfit && !skin && !hair) return;
  clone.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const one = (material: THREE.Material): THREE.Material => {
      const copy = material.clone() as THREE.MeshStandardMaterial;
      const name = `${copy.name} ${mesh.name}`.toLowerCase();
      const isHair = name.includes('hair');
      const isSkin = name.includes('skin') || name.includes('head') || name.includes('body');
      const colour = isHair ? hair : isSkin ? skin : outfit;
      if (colour && copy.color) copy.color.multiply(new THREE.Color(colour));
      return copy;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(one)
      : one(mesh.material);
  });
}

export function Avatar({
  at,
  facing = 0,
  height = 1.7,
  seat = 0,
  turnTowards = 0,
  animate = true,
  variant = {},
}: {
  at: [number, number];
  facing?: number;
  /** How tall this person is, in metres. */
  height?: number;
  /** Height of the seat they sit on; 0 stands them on the floor. */
  seat?: number;
  /** A last turn of the head, so they look towards the room. */
  turnTowards?: number;
  animate?: boolean;
  variant?: Variant;
}) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const head = useRef<THREE.Object3D | null>(null);
  const mixer = useRef<THREE.AnimationMixer | null>(null);
  const phase = useMemo(() => (at[0] * 0.7 + at[1] * 1.3) % 6, [at]);

  useEffect(() => {
    let alive = true;
    load().then((loaded) => {
      if (alive) setAsset(loaded);
    });
    return () => {
      alive = false;
    };
  }, []);

  const figure = useMemo(() => {
    if (!asset) return null;
    const clone = cloneRig(asset.scene) as THREE.Group;
    const scale = height / asset.height;
    clone.scale.setScalar(scale);
    clone.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    pose(clone, { seat, scale });
    tint(clone, variant);
    head.current = bone(clone, 'head');

    // A model that brings its own animation keeps it: the pose above is only
    // for a rig that arrives without one.
    mixer.current = null;
    if (asset.animations.length > 0 && animate) {
      const player = new THREE.AnimationMixer(clone);
      player.clipAction(asset.animations[0]).play();
      mixer.current = player;
    }
    return clone;
    // The variant is a literal at every call site, so its fields are the deps.
  }, [asset, height, seat, animate, variant.outfit, variant.skin, variant.hair]);

  useEffect(
    () => () => {
      head.current = null;
      mixer.current?.stopAllAction();
      mixer.current = null;
    },
    [],
  );

  useFrame((state, delta) => {
    if (!figure) return;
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
  });

  if (!figure) return null;

  /*
   * The pose sets the figure's own height on the clone, so the placement goes on
   * a group around it. Putting the position on the primitive would overwrite
   * that height, and every person would be pinned to the floor standing up.
   */
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <primitive object={figure} />
    </group>
  );
}
