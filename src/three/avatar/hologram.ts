import * as THREE from 'three';

/*
 * The holographic Noor material.
 *
 * Noor is a digital psychologist: a 3D hologram of an adult woman rather than a
 * realistic human skin render. The rig, skeleton and facial blendshapes are
 * kept; only the surface changes to a clean luminous cyan hologram with a soft
 * Fresnel rim, scan lines, a slow vertical sweep and digital texture detail in
 * the eyes. Skin and clothing no longer sample their dark photographic textures,
 * so the face reads as a friendly glowing form instead of a shadowed mask, and
 * the hair/brow/lash cards keep their alpha cut-out.
 *
 * It is a MeshStandardMaterial with a small shader injection, so skinning,
 * morph targets, facial expressions and Persian lip-sync continue to work on
 * every browser the app supports. The scan-line clock is shared by the chat,
 * consultation and clinic-room instances so one Noor animates everywhere.
 */

export type HologramPart = 'skin' | 'clothes' | 'hair' | 'brows' | 'eyes';

interface HologramPalette {
  deep: string;
  edge: string;
  core: string;
  opacity: number;
  /** Keep the mesh's own map for alpha cut-out or iris detail. */
  useMap: boolean;
  /** 1 = colour the eye by the iris texture; 0 = ignore texture colour. */
  textureDetail: number;
}

const PALETTES: Record<HologramPart, HologramPalette> = {
  skin: {
    deep: '#176a7a',
    edge: '#8bfcf4',
    core: '#f3fffe',
    opacity: 0.78,
    useMap: false,
    textureDetail: 0,
  },
  clothes: {
    deep: '#0d4352',
    edge: '#50d9e7',
    core: '#c9f7fc',
    opacity: 0.52,
    useMap: false,
    textureDetail: 0,
  },
  hair: {
    deep: '#176273',
    edge: '#8cebf3',
    core: '#e2fcff',
    opacity: 0.42,
    useMap: true,
    textureDetail: 0,
  },
  brows: {
    deep: '#35c6d8',
    edge: '#b7fffb',
    core: '#ffffff',
    opacity: 0.8,
    useMap: true,
    textureDetail: 0,
  },
  eyes: {
    deep: '#1b92a8',
    edge: '#9bfdf7',
    core: '#ffffff',
    opacity: 0.94,
    useMap: true,
    textureDetail: 0.9,
  },
};

const RENDER_ORDER: Record<HologramPart, number> = {
  skin: 1,
  clothes: 2,
  hair: 3,
  eyes: 4,
  brows: 5,
};

const hologramTime = { value: 0 };

/** Updates the shared scan-line clock; called once per rendered frame. */
export function updateNoorHologramTime(seconds: number): void {
  hologramTime.value = seconds;
}

/** Classifies one of Noor's meshes/materials into its hologram layer. */
export function partForNoorMaterial(meshName: string, materialName: string): HologramPart {
  const all = `${meshName} ${materialName}`.toLowerCase();
  const material = materialName.toLowerCase();
  if (/hair/.test(all) || material.includes('opacity')) return 'hair';
  if (/brow|lash/.test(all)) return 'brows';
  if (/eye|teeth|tongue/.test(all)) return 'eyes';
  if (/clothes|suit|shoe/.test(all) || material.includes('f014_body')) return 'clothes';
  return 'skin';
}

export function renderOrderForHologramPart(part: HologramPart): number {
  return RENDER_ORDER[part];
}

export function createNoorHologramMaterial(
  part: HologramPart,
  sourceMap: THREE.Texture | null,
): THREE.MeshStandardMaterial {
  const palette = PALETTES[part];
  const material = new THREE.MeshStandardMaterial({
    name: `noor-hologram-${part}`,
    map: palette.useMap ? sourceMap : null,
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: part === 'hair' || part === 'brows' ? THREE.DoubleSide : THREE.FrontSide,
    toneMapped: false,
  });
  const deep = new THREE.Color(palette.deep);
  const edge = new THREE.Color(palette.edge);
  const core = new THREE.Color(palette.core);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = hologramTime;
    shader.uniforms.uDeep = { value: deep };
    shader.uniforms.uEdge = { value: edge };
    shader.uniforms.uCore = { value: core };
    shader.uniforms.uOpacity = { value: palette.opacity };
    shader.uniforms.uDetail = { value: palette.textureDetail };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vHoloWorld;
varying vec3 vHoloNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `vHoloWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vHoloNormal = normalize(mat3(modelMatrix) * objectNormal);
#include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uEdge;
uniform vec3 uCore;
uniform float uOpacity;
uniform float uDetail;
varying vec3 vHoloWorld;
varying vec3 vHoloNormal;`,
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
  vec3 holoN = normalize(vHoloNormal);
  vec3 holoV = normalize(cameraPosition - vHoloWorld);
  float ndv = clamp(abs(dot(holoN, holoV)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.0);
  vec3 keyDir = normalize(vec3(0.25, 0.72, 0.64));
  float key = clamp(dot(holoN, keyDir) * 0.5 + 0.5, 0.0, 1.0);
  float softShade = mix(0.7, 1.0, key);
  float scan = 0.88 + 0.12 * sin(vHoloWorld.y * 128.0 - uTime * 3.0);
  float fine = 0.97 + 0.03 * sin(vHoloWorld.y * 520.0 + uTime * 5.5);
  float sweep = smoothstep(0.78, 1.0, sin(vHoloWorld.y * 6.5 - uTime * 1.2) * 0.5 + 0.5);
  float grid = smoothstep(0.95, 1.0, abs(sin(vHoloWorld.x * 66.0)));
  vec3 base = mix(uDeep, uEdge, clamp(key * 0.6 + rim * 0.68, 0.0, 1.0));
  if (uDetail > 0.001) {
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 eyeTone = mix(uDeep, uCore, smoothstep(0.08, 0.72, lum));
    base = mix(base, eyeTone, uDetail);
  }
  base = mix(base, uCore, clamp(rim * 0.58 + sweep * 0.14, 0.0, 1.0));
  base *= softShade * scan * fine * mix(1.0, 0.92, grid);
  float cut = smoothstep(0.16, 0.5, diffuseColor.a);
  float alpha = clamp((uOpacity + rim * 0.24) * cut * mix(0.9, 1.0, scan), 0.0, 1.0);
  if (alpha < 0.025) discard;
  gl_FragColor = vec4(base, alpha);
}
#include <tonemapping_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'noor-hologram-v2';
  material.needsUpdate = true;
  return material;
}
