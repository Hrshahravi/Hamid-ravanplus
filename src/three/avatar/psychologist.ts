import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { QualityProfile } from '../quality';

/*
 * One RavanPlus psychologist: Noor.
 *
 * Primary character: Microsoft Rocketbox Business_Female_01 (MIT licence),
 * built by scripts/buildPremiumAvatar.py from
 * Assets/Avatars/Professions/Business_Female_01/Export/
 * Business_Female_01_facial.fbx and its 2048 textures:
 *
 * - 80-bone full skeleton, including fingers and the facial bones;
 * - 52 ARKit facial blendshapes (AK_01..AK_52) and five Persian visemes
 *   (AA_VI_10_aa, AA_VI_11_E, AA_VI_12_I, AA_VI_13_O, AA_VI_14_U);
 * - PBR skin/head materials with normal maps and a cut-out opacity material
 *   for the hair and eyelashes;
 * - Meshopt geometry compression and KTX2/Basis texture compression.
 *
 * The lite LOD loads first (1024 texture maps, under the 15 MB budget) and the
 * HD maps follow progressively on balanced/high devices. The previous CC0
 * Grab3D woman (ravanplus-clinician.glb) stays as the fallback; only its
 * fallback path uses the runtime head-vertex mouth/smile/blink targets. No
 * procedural vertex deformation is used on the premium facial rig.
 */

export const PSYCHOLOGIST_FALLBACK_MODEL = 'models/ravanplus-clinician.glb';
export const PSYCHOLOGIST_LITE_MODEL = 'models/ravanplus-noor-lite.glb';
export const PSYCHOLOGIST_HD_MODEL = 'models/ravanplus-noor-hd.glb';
export const PSYCHOLOGIST_MODEL = PSYCHOLOGIST_LITE_MODEL;

export type PsychologistLevel = 'lite' | 'hd' | 'fallback';

/** The three facial targets built only for the fallback GLB. */
export const PSYCHOLOGIST_TARGETS = ['mouthOpen', 'smile', 'blink'] as const;

export interface PsychologistAsset {
  scene: THREE.Group;
  level: PsychologistLevel;
}

let liteRequest: Promise<PsychologistAsset | null> | null = null;
let hdRequest: Promise<PsychologistAsset | null> | null = null;
let fallbackRequest: Promise<PsychologistAsset | null> | null = null;
let liteAsset: PsychologistAsset | null = null;
let hdAsset: PsychologistAsset | null = null;
const upgradeListeners = new Set<(asset: PsychologistAsset) => void>();
const assetUsers = new WeakMap<PsychologistAsset, number>();

function createLoader(renderer?: THREE.WebGLRenderer): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (renderer) {
    const ktx2 = new KTX2Loader()
      .setTranscoderPath(new URL('basis/', document.baseURI).href)
      .detectSupport(renderer);
    loader.setKTX2Loader(ktx2);
  }
  return loader;
}

function tunePremiumMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      const physical = material as THREE.MeshPhysicalMaterial;
      if (physical.name === 'f014_body') {
        // Tailored wool and trousers: matte, with only a soft cloth sheen.
        physical.roughness = 0.84;
        physical.metalness = 0;
        physical.specularIntensity = 0.38;
        physical.envMapIntensity = 0.85;
        physical.normalScale = new THREE.Vector2(1.15, 1.15);
      } else if (physical.name === 'f014_head') {
        // Skin and eyes: a little oilier so the key light and the studio
        // environment give the eyes, lips and cheekbones real highlights.
        physical.roughness = 0.56;
        physical.metalness = 0;
        physical.specularIntensity = 0.7;
        physical.clearcoat = 0.02;
        physical.clearcoatRoughness = 0.5;
        physical.envMapIntensity = 1.05;
        physical.normalScale = new THREE.Vector2(1.45, 1.45);
      } else if (physical.name === 'f014_opacity') {
        // Hair and lashes: alpha-cut cards with correct depth instead of
        // sorted transparency that flickers and blurs on mobile.
        physical.transparent = false;
        physical.alphaTest = 0.34;
        physical.depthWrite = true;
        physical.side = THREE.DoubleSide;
        physical.roughness = 0.9;
        physical.metalness = 0;
        physical.specularIntensity = 0.25;
        physical.envMapIntensity = 0.35;
      } else {
        continue;
      }
      physical.needsUpdate = true;
    }
  });
}

function loadFile(
  file: string,
  renderer: THREE.WebGLRenderer | undefined,
  level: PsychologistLevel,
): Promise<PsychologistAsset | null> {
  return new Promise((resolve) => {
    const url = new URL(file, document.baseURI).href;
    createLoader(renderer).load(
      url,
      (gltf) => {
        if (level === 'fallback') {
          try {
            preparePsychologistMorphs(gltf.scene);
          } catch {
            // The fallback rig still renders without its runtime mouth targets.
          }
        } else {
          tunePremiumMaterials(gltf.scene);
        }
        resolve({ scene: gltf.scene, level });
      },
      undefined,
      () => resolve(null),
    );
  });
}

/**
 * Loads the lite Noor first and starts the HD maps in the background on
 * balanced/high devices. The previous production avatar is loaded only when
 * the premium GLB cannot be read at all.
 */
export function loadPsychologistAsset(
  renderer?: THREE.WebGLRenderer,
  quality: QualityProfile = 'balanced',
): Promise<PsychologistAsset | null> {
  if (hdAsset) return Promise.resolve(hdAsset);
  if (!liteRequest) {
    liteRequest = loadFile(PSYCHOLOGIST_LITE_MODEL, renderer, 'lite').then((asset) => {
      if (asset) {
        liteAsset = asset;
        if (quality !== 'low') void loadPsychologistHigh(renderer);
        return asset;
      }
      if (!fallbackRequest) {
        fallbackRequest = loadFile(PSYCHOLOGIST_FALLBACK_MODEL, renderer, 'fallback');
      }
      return fallbackRequest;
    });
  } else if (quality !== 'low') {
    void liteRequest.then((asset) => {
      if (asset && asset.level === 'lite') void loadPsychologistHigh(renderer);
    });
  }
  return liteRequest;
}

/** Loads the 2048 KTX2 HD maps after the lite rig has appeared. */
export function loadPsychologistHigh(
  renderer?: THREE.WebGLRenderer,
): Promise<PsychologistAsset | null> {
  if (hdAsset) return Promise.resolve(hdAsset);
  if (hdRequest) return hdRequest;
  hdRequest = loadFile(PSYCHOLOGIST_HD_MODEL, renderer, 'hd').then((asset) => {
    if (!asset) return null;
    hdAsset = asset;
    for (const listener of Array.from(upgradeListeners)) listener(asset);
    return asset;
  });
  return hdRequest;
}

/** Notifies a mounted avatar when the progressive HD rig is ready. */
export function subscribePsychologistUpgrade(
  listener: (asset: PsychologistAsset) => void,
): () => void {
  upgradeListeners.add(listener);
  if (hdAsset) listener(hdAsset);
  return () => {
    upgradeListeners.delete(listener);
  };
}

/** Counts the mounted avatars that share one GLB's geometry and materials. */
export function retainPsychologistAsset(asset: PsychologistAsset): void {
  assetUsers.set(asset, (assetUsers.get(asset) ?? 0) + 1);
}

/**
 * Frees the shared GPU resources when the last Noor on that asset unmounts, so
 * opening and closing the chat does not keep the buffers alive.
 */
export function releasePsychologistAsset(asset: PsychologistAsset): void {
  const remaining = (assetUsers.get(asset) ?? 1) - 1;
  if (remaining > 0) {
    assetUsers.set(asset, remaining);
    return;
  }
  assetUsers.delete(asset);
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const geometries = new Set<THREE.BufferGeometry>();
  asset.scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) geometries.add(mesh.geometry);
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) {
        if (!material) continue;
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value && (value as THREE.Texture).isTexture) {
            textures.add(value as THREE.Texture);
          }
        }
      }
    }
    const skinned = node as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      const skeleton = skinned.skeleton as THREE.Skeleton & { dispose?: () => void };
      skeleton.dispose?.();
    }
  });
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
  if (asset === liteAsset) {
    liteAsset = null;
    liteRequest = null;
  }
  if (asset === hdAsset) {
    hdAsset = null;
    hdRequest = null;
  }
  if (asset.level === 'fallback') fallbackRequest = null;
}

/** Frees a clone's own skeleton texture when that figure unmounts. */
export function disposePsychologistClone(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
    const skeleton = mesh.skeleton as THREE.Skeleton & { dispose?: () => void };
    skeleton.dispose?.();
  });
}

/**
 * Adds the facial morph controls to the fallback GLB's source scene before
 * any clone is made. Premium GLBs already carry their real ARKit targets, so
 * this returns early for them.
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
    return new THREE.Vector3((point.x - center.x) * 0.12, vertical, -0.004);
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

/**
 * Gives a clone its own influence array and keeps the real dictionary names
 * on premium GLBs. A fallback clone gets the three runtime target names.
 */
export function installPsychologistTargets(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const count = mesh.geometry.morphAttributes.position?.length ?? 0;
    if (count === 0) return;
    if (count === PSYCHOLOGIST_TARGETS.length) {
      mesh.morphTargetDictionary = { mouthOpen: 0, smile: 1, blink: 2 };
      mesh.morphTargetInfluences = new Array<number>(count).fill(0);
      return;
    }
    if (!mesh.morphTargetDictionary) {
      const dictionary: Record<string, number> = {};
      for (let index = 0; index < count; index += 1) {
        const attribute = mesh.geometry.morphAttributes.position?.[index];
        dictionary[attribute?.name ?? `target_${index}`] = index;
      }
      mesh.morphTargetDictionary = dictionary;
    }
    // A fresh array per mesh: SkeletonUtils.clone may copy the source array
    // by reference, which would make two avatars share one face.
    mesh.morphTargetInfluences = new Array<number>(count).fill(0);
  });
}

/**
 * Brings the A-pose arms of the selected rig down beside the body. It is a pose
 * offset added to the rest rotation, so the rig's own proportions are kept.
 */
export function relaxPsychologistArms(root: THREE.Object3D, amount = 0.42): void {
  root.traverse((node) => {
    const bone = node as THREE.Bone;
    if (!bone.isBone) return;
    const raw = bone.name.toLowerCase();
    const name = raw.replace(/[\s_-]/g, '');
    const rocketbox = name.endsWith('lupperarm') || name.endsWith('rupperarm');
    const leftArm =
      name.endsWith('leftarm') ||
      name.endsWith('lupperarm') ||
      name.endsWith('leftupperarm');
    const rightArm =
      name.endsWith('rightarm') ||
      name.endsWith('rupperarm') ||
      name.endsWith('rightupperarm');
    const leftFore =
      name.endsWith('leftforearm') ||
      name.endsWith('lforearm') ||
      name.endsWith('leftforearm');
    const rightFore =
      name.endsWith('rightforearm') ||
      name.endsWith('rforearm') ||
      name.endsWith('rightforearm');
    if (rocketbox) {
      // Rocketbox: the upper arm's local Y is the front-back axis. Rotating
      // around it by about 40 degrees brings the A-pose arm down naturally.
      if (leftArm) bone.rotation.y += amount * 1.7;
      else if (rightArm) bone.rotation.y -= amount * 1.7;
      else if (leftFore) {
        // A relaxed elbow: forearms come in towards the hips and slightly
        // forward instead of hanging dead straight like a mannequin.
        bone.rotation.y += amount * 0.38;
        bone.rotation.z -= amount * 0.28;
      } else if (rightFore) {
        bone.rotation.y -= amount * 0.38;
        bone.rotation.z -= amount * 0.28;
      }
      return;
    }
    if (leftArm) bone.rotation.z += amount;
    else if (rightArm) bone.rotation.z -= amount;
    else if (leftFore || rightFore) bone.rotation.x += amount * 0.25;
    void raw;
  });
}

/** Finds a bone by name, accepting both Grab3D and Rocketbox naming. */
export function psychologistBone(root: THREE.Object3D, name: string): THREE.Bone | null {
  const wanted = name.toLowerCase().replace(/[\s_-]/g, '');
  const suffixGroups: Record<string, string[]> = {
    leftarm: ['leftarm', 'lupperarm'],
    rightarm: ['rightarm', 'rupperarm'],
    leftforearm: ['leftforearm', 'lforearm'],
    rightforearm: ['rightforearm', 'rforearm'],
    head: ['head'],
    hips: ['hips', 'pelvis'],
    leftthigh: ['leftupleg', 'lthigh'],
    rightthigh: ['rightupleg', 'rthigh'],
    leftshin: ['leftleg', 'lcalf'],
    rightshin: ['rightleg', 'rcalf'],
    leftfoot: ['leftfoot', 'lfoot'],
    rightfoot: ['rightfoot', 'rfoot'],
  };
  const aliases = suffixGroups[wanted] ?? [wanted];
  let found: THREE.Bone | null = null;
  root.traverse((node) => {
    if (found) return;
    const bone = node as THREE.Bone;
    if (!bone.isBone) return;
    const candidate = bone.name.toLowerCase().replace(/[\s_-]/g, '');
    if (aliases.some((alias) => candidate.endsWith(alias))) found = bone;
  });
  return found;
}
