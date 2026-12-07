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
 * per person). It brings its own skeleton, skin, hair and clothes.
 *
 * A seated person is posed here bone by bone — hips down onto the seat, thighs
 * forward, knees closed, arms relaxed — because the model carries no animation
 * clips. Nothing is guessed about the rig beyond the standard human bone names,
 * and every lookup is optional, so an unexpected rig leaves the rest sound.
 */

const MODEL = 'models/avatar.glb';

interface Asset {
  scene: THREE.Group;
  /** The model's own height, so a person is placed by their real size. */
  height: number;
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
        resolve({ scene: gltf.scene, height: height > 0.4 ? height : 1.8 });
      },
      undefined,
      () => resolve(null),
    );
  });
  return pending;
}

/** The first bone whose name contains all the given parts, if the rig has one. */
function bone(root: THREE.Object3D, ...parts: string[]): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((node) => {
    if (found || !node.isBone) return;
    const name = node.name.toLowerCase();
    if (parts.every((part) => name.includes(part))) found = node;
  });
  return found;
}

interface Pose {
  /** Height of the seat above the floor, for a seated person; 0 stands them up. */
  seat?: number;
  /** True when the person stands, so the arms are brought down from the pose. */
  standing?: boolean;
}

/**
 * Poses the rig. Every rotation is added to the bone's own rest rotation, so the
 * avatar's proportions and its rest pose are kept instead of flattened, and a
 * missing bone simply leaves that limb alone.
 */
function pose(model: THREE.Object3D, { seat = 0, standing = false }: Pose, scale: number): void {
  const turn = (node: THREE.Object3D | null, x: number, y: number, z: number) => {
    if (!node) return;
    node.rotation.x += x;
    node.rotation.y += y;
    node.rotation.z += z;
  };

  if (seat > 0) {
    // Sitting: the thighs go forward from the hips and the knees come down, so
    // the feet land on the floor instead of sinking through it.
    const hips = bone(model, 'hips');
    const hipHeight = hips ? hips.position.y + (hips.parent?.position.y ?? 0) : 1;
    const target = Math.max(0, hipHeight - seat / scale);
    model.position.y -= target;
    for (const side of ['left', 'right']) {
      turn(bone(model, side, 'upleg'), 1.42, 0, 0);
      turn(bone(model, side, 'leg'), -1.36, 0, 0);
      turn(bone(model, side, 'foot'), 0.28, 0, 0);
      // The upper arms rest beside the body and the forearms fold onto the lap.
      turn(bone(model, side, 'shoulder'), 0, 0, (side === 'left' ? 1 : -1) * 0.16);
      turn(bone(model, side, 'forearm'), 0.55, 0, 0);
    }
    return;
  }

  const arms = standing ? 0.28 : 0.2;
  for (const side of ['left', 'right']) {
    // The arms come down out of the model's own rest pose towards the body.
    turn(bone(model, side, 'shoulder'), 0, 0, (side === 'left' ? 1 : -1) * arms);
    turn(bone(model, side, 'forearm'), standing ? 0.12 : 0.2, 0, 0);
  }
}

export function Avatar({
  at,
  facing = 0,
  height = 1.7,
  seat = 0,
  turnTowards = 0,
  animate = true,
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
}) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const head = useRef<THREE.Object3D | null>(null);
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
    pose(clone, { seat }, scale);
    head.current = bone(clone, 'head');
    return clone;
  }, [asset, height, seat]);

  useEffect(() => () => {
    head.current = null;
  }, []);

  useFrame((state) => {
    if (!figure || !animate) return;
    // The smallest motion that stops a person reading as a statue: the breath and
    // a slow turn of the head, never a sway of the whole body.
    const time = state.clock.elapsedTime + phase;
    const neck = head.current?.parent ?? null;
    if (head.current) {
      head.current.rotation.y = Math.sin(time * 0.21) * 0.09 + turnTowards;
      head.current.rotation.x = Math.sin(time * 0.17 + 1.2) * 0.03;
    }
    if (neck) {
      neck.rotation.x = Math.sin(time * 0.9) * 0.006;
    }
  });

  if (!figure) return null;

  return <primitive object={figure} position={[at[0], 0, at[1]]} rotation={[0, facing, 0]} />;
}
