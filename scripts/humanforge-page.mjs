/*
 * Builds Noor's CC0 MakeHuman/HumanForge GLB in a real browser and exposes it
 * for the GitHub Actions runner (scripts/humanforge-export.mjs).
 *
 * The asset package is pinned to one HumanForge commit on jsDelivr, so a later
 * change upstream never silently restyles the character. The renderer is only
 * here so the build also produces a face/body contact sheet for visual review.
 */
import * as THREE from 'three';
import { loadHumanPackage, HumanAvatar } from 'humanforge/human';
import { exportHumanGLB } from 'humanforge/human/export';

const ASSETS =
  'https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@b629cbc9106f0565c909c4fa15cd91e5c98b38cf/assets/human/';

/*
 * Noor, an adult Iranian woman psychologist. HumanForge does not ship an
 * Iranian scan; this is MakeHuman's CC0 base with the supported ethnicity mix,
 * detail sliders, olive skin tint, natural dark hair and brows and a charcoal
 * double-breasted suit. It is a configured existing model, not a new claim of
 * ethnicity.
 */
const NOOR_CONFIG = {
  gender: 0,
  age: 0.2,
  muscle: 0.4,
  weight: 0.44,
  height: 0.5,
  proportions: 0.58,
  cupSize: 0.4,
  firmness: 0.55,
  african: 0.12,
  asian: 0.2,
  caucasian: 0.68,
  detail: {
    headOval: 0.4,
    faceFat: -0.28,
    jaw: -0.12,
    chinWidth: -0.08,
    chinProminence: -0.04,
    cheekBones: 0.22,
    eyeTilt: 0.1,
    eyeOpening: 0.09,
    eyeSize: 0.16,
    eyeFold: 0.02,
    eyeSpacing: 0.03,
    browHeight: 0.1,
    browAngle: 0.04,
    browDepth: 0.06,
    noseWidth: -0.2,
    noseLength: 0.04,
    noseDepth: 0.05,
    noseHump: 0.04,
    noseBridge: -0.1,
    noseTip: -0.05,
    noseTipWidth: -0.12,
    mouthWidth: 0.14,
    mouthCorners: 0.22,
    upperLip: 0.04,
    lowerLip: 0.03,
    neckWidth: -0.06,
    neckLength: 0.04,
  },
  skin: 'young_caucasian_female',
  skinTint: '#e9c7a6',
  eyes: 'brown',
  eyebrows: 'eyebrow002',
  eyebrowColor: '#1b1412',
  eyelashes: 'eyelashes02',
  hair: 'long01',
  hairColor: '#171210',
  clothes: ['toigo_female_double-breasted_suit', 'shoes02'],
  garmentColors: { outfit: '#343a42' },
};

function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function renderShot(scene, avatar, cameraPos, target, fov, width, height) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('stage').appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.05, 20);
  camera.position.set(...cameraPos);
  camera.lookAt(new THREE.Vector3(...target));

  renderer.render(scene, camera);
  const data = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  renderer.domElement.remove();
  return data;
}

async function main() {
  const pkg = await loadHumanPackage(ASSETS);
  const avatar = new HumanAvatar(pkg);
  avatar.textureSize = '1k';
  avatar.anisotropy = 4;
  avatar.normalMaps = true;
  await avatar.setConfig(NOOR_CONFIG);
  avatar.group.updateMatrixWorld(true);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1412');
  scene.add(new THREE.HemisphereLight('#fff3e2', '#2c2620', 1.05));
  scene.add(new THREE.AmbientLight('#fff0dd', 0.35));
  const key = new THREE.DirectionalLight('#ffe6c8', 2.5);
  key.position.set(-1.6, 2.6, 2.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#cfe3ff', 0.65);
  fill.position.set(1.8, 1.7, 1.3);
  scene.add(fill);
  scene.add(avatar.group);

  const previews = {
    front: renderShot(scene, avatar, [0.02, 1.52, 0.86], [0, 1.47, 0], 24, 420, 520),
    bust: renderShot(scene, avatar, [0.34, 1.42, 1.95], [0, 1.18, 0], 30, 420, 560),
    back: renderShot(scene, avatar, [0.02, 1.52, -0.86], [0, 1.47, 0], 24, 420, 520),
  };

  const glb = await exportHumanGLB(avatar);
  const meshNames = [];
  const boneNames = [];
  const materials = [];
  let triangles = 0;
  avatar.group.traverse((node) => {
    if (node.isMesh) {
      meshNames.push(node.name);
      const geo = node.geometry;
      const count = geo.index ? geo.index.count : geo.attributes.position?.count ?? 0;
      triangles += Math.floor(count / 3);
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) if (mat && !materials.includes(mat.name)) materials.push(mat.name);
    }
    if (node.isBone) boneNames.push(node.name);
  });

  window.__NOOR_HF__ = {
    glb: toBase64(glb),
    bytes: glb.byteLength,
    previews,
    info: {
      source: 'humanforge@0.9.0 (MakeHuman/MPFB CC0 assets)',
      license: 'CC0-1.0 assets, MIT code',
      config: NOOR_CONFIG,
      expressionNames: avatar.expressionNames,
      boneNames,
      meshNames,
      materials,
      triangles,
    },
  };
}

main().catch((error) => {
  window.__NOOR_HF__ = { error: error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error) };
});
