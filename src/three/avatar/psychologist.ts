import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { QualityProfile } from '../quality';
import {
  createNoorHologramMaterial,
  partForNoorMaterial,
  renderOrderForHologramPart,
} from './hologram';

/*
 * One RavanPlus psychologist: Noor.
 *
 * Primary character: a CC0 MakeHuman/MPFB adult woman exported by HumanForge
 * 0.9.0 (scripts/humanforge-page.mjs, built by the noor-humanforge-build
 * workflow) into models/ravanplus-noor-hf.glb:
 *
 * - ~42.6k triangles, separate eyes, teeth, tongue, brows, lashes and hair;
 * - Mixamo skeleton and 34 ARKit-named facial blendshapes (eyeBlink,
 *   jawOpen, mouthFunnel/Pucker/Press/Stretch...); the app maps the Persian
 *   vowel visemes onto those standard shapes for lip-sync;
 * - PBR skin, hair and clothing textures, 2.97 MB GLB with 1024/512 maps.
 *
 * The previous Microsoft Rocketbox Business_Female_01 (MIT, 4.8k game-res,
 * 52 ARKit + 5 Persian visemes, models/ravanplus-noor-lite.glb and
 * models/ravanplus-noor-hd.glb) stays as the first fallback, and the CC0
 * Grab3D woman (ravanplus-clinician.glb) as the last one.
 */

export const PSYCHOLOGIST_HF_MODEL = 'models/ravanplus-noor-hf.glb';
export const PSYCHOLOGIST_FALLBACK_MODEL = 'models/ravanplus-clinician.glb';
export const PSYCHOLOGIST_LITE_MODEL = 'models/ravanplus-noor-lite.glb';
export const PSYCHOLOGIST_HD_MODEL = 'models/ravanplus-noor-hd.glb';
export const PSYCHOLOGIST_MODEL = PSYCHOLOGIST_HF_MODEL;

export type PsychologistLevel = 'hf' | 'lite' | 'hd' | 'fallback';

/** The three facial targets built only for the fallback GLB. */
export const PSYCHOLOGIST_TARGETS = ['mouthOpen', 'smile', 'blink'] as const;

export interface PsychologistAsset {
  scene: THREE.Group;
  level: PsychologistLevel;
}

let hfRequest: Promise<PsychologistAsset | null> | null = null;
let hfAsset: PsychologistAsset | null = null;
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

/** Only the facial shapes Noor actually drives are kept in the runtime rig. */
function keepMorphTarget(name: string): boolean {
  return /blink|eye.?close|smile|vi[._]?1[0-4]|eyelook|brow(innerup|down|outerup|up)|cheek.?squint|eyesquint|eyewide|mouth(close|press|funnel|pucker|lowerdown|upperup|stretch|frown|dimple)|jawopen/i.test(
    name,
  );
}

/**
 * The Rocketbox GLB carries 57 shapes per primitive; the app drives 29 of
 * them (blink, gaze, brows, cheeks, jaw, lips, smile and the five Persian
 * visemes). Dropping the unused shapes halves the morph target vertex work on
 * software/mobile GPUs without changing the face.
 */
function pruneMorphTargets(mesh: THREE.Mesh): void {
  const dictionary = mesh.morphTargetDictionary;
  const positions = mesh.geometry.morphAttributes.position;
  if (!dictionary || !positions) return;
  const entries = Object.entries(dictionary).sort((a, b) => a[1] - b[1]);
  const keptIndexes: number[] = [];
  const nextDictionary: Record<string, number> = {};
  for (const [name, index] of entries) {
    if (!keepMorphTarget(name) || !positions[index]) continue;
    nextDictionary[name] = keptIndexes.length;
    keptIndexes.push(index);
  }
  if (keptIndexes.length === positions.length || keptIndexes.length === 0) return;
  const attributes = mesh.geometry.morphAttributes as Record<string, THREE.BufferAttribute[]>;
  for (const key of ['position', 'normal', 'tangent']) {
    const list = attributes[key];
    if (!list) continue;
    attributes[key] = keptIndexes.map((index) => list[index]).filter(Boolean);
  }
  mesh.morphTargetDictionary = nextDictionary;
  mesh.morphTargetInfluences = new Array<number>(keptIndexes.length).fill(0);
}

function standardMaterial(
  source: THREE.Material,
  options: {
    roughness: number;
    envMapIntensity: number;
    normalScale?: number;
    alphaTest?: number;
    transparent?: boolean;
    depthWrite?: boolean;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  const physical = source as THREE.MeshPhysicalMaterial;
  const material = new THREE.MeshStandardMaterial({
    name: physical.name,
    color: physical.color ? physical.color.clone() : new THREE.Color('#ffffff'),
    map: physical.map ?? null,
    normalMap: physical.normalMap ?? null,
    roughness: options.roughness,
    metalness: 0,
    envMapIntensity: options.envMapIntensity,
    transparent: options.transparent ?? false,
    alphaTest: options.alphaTest ?? 0,
    depthWrite: options.depthWrite ?? true,
    side: options.side ?? THREE.FrontSide,
    vertexColors: Boolean(physical.vertexColors),
  });
  if (physical.normalScale) {
    const scale = options.normalScale ?? 1;
    material.normalScale = new THREE.Vector2(scale, scale);
  }
  if (physical.aoMap) material.aoMap = physical.aoMap;
  if (physical.alphaMap) material.alphaMap = physical.alphaMap;
  return material;
}

function tunePremiumMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const convert = (material: THREE.Material): THREE.Material => {
      const name = material.name;
      if (name === 'f014_body') {
        // Tailored wool and trousers: matte, with only a soft cloth sheen.
        return standardMaterial(material, { roughness: 0.84, envMapIntensity: 0.85, normalScale: 1.15 });
      }
      if (name === 'f014_head') {
        // Skin and eyes: mild sheen and stronger normal maps so skin texture
        // and the eyes' highlights read at close range.
        return standardMaterial(material, { roughness: 0.52, envMapIntensity: 1.05, normalScale: 1.45 });
      }
      if (name === 'f014_opacity') {
        // Hair and lashes: alpha-cut cards with correct depth and a matte
        // finish instead of sorted transparency that flickers on mobile.
        return standardMaterial(material, {
          roughness: 0.88,
          envMapIntensity: 0.4,
          alphaTest: 0.34,
          transparent: false,
          depthWrite: true,
          side: THREE.DoubleSide,
        });
      }
      return material;
    };
    if (Array.isArray(mesh.material)) {
      const originals = mesh.material;
      mesh.material = originals.map(convert);
      for (const original of originals) original.dispose();
    } else if (mesh.material) {
      const original = mesh.material;
      mesh.material = convert(original);
      if (mesh.material !== original) original.dispose();
    }
  });
}

/**
 * The HumanForge GLB already carries MeshStandardMaterials. The skin gets a
 * soft matte finish, the eyes their wet highlight, the hair an alpha-cut card
 * material that sorts cleanly on phones, and the wool suit a matte finish.
 */
function tuneHumanForgeMaterials(root: THREE.Object3D): void {
  const hairNames = /hair|brow|lash/i;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const part = `${mesh.name ?? ''} ${Array.isArray(mesh.material) ? '' : mesh.material?.name ?? ''}`;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      const standard = material as THREE.MeshStandardMaterial;
      if (!standard) continue;
      const lower = `${part} ${material.name ?? ''}`.toLowerCase();
      if (/body|skin/.test(mesh.name?.toLowerCase() ?? '')) {
        standard.roughness = 0.62;
        standard.metalness = 0;
        standard.envMapIntensity = 0.85;
        if (standard.normalScale) standard.normalScale.set(1.1, 1.1);
      } else if (/eye/.test(lower)) {
        standard.roughness = 0.12;
        standard.metalness = 0;
        standard.envMapIntensity = 1.25;
      } else if (hairNames.test(lower)) {
        standard.roughness = 0.78;
        standard.metalness = 0;
        standard.envMapIntensity = 0.45;
        standard.alphaTest = 0.36;
        standard.transparent = false;
        standard.depthWrite = true;
        standard.side = THREE.DoubleSide;
      } else if (/teeth|tongue/.test(lower)) {
        standard.roughness = 0.34;
        standard.envMapIntensity = 0.9;
      } else if (/clothes|suit|shoe/.test(lower)) {
        standard.roughness = 0.84;
        standard.metalness = 0;
        standard.envMapIntensity = 0.7;
      }
      standard.needsUpdate = true;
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
          if (level === 'hf') tuneHumanForgeMaterials(gltf.scene);
          gltf.scene.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (mesh.isMesh) pruneMorphTargets(mesh);
          });
          if (level !== 'hf') tunePremiumMaterials(gltf.scene);
        }
        applyPsychologistHologram(gltf.scene);
        resolve({ scene: gltf.scene, level });
      },
      undefined,
      () => resolve(null),
    );
  });
}

/**
 * Turns Noor into the shared cyan digital-woman hologram: every mesh keeps its
 * geometry, skeleton and facial blendshapes, and gets the holographic shader
 * with the original map kept for hair alpha cut and facial texture detail.
 */
function applyPsychologistHologram(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const convert = (material: THREE.Material): THREE.Material => {
      const source = material as THREE.MeshStandardMaterial;
      const part = partForNoorMaterial(mesh.name ?? '', material.name ?? '');
      const hologram = createNoorHologramMaterial(part, source.map ?? null);
      mesh.renderOrder = renderOrderForHologramPart(part);
      material.dispose();
      return hologram;
    };
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convert);
    } else if (mesh.material) {
      mesh.material = convert(mesh.material);
    }
    const materialList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hologramOnly = materialList.every((material) => material?.name.startsWith('noor-hologram'));
    if (hologramOnly) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });
}

/**
 * Loads the CC0 HumanForge Noor first; if that GLB is missing or unreadable,
 * falls back to the Rocketbox lite rig (which then progresses to HD) and,
 * last, the previous production avatar. A slow connection never gets a blank
 * stage.
 */
export function loadPsychologistAsset(
  renderer?: THREE.WebGLRenderer,
  quality: QualityProfile = 'balanced',
): Promise<PsychologistAsset | null> {
  if (hfAsset) return Promise.resolve(hfAsset);
  if (!hfRequest) {
    hfRequest = loadFile(PSYCHOLOGIST_HF_MODEL, renderer, 'hf').then((asset) => {
      if (asset) {
        hfAsset = asset;
        return asset;
      }
      return loadRocketboxAsset(renderer, quality);
    });
  }
  return hfRequest;
}

function loadRocketboxAsset(
  renderer: THREE.WebGLRenderer | undefined,
  quality: QualityProfile,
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
  if (asset === hfAsset) {
    hfAsset = null;
    hfRequest = null;
  }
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
    const dictionary = mesh.morphTargetDictionary ?? {};
    const fallbackNames =
      count === PSYCHOLOGIST_TARGETS.length &&
      PSYCHOLOGIST_TARGETS.every((name) => name in dictionary) &&
      Object.keys(dictionary).every((name) => (PSYCHOLOGIST_TARGETS as readonly string[]).includes(name));
    if (fallbackNames) {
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
  root.updateMatrixWorld(true);
  const bones: THREE.Bone[] = [];
  root.traverse((node) => {
    if ((node as THREE.Bone).isBone) bones.push(node as THREE.Bone);
  });
  const findBone = (...suffixes: string[]): THREE.Bone | null => {
    for (const bone of bones) {
      const name = bone.name.toLowerCase().replace(/[\s_-]/g, '');
      if (suffixes.some((suffix) => name.endsWith(suffix))) return bone;
    }
    return null;
  };
  /*
   * HumanForge/Mixamo rest pose is a T-pose with the forearms and hands in
   * the skeleton's own orientation. Rotating a single local Euler angle
   * depends on bone roll and curled the arms in front of the body, so for
   * this rig the upper arm and the forearm are aimed directly at their
   * natural hanging directions in world space (arms beside the body, elbows
   * nearly straight and hands a little forward).
   */
  if (bones.some((bone) => bone.name.toLowerCase().startsWith('mixamorig'))) {
    const rotateAroundWorld = (bone: THREE.Bone, worldDelta: THREE.Quaternion): void => {
      const parent = bone.parent;
      if (!parent) return;
      const parentWorld = new THREE.Quaternion();
      parent.getWorldQuaternion(parentWorld);
      const localDelta = parentWorld
        .clone()
        .invert()
        .multiply(worldDelta)
        .multiply(parentWorld);
      bone.quaternion.premultiply(localDelta);
      bone.updateMatrixWorld(true);
    };
    const aim = (
      bone: THREE.Bone | null,
      child: THREE.Bone | null,
      target: THREE.Vector3,
    ): void => {
      if (!bone || !child) return;
      root.updateMatrixWorld(true);
      const origin = bone.getWorldPosition(new THREE.Vector3());
      const end = child.getWorldPosition(new THREE.Vector3());
      const current = end.sub(origin);
      if (current.lengthSq() < 1e-8) return;
      current.normalize();
      const delta = new THREE.Quaternion().setFromUnitVectors(
        current,
        target.clone().normalize(),
      );
      rotateAroundWorld(bone, delta);
      root.updateMatrixWorld(true);
    };
    for (const side of ['left', 'right'] as const) {
      const upper = findBone(
        side === 'left' ? 'leftarm' : 'rightarm',
        side === 'left' ? 'upperarml' : 'upperarmr',
      );
      const forearm = findBone(
        side === 'left' ? 'leftforearm' : 'rightforearm',
        side === 'left' ? 'lowerarml' : 'lowerarmr',
      );
      const hand = findBone(side === 'left' ? 'lefthand' : 'righthand');
      if (!upper || !forearm || !hand) continue;
      const shoulder = upper.getWorldPosition(new THREE.Vector3());
      const sign = shoulder.x >= 0 ? 1 : -1;
      aim(upper, forearm, new THREE.Vector3(sign * 0.34, -0.94, 0.03));
      aim(forearm, hand, new THREE.Vector3(sign * 0.07, -0.96, 0.26));
    }
    return;
  }
  root.traverse((node) => {
    const bone = node as THREE.Bone;
    if (!bone.isBone) return;
    const raw = bone.name.toLowerCase();
    const name = raw.replace(/[\s_-]/g, '');
    const rocketbox = name.endsWith('lupperarm') || name.endsWith('rupperarm');
    const leftArm =
      name.endsWith('leftarm') ||
      name.endsWith('lupperarm') ||
      name.endsWith('leftupperarm') ||
      name.endsWith('upperarml') ||
      name.endsWith('mixamorigleftarm');
    const rightArm =
      name.endsWith('rightarm') ||
      name.endsWith('rupperarm') ||
      name.endsWith('rightupperarm') ||
      name.endsWith('upperarmr') ||
      name.endsWith('mixamorigrightarm');
    const leftFore =
      name.endsWith('leftforearm') ||
      name.endsWith('lforearm') ||
      name.endsWith('lowerarml') ||
      name.endsWith('mixamorigleftforearm');
    const rightFore =
      name.endsWith('rightforearm') ||
      name.endsWith('rforearm') ||
      name.endsWith('lowerarmr') ||
      name.endsWith('mixamorigrightforearm');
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
    leftarm: ['leftarm', 'lupperarm', 'upperarml', 'mixamorigleftarm'],
    rightarm: ['rightarm', 'rupperarm', 'upperarmr', 'mixamorigrightarm'],
    leftforearm: ['leftforearm', 'lforearm', 'lowerarml', 'mixamorigleftforearm'],
    rightforearm: ['rightforearm', 'rforearm', 'lowerarmr', 'mixamorigrightforearm'],
    head: ['head'],
    hips: ['hips', 'pelvis'],
    leftthigh: ['leftupleg', 'lthigh', 'thighl', 'upperlegl'],
    rightthigh: ['rightupleg', 'rthigh', 'thighr', 'upperlegr'],
    leftshin: ['leftleg', 'lcalf', 'calfl', 'lowerlegl'],
    rightshin: ['rightleg', 'rcalf', 'calfr', 'lowerlegr'],
    leftfoot: ['leftfoot', 'lfoot', 'footl'],
    rightfoot: ['rightfoot', 'rfoot', 'footr'],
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
