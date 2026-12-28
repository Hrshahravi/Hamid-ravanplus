import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  artFor,
  bronzeSurface,
  darkBronze,
  darkWood,
  litSurface,
  metricPlane,
  microcementSurface,
  oakPlanks,
  plasterSurface,
  rugFor,
  skyView,
  softShadow,
  studioEnvironment,
  tiledPlane,
  wallWash,
  walnutSurface,
} from '../rooms/finishes';

/*
 * The clinic room Noor actually stands in on the companion and consultation
 * pages: the same travertine, walnut, oak, plaster and sage materials as the
 * eight clinic rooms, not a beige showroom box. It is one compact set behind
 * the figure — back wall with a real window, slat feature, console and lamp,
 * floor lamp, plant, artwork, shelf and rug — built from the shared clinic
 * finishes so it costs no extra download and no new textures.
 *
 * The static geometry is merged into one mesh per material (a dozen draw calls
 * instead of eighty) and the leaves are one instanced mesh, so the room does
 * not cost the mobile frame rate that the avatar and the animation need.
 */

let curtainMaterial: THREE.MeshStandardMaterial | null = null;

function linen(): THREE.MeshStandardMaterial {
  if (!curtainMaterial) {
    curtainMaterial = new THREE.MeshStandardMaterial({
      color: '#d9cbb4',
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }
  return curtainMaterial;
}

const simpleMaterials = new Map<string, THREE.MeshStandardMaterial>();

function stageCeramic(hex: string): THREE.MeshStandardMaterial {
  const key = `ceramic-${hex}`;
  const cached = simpleMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.32, metalness: 0.02 });
  simpleMaterials.set(key, material);
  return material;
}

function stageFabric(hex: string): THREE.MeshStandardMaterial {
  const key = `fabric-${hex}`;
  const cached = simpleMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95, metalness: 0 });
  simpleMaterials.set(key, material);
  return material;
}

let leafMaterial: THREE.MeshStandardMaterial | null = null;

function leafGreen(): THREE.MeshStandardMaterial {
  if (!leafMaterial) {
    leafMaterial = new THREE.MeshStandardMaterial({
      color: '#456f50',
      roughness: 0.8,
      metalness: 0,
      envMapIntensity: 0.35,
    });
  }
  return leafMaterial;
}

let stageFloorMaterial: THREE.MeshStandardMaterial | null = null;

function stageFloor(): THREE.MeshStandardMaterial {
  if (!stageFloorMaterial) {
    stageFloorMaterial = new THREE.MeshStandardMaterial({
      color: '#b99b76',
      map: oakPlanks(),
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.4,
    });
  }
  return stageFloorMaterial;
}

let stageStoneMaterial: THREE.MeshStandardMaterial | null = null;

function stageStone(): THREE.MeshStandardMaterial {
  if (!stageStoneMaterial) {
    stageStoneMaterial = new THREE.MeshStandardMaterial({
      color: '#e6dfd3',
      roughness: 0.34,
      metalness: 0.02,
      envMapIntensity: 0.5,
    });
  }
  return stageStoneMaterial;
}

let microBackMaterial: THREE.MeshStandardMaterial | null = null;

function microBack(): THREE.MeshStandardMaterial {
  if (!microBackMaterial) {
    microBackMaterial = new THREE.MeshStandardMaterial({
      color: '#332c24',
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.3,
    });
  }
  return microBackMaterial;
}

/** The shared studio reflections for the stage, scaled to the active profile. */
export function StageEnvironment({
  enabled,
  intensity = 0.55,
}: {
  enabled: boolean;
  intensity?: number;
}) {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    if (!enabled) {
      scene.environment = null;
      return;
    }
    const environment = studioEnvironment();
    if (!environment) return;
    scene.environment = environment;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
    };
  }, [scene, enabled, intensity]);
  return null;
}

interface StageMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

interface BuiltStage {
  meshes: StageMesh[];
  leaves: THREE.InstancedMesh | null;
}

function buildClinicStage(accentHex: string): BuiltStage {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (
    material: THREE.Material,
    geometry: THREE.BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    const list = groups.get(material);
    if (list) list.push(geometry);
    else groups.set(material, [geometry]);
  };
  const box = (
    material: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(material, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  const cylinder = (
    material: THREE.Material,
    top: number,
    bottom: number,
    height: number,
    x: number,
    y: number,
    z: number,
    segments = 12,
    open = false,
  ) => add(material, new THREE.CylinderGeometry(top, bottom, height, segments, 1, open), x, y, z);
  const plane = (
    material: THREE.Material,
    geometry: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(material, geometry, x, y, z, rx, ry, rz);

  const wall = plasterSurface('#c4b7a3');
  const sideWall = microcementSurface('#999384');
  const wainscot = microcementSurface('#8f897b');
  const wood = darkWood();
  const walnut = walnutSurface();
  const bronze = bronzeSurface();
  const dark = darkBronze();
  const floor = stageFloor();
  const stone = stageStone();
  const rug = rugFor('#494b40');
  const sky = skyView();
  const shadow = softShadow();
  const curtain = linen();
  const linenWarm = litSurface('#f4dfb8', 0.95);
  const linenWarmBack = litSurface('#f4dfb8', 0.55);
  const shadeWarm = litSurface('#f6e2ba', 0.95);
  const shadeWarmBack = litSurface('#f6e2ba', 0.6);
  const stripArt = artFor('#8d9982');

  // --- Room shell -----------------------------------------------------------
  plane(floor, metricPlane(8, 7, 2.4, 0, -0.4), 0, 0, -0.4, -Math.PI / 2);
  plane(wall, tiledPlane(7.6, 2.35, 1.2), 0, 2.2, -2.35);
  plane(wainscot, tiledPlane(7.6, 1.05, 1.4), 0, 0.525, -2.33);
  plane(sideWall, tiledPlane(5.6, 3.4, 1.2), -2.5, 1.7, -0.35, 0, Math.PI / 2);
  plane(sideWall, tiledPlane(5.6, 3.4, 1.2), 2.5, 1.7, -0.35, 0, -Math.PI / 2);
  plane(plasterSurface('#e7e0d2'), tiledPlane(8, 6, 1.5), 0, 3.38, -0.35, Math.PI / 2);
  box(wood, 7.6, 0.12, 0.07, 0, 0.06, -2.3);
  box(wood, 7.6, 0.06, 0.08, 0, 1.075, -2.29);
  box(bronze, 7.6, 0.018, 0.03, 0, 1.11, -2.285);
  plane(rug, metricPlane(3.6, 2.6, 1.25, 0, -0.65), 0, 0.012, -0.65, -Math.PI / 2);
  if (shadow) {
    plane(shadow, new THREE.PlaneGeometry(1.55, 1.3), 0, 0.03, 0, -Math.PI / 2);
  }

  // --- Window and shelf -----------------------------------------------------
  plane(sky, new THREE.PlaneGeometry(0.86, 1.35), -0.98, 1.95, -2.38);
  for (const x of [-1.45, -0.51]) box(wood, 0.075, 1.5, 0.16, x, 1.95, -2.31);
  for (const y of [1.23, 2.67]) box(wood, 1.02, 0.075, 0.16, -0.98, y, -2.31);
  box(wood, 0.045, 1.36, 0.06, -0.98, 1.95, -2.29);
  box(wood, 0.86, 0.04, 0.06, -0.98, 2.01, -2.29);
  box(stone, 1.16, 0.055, 0.26, -0.98, 1.18, -2.19);
  box(bronze, 1.32, 0.03, 0.03, -0.98, 2.77, -2.2);
  for (const x of [-1.37, -0.59]) box(curtain, 0.17, 1.66, 0.03, x, 1.95, -2.18);
  // Floating shelf under the window: books, ceramic vases and trailing leaves.
  box(walnut, 0.9, 0.035, 0.2, -0.96, 1.03, -2.22);
  for (const x of [-1.32, -0.6]) box(bronze, 0.014, 0.11, 0.16, x, 0.96, -2.22);
  const books: Array<[number, number, number, string, number]> = [
    [-0.32, 0.045, 0.23, '#6b6454', 0.05],
    [-0.26, 0.04, 0.2, '#8a7a60', 0],
    [-0.2, 0.052, 0.24, '#56614f', -0.04],
  ];
  for (const [dx, w, h, color, lean] of books) {
    box(stageFabric(color), w, h, 0.15, -0.96 + dx, 1.05 + h / 2, -2.22, 0, 0, lean);
  }
  cylinder(stageCeramic(accentHex), 0.045, 0.065, 0.18, -0.92, 1.14, -2.21, 12);
  cylinder(stageCeramic('#d9cfbc'), 0.07, 0.055, 0.1, -0.74, 1.09, -2.18, 12);
  const trail: Array<[number, number, number, number, number, number, number]> = [
    [-0.76, 0.99, -2.1, 0.3, 0, -0.4, 0],
    [-0.69, 0.91, -2.11, 0.3, 0, 0.5, 1],
    [-0.77, 0.83, -2.1, 0.3, 0, -0.4, 2],
    [-0.68, 0.75, -2.12, 0.3, 0, 0.5, 3],
  ];
  for (const [x, y, z, rx, ry, rz] of trail) {
    const leaf = new THREE.SphereGeometry(0.085, 6, 4);
    leaf.scale(0.35, 1, 0.14);
    add(leafGreen(), leaf, x, y, z, rx, ry, rz);
  }

  // --- Slat feature, artwork, console --------------------------------------
  box(microBack(), 1.12, 2.64, 0.05, 1.3, 1.42, -2.32);
  for (let index = 0; index < 8; index += 1) {
    box(walnut, 0.058, 2.6, 0.055, 1.3 - 0.455 + index * 0.13, 1.42, -2.27);
  }
  box(litSurface('#ffe1b2', 0.8), 0.016, 1.52, 0.02, 0.64, 1.6, -2.3);
  plane(stripArt, new THREE.PlaneGeometry(0.62, 0.78), 1.29, 2.06, -2.2);
  for (const [x, y, w, h] of [
    [1.29, 2.49, 0.68, 0.035],
    [1.29, 1.63, 0.68, 0.035],
    [0.97, 2.06, 0.035, 0.82],
    [1.61, 2.06, 0.035, 0.82],
  ]) {
    box(bronze, w, h, 0.03, x, y, -2.19);
  }
  box(walnut, 1.3, 0.5, 0.4, 1.38, 0.78, -2.04);
  box(stone, 1.36, 0.045, 0.45, 1.38, 1.05, -2.04);
  box(walnut, 1.1, 0.06, 0.36, 1.38, 0.52, -2.04);
  for (const x of [0.82, 1.94]) box(bronze, 0.04, 0.5, 0.36, x, 0.25, -2.04);
  cylinder(stageCeramic('#e3d9c5'), 0.09, 0.11, 0.045, 0.94, 1.17, -2.04, 12);
  cylinder(stageCeramic('#ccb894'), 0.06, 0.055, 0.06, 0.94, 1.205, -2.04, 12);
  box(stageFabric('#6c7460'), 0.26, 0.1, 0.2, 1.24, 1.16, -2.02);
  box(stageFabric('#8a7a60'), 0.22, 0.05, 0.17, 1.24, 1.23, -2.02);
  // Console vase with dry twigs.
  cylinder(stageCeramic(accentHex), 0.065, 0.095, 0.26, 1.42, 1.2, -1.93, 12);
  for (const turn of [-0.16, 0, 0.14]) {
    cylinder(dark, 0.004, 0.006, 0.42, 1.42 + turn * 0.18, 1.49, -1.93, 5);
  }
  // Table lamp on the console.
  for (const [top, bottom, height, y, material] of [
    [0.085, 0.105, 0.03, 1.085, dark],
    [0.011, 0.015, 0.34, 1.26, dark],
    [0.12, 0.18, 0.23, 1.52, shadeWarm],
    [0.12, 0.18, 0.23, 1.52, shadeWarmBack],
    [0.12, 0.12, 0.012, 1.64, bronze],
  ] as Array<[number, number, number, number, THREE.Material]>) {
    add(material, new THREE.CylinderGeometry(top, bottom, height, 12), 0.98, y, -1.98);
  }
  plane(wallWash('#ffdfae', 0.28), new THREE.CircleGeometry(0.44, 24), 0.98, 1.075, -1.98, -Math.PI / 2);
  if (shadow) plane(shadow, new THREE.PlaneGeometry(1.65, 0.8), 1.4, 0.03, -1.98, -Math.PI / 2);

  // --- Floor lamp, plant, pendant ------------------------------------------
  cylinder(dark, 0.19, 0.22, 0.04, -1.08, 0.02, -1.45, 16);
  cylinder(dark, 0.015, 0.02, 1.56, -1.08, 0.82, -1.45, 8);
  add(linenWarm, new THREE.CylinderGeometry(0.15, 0.22, 0.28, 16, 1, true), -1.08, 1.63, -1.45);
  add(linenWarmBack, new THREE.CylinderGeometry(0.15, 0.22, 0.28, 16, 1, true), -1.08, 1.63, -1.45, Math.PI);
  cylinder(bronze, 0.155, 0.155, 0.012, -1.08, 1.77, -1.45, 16);
  if (shadow) plane(shadow, new THREE.PlaneGeometry(0.9, 0.9), -1.08, 0.028, -1.45, -Math.PI / 2);

  // Plant: ceramic pot, three stems and one instanced cloud of leaves.
  cylinder(stageCeramic('#d8cfbc'), 0.16, 0.12, 0.44, -1.92, 0.22, -1.35, 12);
  cylinder(stageCeramic('#3c332a'), 0.15, 0.15, 0.02, -1.92, 0.44, -1.35, 12);
  for (let index = 0; index < 3; index += 1) {
    const angle = index * 2.1;
    cylinder(
      dark,
      0.009,
      0.014,
      1.05,
      -1.92 + Math.cos(angle) * 0.05,
      0.98,
      -1.35 + Math.sin(angle) * 0.05,
      6,
    );
  }
  if (shadow) plane(shadow, new THREE.PlaneGeometry(0.95, 0.9), -1.92, 0.028, -1.35, -Math.PI / 2);

  // Slim pendant line over the room for the full-body view.
  box(litSurface('#ffe8c2', 0.75), 1.4, 0.025, 0.04, 0.2, 2.9, -0.7);
  box(bronze, 1.4, 0.02, 0.05, 0.2, 3.15, -0.7);

  const meshes: StageMesh[] = [];
  for (const [material, parts] of groups) {
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (geometry) meshes.push({ geometry, material });
  }

  let leaves: THREE.InstancedMesh | null = null;
  const leafGeometry = new THREE.SphereGeometry(0.095, 6, 4);
  leaves = new THREE.InstancedMesh(leafGeometry, leafGreen(), 14);
  const dummy = new THREE.Object3D();
  for (let index = 0; index < 14; index += 1) {
    const angle = (index / 14) * Math.PI * 2 + index * 0.63;
    const height = 1.02 + (index % 5) * 0.17;
    const reach = (0.1 + (index % 4) * 0.06) * 1.4;
    dummy.position.set(
      -1.92 + Math.cos(angle) * reach,
      height,
      -1.35 + Math.sin(angle) * reach,
    );
    dummy.rotation.set(Math.sin(angle) * 0.55, angle, Math.cos(angle) * 0.5 + 0.35);
    dummy.scale.set(0.28 + (index % 2) * 0.06, 1.15 + (index % 3) * 0.22, 0.06);
    dummy.updateMatrix();
    leaves.setMatrixAt(index, dummy.matrix);
  }
  leaves.instanceMatrix.needsUpdate = true;

  return { meshes, leaves };
}

export function ClinicStage({ accentHex }: { accentHex: string }) {
  const stage = useMemo(() => buildClinicStage(accentHex), [accentHex]);
  useEffect(
    () => () => {
      for (const mesh of stage.meshes) mesh.geometry.dispose();
      stage.leaves?.geometry.dispose();
    },
    [stage],
  );
  return (
    <group>
      {stage.meshes.map((mesh, index) => (
        <mesh key={index} geometry={mesh.geometry} material={mesh.material} />
      ))}
      {stage.leaves && <primitive object={stage.leaves} />}
    </group>
  );
}
