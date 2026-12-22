import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/*
 * The one RavanPlus psychologist: Noor, the same woman in the chat, the
 * consultation page and every one of the eight clinic rooms.
 *
 * The GLB is the CC0 "Casual Woman" from Grab3D (woman-rigged.glb), saved as
 * public/models/ravanplus-clinician.glb. It is a 242,433-triangle rig with
 * 54 bones (24 body and 30 finger bones), 2048 textures, a orange blazer and
 * two clips, walk and run. The file itself has no facial blendshapes, so the
 * mouth, smile and blink are built here from the head's own vertices on load:
 * the lip vertices are given three relative morph targets that the same
 * viseme hook the old GLB used can drive. Nothing is painted over the face.
 */

export const PSYCHOLOGIST_MODEL = 'models/ravanplus-clinician.glb';

/** The three facial targets built from this GLB's head geometry. */
export const PSYCHOLOGIST_TARGETS = ['mouthOpen', 'smile', 'blink'] as const;

export interface PsychologistAsset {
  scene: THREE.Group;
}

let request: Promise<PsychologistAsset | null> | null = null;

export function loadPsychologistAsset(): Promise<PsychologistAsset | null> {
  if (request) return request;
  request = new Promise((resolve) => {
    const url = new URL(PSYCHOLOGIST_MODEL, document.baseURI).href;
    new GLTFLoader().load(
      url,
      (gltf) => {
        try {
          preparePsychologistMorphs(gltf.scene);
        } catch {
          // The rig still renders; only the runtime mouth shapes are lost.
        }
        resolve({ scene: gltf.scene });
      },
      undefined,
      () => resolve(null),
    );
  });
  return request;
}

/**
 * Adds the facial morph targets to the source scene before any clone is made.
 * Every clone then shares the same geometry and only its own influence array.
 */
export function preparePsychologistMorphs(scene: THREE.Group): void {
  scene.updateMatrixWorld(true);
  let mesh: THREE.SkinnedMesh | null = null;
  let head: THREE.Bone | null = null;
  scene.traverse((node) => {
    if (!mesh && (node as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh = node as THREE.SkinnedMesh;
    }
    if (!head && (node as THREE.Bone).isBone && node.name.toLowerCase() === 'head') {
      head = node as THREE.Bone;
    }
  });
  if (!mesh || !head) return;
  const skinned = mesh as THREE.SkinnedMesh;
  if (skinned.geometry.morphAttributes.position?.length) return;
  const headBone = head as THREE.Bone;

  const position = skinned.geometry.getAttribute('position');
  const skinIndex = skinned.geometry.getAttribute('skinIndex');
  const skinWeight = skinned.geometry.getAttribute('skinWeight');
  if (!position || !skinIndex || !skinWeight || !skinned.skeleton) return;
  const headIndex = skinned.skeleton.bones.indexOf(headBone);
  if (headIndex < 0) return;

  const world = new THREE.Vector3();
  const bounds = new THREE.Box3();
  bounds.makeEmpty();
  const headVertices: number[] = [];

  for (let index = 0; index < position.count; index += 1) {
    let best = -1;
    let bestWeight = 0;
    for (let slot = 0; slot < 4; slot += 1) {
      const weight = skinWeight.getComponent(index, slot);
      if (weight > bestWeight) {
        bestWeight = weight;
        best = skinIndex.getComponent(index, slot);
      }
    }
    if (best !== headIndex) continue;
    headVertices.push(index);
    skinned.getVertexPosition(index, world);
    world.applyMatrix4(skinned.matrixWorld);
    bounds.expandByPoint(world);
  }
  if (headVertices.length === 0) return;

  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const height = size.y;
  const width = size.x;
  const front = bounds.max.z;
  if (height < 0.05 || width < 0.05) return;

  const mouthIndices: number[] = [];
  const eyeIndices: number[] = [];
  const mouthMinY = bounds.min.y + height * 0.17;
  const mouthMaxY = bounds.min.y + height * 0.37;
  const mouthHalfWidth = width * 0.17;
  const mouthFront = front - height * 0.16;
  const eyeMinY = bounds.min.y + height * 0.52;
  const eyeMaxY = bounds.min.y + height * 0.65;
  const eyeFront = front - height * 0.18;
  const eyeInner = width * 0.06;
  const eyeOuter = width * 0.34;

  for (const index of headVertices) {
    skinned.getVertexPosition(index, world);
    world.applyMatrix4(skinned.matrixWorld);
    const dx = world.x - center.x;
    if (
      world.y >= mouthMinY &&
      world.y <= mouthMaxY &&
      world.z >= mouthFront &&
      Math.abs(dx) <= mouthHalfWidth
    ) {
      mouthIndices.push(index);
    }
    if (
      world.y >= eyeMinY &&
      world.y <= eyeMaxY &&
      world.z >= eyeFront &&
      Math.abs(dx) >= eyeInner &&
      Math.abs(dx) <= eyeOuter
    ) {
      eyeIndices.push(index);
    }
  }

  const mouthY = new THREE.Vector3();
  let mouthCenterY = 0;
  for (const index of mouthIndices) {
    skinned.getVertexPosition(index, mouthY);
    mouthY.applyMatrix4(skinned.matrixWorld);
    mouthCenterY += mouthY.y;
  }
  mouthCenterY = mouthIndices.length > 0 ? mouthCenterY / mouthIndices.length : 0;

  /*
   * The morph target is applied to the geometry's raw local position, before
   * the head bone's skinning scales it up into the scene. Convert a world
   * displacement back through the head bone's own skinning matrix, or the
   * mouth vertices would fly hundreds of units up the face.
   */
  const headInverse = skinned.skeleton.boneInverses[headIndex];
  const skinMatrix = new THREE.Matrix4().multiplyMatrices(
    headBone.matrixWorld,
    headInverse,
  );
  const rawToWorld = new THREE.Matrix4()
    .copy(skinned.matrixWorld)
    .multiply(skinned.bindMatrixInverse)
    .multiply(skinMatrix)
    .multiply(skinned.bindMatrix);
  const worldToRaw = new THREE.Matrix3().setFromMatrix4(rawToWorld.invert());

  const build = (
    select: (world: THREE.Vector3, index: number) => THREE.Vector3 | null,
    iterate: number[],
  ): Float32Array => {
    const displacements = new Float32Array(position.count * 3);
    for (const index of iterate) {
      skinned.getVertexPosition(index, world);
      world.applyMatrix4(skinned.matrixWorld);
      const move = select(world, index);
      if (!move) continue;
      const raw = move.applyMatrix3(worldToRaw);
      displacements[index * 3] = raw.x;
      displacements[index * 3 + 1] = raw.y;
      displacements[index * 3 + 2] = raw.z;
    }
    return displacements;
  };

  const mouthOpen = build((point) => {
    const lower = point.y <= mouthCenterY;
    const vertical = lower ? -0.012 : 0.006;
    return new THREE.Vector3(
      (point.x - center.x) * 0.12,
      vertical,
      -0.004,
    );
  }, mouthIndices);

  const smile = build((point) => {
    const side = point.x >= center.x ? 1 : -1;
    return new THREE.Vector3(side * 0.005, 0.005, 0.001);
  }, mouthIndices);

  const blink = build((point) => {
    const eyeCenter = bounds.min.y + height * 0.585;
    if (point.y < eyeCenter) return null;
    return new THREE.Vector3(0, -0.009, -0.001);
  }, eyeIndices);

  skinned.geometry.morphTargetsRelative = true;
  skinned.geometry.morphAttributes.position = [
    new THREE.BufferAttribute(mouthOpen, 3),
    new THREE.BufferAttribute(smile, 3),
    new THREE.BufferAttribute(blink, 3),
  ];
  installPsychologistTargets(skinned);
  const materials = Array.isArray(skinned.material) ? skinned.material : [skinned.material];
  for (const material of materials) material.needsUpdate = true;
}

/** Gives a clone its own influence array for the three facial targets. */
export function installPsychologistTargets(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const count = mesh.geometry.morphAttributes.position?.length ?? 0;
    if (count !== PSYCHOLOGIST_TARGETS.length) return;
    mesh.morphTargetDictionary = {
      mouthOpen: 0,
      smile: 1,
      blink: 2,
    };
    // A fresh array per mesh: SkeletonUtils.clone may copy the source's array
    // by reference, which would make two avatars share one mouth.
    mesh.morphTargetInfluences = new Array<number>(count).fill(0);
  });
}

/**
 * Brings the A-pose arms of the Grab3D rig down beside the body. It is a pose
 * offset added to the rest rotation, so the rig's own proportions are kept.
 */
export function relaxPsychologistArms(root: THREE.Object3D, amount = 0.42): void {
  root.traverse((node) => {
    const bone = node as THREE.Bone;
    if (!bone.isBone) return;
    const name = bone.name.toLowerCase();
    if (name === 'leftarm') bone.rotation.z += amount;
    else if (name === 'rightarm') bone.rotation.z -= amount;
    else if (name === 'leftforearm' || name === 'rightforearm') bone.rotation.x += amount * 0.25;
  });
}

/** Finds a bone by its case-insensitive name, for the avatar's own motion. */
export function psychologistBone(root: THREE.Object3D, name: string): THREE.Bone | null {
  const wanted = name.toLowerCase();
  let found: THREE.Bone | null = null;
  root.traverse((node) => {
    if (found) return;
    const bone = node as THREE.Bone;
    if (bone.isBone && bone.name.toLowerCase() === wanted) found = bone;
  });
  return found;
}
