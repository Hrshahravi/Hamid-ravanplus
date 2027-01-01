import * as THREE from 'three';

/*
 * The holographic Noor material.
 *
 * Noor is a digital psychologist: a 3D hologram of an adult woman rather than a
 * realistic human skin render. The rig, skeleton and facial blendshapes are
 * kept; only the surface changes to a translucent cyan hologram with a bright
 * Fresnel rim, scan lines, a slow vertical sweep and digital texture detail.
 *
 * It is a MeshStandardMaterial with a small shader injection, so skinning,
 * morph targets, facial expressions and Persian lip-sync continue to work on
 * every browser the app supports. The scan-line clock is shared by the chat,
 * consultation and clinic-room instances so one Noor animates everywhere.
 */

export type HologramPart = 'skin' | 'clothes' | 'hair' | 'detail';

interface HologramPalette {
  deep: string;
  edge: string;
  core: string;
  opacity: number;
}

const PALETTES: Record<HologramPart, HologramPalette> = {
  skin: { deep: '#052630', edge: '#42f7ea', core: '#d9fffd', opacity: 0.7 },
  clothes: { deep: '#041826', edge: '#27cfe6', core: '#b8f8ff', opacity: 0.5 },
  hair: { deep: '#04131f', edge: '#22c6df', core: '#b6f6ff', opacity: 0.56 },
  detail: { deep: '#063b47', edge: '#9bfffa', core: '#ffffff', opacity: 0.9 },
};

const RENDER_ORDER: Record<HologramPart, number> = {
  skin: 1,
  clothes: 2,
  hair: 3,
  detail: 4,
};

const hologramTime = { value: 0 };

/** Updates the shared scan-line clock; called once per rendered frame. */
export function updateNoorHologramTime(seconds: number): void {
  hologramTime.value = seconds;
}

/** Classifies one of Noor's meshes/materials into its hologram layer. */
export function partForNoorMaterial(meshName: string, materialName: string): HologramPart {
  const all = `${meshName} ${materialName}`.toLowerCase();
  if (/eye|teeth|tongue|brow|lash/.test(all)) return 'detail';
  if (/hair/.test(all) || materialName.toLowerCase().includes('opacity')) return 'hair';
  if (/clothes|suit|shoe/.test(all) || materialName.toLowerCase().includes('f014_body')) {
    return 'clothes';
  }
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
    map: sourceMap,
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: part === 'hair' || part === 'detail' ? THREE.DoubleSide : THREE.FrontSide,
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
varying vec3 vHoloWorld;
varying vec3 vHoloNormal;`,
      )
      .replace(
        '#include <tonemapping_fragment>',
        `{
  vec3 holoN = normalize(vHoloNormal);
  vec3 holoV = normalize(cameraPosition - vHoloWorld);
  float ndv = clamp(abs(dot(holoN, holoV)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.25);
  vec3 keyDir = normalize(vec3(0.22, 0.7, 0.68));
  float key = clamp(dot(holoN, keyDir) * 0.5 + 0.5, 0.0, 1.0);
  float detail = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float scan = 0.78 + 0.22 * sin(vHoloWorld.y * 135.0 - uTime * 3.6);
  float fine = 0.94 + 0.06 * sin(vHoloWorld.y * 540.0 + uTime * 6.5);
  float sweep = smoothstep(0.72, 1.0, sin(vHoloWorld.y * 7.0 - uTime * 1.35) * 0.5 + 0.5);
  float glitch = smoothstep(0.92, 1.0, sin(vHoloWorld.y * 43.0 + uTime * 2.2) * 0.5 + 0.5);
  float grid = smoothstep(0.93, 1.0, abs(sin(vHoloWorld.x * 70.0)));
  float shade = mix(0.84, 1.08, clamp(detail * 1.7, 0.0, 1.0));
  vec3 col = mix(uDeep, uEdge, clamp(key * 0.55 + rim * 0.85, 0.0, 1.0));
  col = mix(col, uCore, clamp(rim * 0.7 + sweep * 0.18 + glitch * 0.08, 0.0, 1.0));
  col *= shade * scan * fine * mix(1.0, 0.87, grid);
  float cut = smoothstep(0.12, 0.42, diffuseColor.a);
  float alpha = clamp((uOpacity + rim * 0.28) * cut * mix(0.86, 1.0, scan), 0.0, 1.0);
  if (alpha < 0.03) discard;
  gl_FragColor = vec4(col, alpha);
}
#include <tonemapping_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'noor-hologram-v1';
  material.needsUpdate = true;
  return material;
}
