import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LocaleCode } from '../../types/mindsync';
import { QUALITY_SETTINGS, QualityProfile } from '../quality';
import { QualityWatcher, RenderScaleSync } from '../QualitySync';
import {
  loadPsychologistAsset,
  releasePsychologistAsset,
  retainPsychologistAsset,
  subscribePsychologistUpgrade,
  type PsychologistAsset,
} from '../avatar/psychologist';
import { ClinicAudio } from './clinicAudio';
import { ClinicHud } from './ClinicHud';
import { ClinicPlayer } from './clinicPlayer';
import {
  consumeClinicCompile,
  consumeClinicShadowRefresh,
  requestClinicCompile,
  requestClinicShadowRefresh,
} from './clinicPerf';
import { createClinicWorld, roomsToMount, viewPoseForRoom, type ClinicPose } from './clinicWorld';
import { PlayerRig, type PlayerStatus } from './PlayerRig';
import { RoomDoor } from './RoomDoor';
import { DetailLod, RoomPortal, StaticBatch } from './StaticBatch';
import { seatApproachPose, VISITOR_SEATS } from './visitorSeats';
import { useClinicInput, type StickVisual } from './useClinicInput';

const keepProfile = () => {};
import {
  artFor,
  bronzeSurface,
  darkWood,
  finishWarmupSteps,
  lightPool,
  metricPlane,
  oakFloor,
  plasterSurface,
  runnerFloor,
  setFinishQuality,
  signFaceGeometry,
  signFaceMaterial,
  skyView,
  softShadow,
  studioEnvironment,
  timberCeiling,
  tiledPlane,
  travertineSurface,
  walnutSurface,
  welcomePanel,
  windowGlass,
} from './finishes';
import { PleatedCurtain } from './furniture';
import { RoomInterior, type Frame } from './interiors';
import {
  CLINIC_FAR,
  CLINIC_NEAR,
  CORRIDOR_HALF,
  OUTER_X,
  ROOM_DEPTH,
  ROOMS,
  ROOMS_NEAR,
  RoomDefinition,
  WALL_H,
  roomCenterZ,
  roomSide,
  roomSlot,
} from './roomsData';

/*
 * One building, one corridor: four rooms on each side, a lobby at the entrance
 * and a wall at the far end. Every room opens onto the corridor with a glass
 * door and a window, so the corridor sees the room's own furniture and light.
 *
 * The corridor is dressed like a premium wellness clinic: an oak floor with a
 * walnut inlay, a walnut slat ceiling with its light lines, travertine lower
 * walls, a projected blade and a backlit plaque over every door, a lit niche, a
 * framed work of art and a planter beside it. The geometry of the building,
 * its doors and its walking path are the ones they always were.
 */

const FLOOR_HEX = '#1d2722';
const WALL_HEX = '#8d8475';
const PLASTER_HEX = '#c4baa6';
const CEILING_HEX = '#e3d9c5';
const WOOD_HEX = '#8b6a45';
const DARK_WOOD_HEX = '#4a3727';
const METAL_HEX = '#91805f';
const CHAMPAGNE_HEX = '#ceb794';
const SAND_HEX = '#cbbfa8';
const GLASS_HEX = '#cfe6ff';
const BOOK_HEXES = ['#8a6a58', '#5a6f78', '#7b7350', '#5c6b57', '#6d5d72', '#8a7a56'];

type Vec3 = [number, number, number];
type Pair = [number, number];

interface Look {
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

const paints = new Map<string, THREE.MeshStandardMaterial>();

/** One material per appearance: hundreds of meshes stay a handful of shaders. */
function shaded(look: Look): THREE.MeshStandardMaterial {
  const { color, roughness = 0.88, metalness = 0, emissive, emissiveIntensity = 1 } = look;
  const key = `${color}|${roughness}|${metalness}|${emissive ?? ''}|${emissiveIntensity}`;
  let material = paints.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    if (emissive) {
      material.emissive.set(emissive);
      material.emissiveIntensity = emissiveIntensity;
    }
    paints.set(key, material);
  }
  return material;
}

interface Part {
  look: Look;
  position?: Vec3;
  rotation?: Vec3;
}

function Box({ size, position = [0, 0, 0], rotation, look }: Part & { size: Vec3 }) {
  return (
    <mesh position={position} rotation={rotation} material={shaded(look)} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

/** A box in a shared finish material, for walls and joinery that must not read as flat paint. */
function BoxMat({
  size,
  position = [0, 0, 0],
  rotation,
  material,
  castShadow = true,
  receiveShadow = true,
}: {
  size: Vec3;
  position?: Vec3;
  rotation?: Vec3;
  material: THREE.Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  return (
    <mesh position={position} rotation={rotation} material={material} castShadow={castShadow} receiveShadow={receiveShadow}>
      <boxGeometry args={size} />
    </mesh>
  );
}

function Cylinder({
  radius,
  height,
  segments = 20,
  position = [0, 0, 0],
  rotation,
  look,
}: Part & { radius: number; height: number; segments?: number }) {
  return (
    <mesh position={position} rotation={rotation} material={shaded(look)} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, height, segments]} />
    </mesh>
  );
}

function Ball({ radius, position = [0, 0, 0], look }: Part & { radius: number }) {
  return (
    <mesh position={position} material={shaded(look)} castShadow>
      <sphereGeometry args={[radius, 20, 16]} />
    </mesh>
  );
}

function Capsule({
  radius,
  length,
  position = [0, 0, 0],
  rotation,
  look,
}: Part & { radius: number; length: number }) {
  return (
    <mesh position={position} rotation={rotation} material={shaded(look)} castShadow>
      <capsuleGeometry args={[radius, length, 6, 14]} />
    </mesh>
  );
}

function Ring({
  radius,
  tube,
  arc = Math.PI * 2,
  position = [0, 0, 0],
  rotation,
  look,
}: Part & { radius: number; tube: number; arc?: number }) {
  return (
    <mesh position={position} rotation={rotation} material={shaded(look)} castShadow>
      <torusGeometry args={[radius, tube, 10, 30, arc]} />
    </mesh>
  );
}

/** A tapered leg or pedestal: the real profile of turned and milled timber. */
function Taper({
  radius,
  height,
  position = [0, 0, 0],
  rotation,
  look,
}: Part & { radius: number; height: number }) {
  return (
    <mesh position={position} rotation={rotation} material={shaded(look)} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius * 1.7, height, 12]} />
    </mesh>
  );
}

/** A horizontal surface: a floor when it faces up, a ceiling when it faces down. */
function Slab({
  size,
  position,
  look,
  down = false,
}: {
  size: Pair;
  position: Vec3;
  look: Look;
  down?: boolean;
}) {
  return (
    <mesh position={position} rotation={[down ? Math.PI / 2 : -Math.PI / 2, 0, 0]} material={shaded(look)}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/**
 * A plane whose texture keeps its real scale, whatever the plane's size.
 * With `metres`, the tile is measured from the building's own axes, so the
 * entrance, the lobby and the corridor share one continuous floor instead of
 * each plane restarting the pattern at its own corner.
 */
function Surfaced({
  size,
  position,
  rotation = [-Math.PI / 2, 0, 0],
  tile = 2.4,
  material,
  metres,
}: {
  size: Pair;
  position: Vec3;
  rotation?: Vec3;
  tile?: number;
  material: THREE.Material;
  metres?: { tile: number; alongZ?: boolean };
}) {
  const geometry = useMemo(
    () =>
      metres
        ? metricPlane(size[0], size[1], metres.tile, position[0], position[2], metres.alongZ)
        : tiledPlane(size[0], size[1], tile),
    [size[0], size[1], tile, metres?.tile, metres?.alongZ, position[0], position[2]],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} position={position} rotation={rotation} receiveShadow />;
}

/** A pane of glass; the corridor looks through it into the room behind. */
function Pane({
  size,
  position,
  rotation,
  opacity = 0.12,
}: {
  size: Pair;
  position: Vec3;
  rotation?: Vec3;
  opacity?: number;
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      {/* Unlit glass: no specular glare, so the room behind it stays readable. */}
      <meshBasicMaterial color={GLASS_HEX} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/** Daylight behind a window: sky, horizon and distant trees, not a flat panel. */
function Daylight({ size, position, rotation }: { size: Pair; position: Vec3; rotation?: Vec3 }) {
  return (
    <mesh position={position} rotation={rotation} material={skyView()}>
      <planeGeometry args={size} />
    </mesh>
  );
}

/** Bundles several small static parts of one material into a single draw call. */
function mergePositioned(parts: Array<{ geometry: THREE.BufferGeometry; position: Vec3 }>): THREE.BufferGeometry | null {
  const transformed = parts.map(({ geometry, position }) => {
    const next = geometry.toNonIndexed();
    geometry.dispose();
    next.translate(position[0], position[1], position[2]);
    return next;
  });
  const merged = mergeGeometries(transformed, false);
  for (const geometry of transformed) geometry.dispose();
  return merged;
}

/* ------------------------------------------------------------------ furniture */

/** A soft pool of contact shadow under a piece of furniture. */
function Pool({ at, size }: { at: Pair; size: Pair }) {
  const material = softShadow();
  if (!material) return null;
  return (
    <mesh position={[at[0], 0.034, at[1]]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <planeGeometry args={size} />
    </mesh>
  );
}

function Armchair({ at, facing, color = '#46584e' }: { at: Pair; facing: number; color?: string }) {
  const frame = { color: '#3a2c20', roughness: 0.5 };
  const upholstery = { color, roughness: 0.95 };
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Pool at={[0, 0]} size={[1.8, 1.8]} />
      {/* A low oak frame on four tapered legs, under a rounded upholstered body. */}
      <Box size={[0.9, 0.1, 0.88]} position={[0, 0.31, 0]} look={frame} />
      {[[-0.36, -0.34], [0.36, -0.34], [-0.36, 0.34], [0.36, 0.34]].map(([x, z]) => (
        <Taper key={`${x}-${z}`} radius={0.024} height={0.26} position={[x, 0.13, z]} look={frame} />
      ))}
      <Box size={[0.8, 0.14, 0.8]} position={[0, 0.44, 0.02]} look={upholstery} />
      <Capsule radius={0.07} length={0.7} rotation={[0, 0, Math.PI / 2]} position={[0, 0.47, 0.4]} look={upholstery} />
      <Box size={[0.8, 0.46, 0.16]} position={[0, 0.66, -0.35]} rotation={[-0.12, 0, 0]} look={upholstery} />
      <Capsule radius={0.09} length={0.7} rotation={[0, 0, Math.PI / 2]} position={[0, 0.9, -0.39]} look={upholstery} />
      {[-0.42, 0.42].map((x) => (
        <group key={`arm-${x}`}>
          <Box size={[0.1, 0.28, 0.82]} position={[x, 0.58, 0]} look={upholstery} />
          <Capsule radius={0.05} length={0.74} rotation={[Math.PI / 2, 0, 0]} position={[x, 0.73, 0]} look={upholstery} />
        </group>
      ))}
    </group>
  );
}

function Chair({ at, facing, color = '#4d5f53' }: { at: Pair; facing: number; color?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Pool at={[0, 0]} size={[1.1, 1.1]} />
      <Box size={[0.46, 0.07, 0.46]} position={[0, 0.43, 0]} look={{ color: DARK_WOOD_HEX, roughness: 0.5 }} />
      <Box size={[0.44, 0.05, 0.44]} position={[0, 0.48, 0]} look={{ color, roughness: 0.95 }} />
      <Box size={[0.44, 0.5, 0.06]} position={[0, 0.72, -0.21]} rotation={[-0.08, 0, 0]} look={{ color, roughness: 0.95 }} />
      <Capsule radius={0.03} length={0.4} rotation={[0, 0, Math.PI / 2]} position={[0, 0.96, -0.23]} look={{ color, roughness: 0.95 }} />
      {[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => (
        <Taper key={`${x}-${z}`} radius={0.018} height={0.42} position={[x, 0.21, z]} look={{ color: DARK_WOOD_HEX, roughness: 0.5 }} />
      ))}
    </group>
  );
}

function Stool({ at, color = '#b08d4a' }: { at: Pair; color?: string }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Cylinder radius={0.26} height={0.1} position={[0, 0.4, 0]} look={{ color }} />
      {[[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].map(([x, z]) => (
        <Box key={`${x}-${z}`} size={[0.05, 0.36, 0.05]} position={[x, 0.19, z]} look={{ color: DARK_WOOD_HEX }} />
      ))}
    </group>
  );
}

function Sofa({ at, facing, color = '#5b604f' }: { at: Pair; facing: number; color?: string }) {
  const upholstery = { color, roughness: 0.95 };
  const frame = { color: DARK_WOOD_HEX, roughness: 0.5 };
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Pool at={[0, 0]} size={[3.4, 1.8]} />
      <Box size={[2.3, 0.12, 0.95]} position={[0, 0.24, 0]} look={frame} />
      {[[-1.04, -0.34], [1.04, -0.34], [-1.04, 0.34], [1.04, 0.34]].map(([x, z]) => (
        <Taper key={`${x}-${z}`} radius={0.026} height={0.2} position={[x, 0.1, z]} look={frame} />
      ))}
      {[-0.72, 0, 0.72].map((x) => (
        <Box key={`seat-${x}`} size={[0.68, 0.15, 0.8]} position={[x, 0.42, 0.02]} look={upholstery} />
      ))}
      {[-0.72, 0, 0.72].map((x) => (
        <Box key={`back-${x}`} size={[0.68, 0.44, 0.16]} position={[x, 0.66, -0.36]} rotation={[-0.1, 0, 0]} look={upholstery} />
      ))}
      {[-1.07, 1.07].map((x) => (
        <group key={`sofa-arm-${x}`}>
          <Box size={[0.16, 0.34, 0.95]} position={[x, 0.5, 0]} look={upholstery} />
          <Capsule radius={0.06} length={0.82} rotation={[Math.PI / 2, 0, 0]} position={[x, 0.69, 0]} look={upholstery} />
        </group>
      ))}
    </group>
  );
}

function RoundTable({
  at,
  radius = 0.62,
  height = 0.5,
  topHex = WOOD_HEX,
}: {
  at: Pair;
  radius?: number;
  height?: number;
  topHex?: string;
}) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Pool at={[0, 0]} size={[radius * 3, radius * 3]} />
      <Cylinder radius={radius} height={0.06} position={[0, height, 0]} look={{ color: topHex }} />
      <Cylinder radius={Math.max(0.08, radius - 0.04)} height={0.03} position={[0, height - 0.045, 0]} look={{ color: DARK_WOOD_HEX }} />
      <Taper radius={0.075} height={height - 0.06} position={[0, (height - 0.06) / 2 + 0.03, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.4 }} />
      <Cylinder radius={0.28} height={0.04} position={[0, 0.02, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.45 }} />
    </group>
  );
}

function CoffeeTable({ at }: { at: Pair }) {
  const frame = { color: DARK_WOOD_HEX, roughness: 0.5 };
  return (
    <group position={[at[0], 0, at[1]]}>
      <Pool at={[0, 0]} size={[2.4, 1.5]} />
      <Box size={[1.7, 0.07, 0.95]} position={[0, 0.42, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[1.6, 0.03, 0.85]} position={[0, 0.37, 0]} look={frame} />
      <Box size={[1.4, 0.04, 0.7]} position={[0, 0.16, 0]} look={frame} />
      {[[-0.75, -0.38], [0.75, -0.38], [-0.75, 0.38], [0.75, 0.38]].map(([x, z]) => (
        <Taper key={`${x}-${z}`} radius={0.026} height={0.38} position={[x, 0.19, z]} look={frame} />
      ))}
      <Ball radius={0.08} position={[0.42, 0.5, 0.12]} look={{ color: SAND_HEX, roughness: 0.6 }} />
      <Cylinder radius={0.13} height={0.12} position={[-0.45, 0.52, 0.05]} look={{ color: '#7d8f76', roughness: 0.8 }} />
    </group>
  );
}

function SideTable({ at }: { at: Pair }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Pool at={[0, 0]} size={[1.2, 1.2]} />
      <Cylinder radius={0.28} height={0.05} position={[0, 0.5, 0]} look={{ color: WOOD_HEX }} />
      <Taper radius={0.05} height={0.48} position={[0, 0.25, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.4 }} />
      <Cylinder radius={0.22} height={0.03} position={[0, 0.02, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.45 }} />
      <Cylinder radius={0.09} height={0.14} position={[0, 0.6, 0]} look={{ color: '#8d9a86', roughness: 0.8 }} />
    </group>
  );
}

function Desk({ at, facing }: { at: Pair; facing: number }) {
  const frame = { color: DARK_WOOD_HEX, roughness: 0.5 };
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Pool at={[0, 0]} size={[2.8, 1.6]} />
      <Box size={[2.2, 0.07, 0.9]} position={[0, 0.76, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[2.16, 0.03, 0.86]} position={[0, 0.71, 0]} look={frame} />
      {[-1.02, 1.02].map((x) => (
        <Box key={`desk-panel-${x}`} size={[0.07, 0.66, 0.84]} position={[x, 0.37, 0]} look={frame} />
      ))}
      <Box size={[1.9, 0.5, 0.05]} position={[0, 0.45, -0.4]} look={frame} />
      <Box size={[1.0, 0.2, 0.06]} position={[0.45, 0.6, 0.43]} look={{ color: '#5b5244', roughness: 0.55 }} />
      {[0.18, 0.72].map((x) => (
        <Box key={`pull-${x}`} size={[0.22, 0.02, 0.03]} position={[x, 0.6, 0.47]} look={{ color: CHAMPAGNE_HEX, metalness: 0.6, roughness: 0.3 }} />
      ))}
      <Cylinder radius={0.04} height={0.02} position={[-0.82, 0.79, -0.3]} look={{ color: '#20272a', roughness: 0.4 }} />
      <Box size={[0.5, 0.62, 0.72]} position={[0.72, 0.4, 0.02]} look={{ color: '#5b5244', roughness: 0.6 }} />
    </group>
  );
}

function Monitor({ at, side }: { at: Pair; side: -1 | 1 }) {
  const lean = -side * 0.1;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Box size={[0.34, 0.05, 0.2]} position={[lean, 0.81, 0]} look={{ color: '#262e2c' }} />
      <Box size={[0.06, 0.24, 0.08]} position={[lean, 0.95, 0]} look={{ color: '#262e2c' }} />
      <Box size={[0.05, 0.44, 0.68]} position={[lean, 1.22, 0]} look={{ color: '#1d2523' }} />
      <Box
        size={[0.02, 0.34, 0.56]}
        position={[lean - side * 0.04, 1.22, 0]}
        look={{ color: '#9fd8ce', emissive: '#3f8a7c', emissiveIntensity: 0.9 }}
      />
      <Box size={[0.22, 0.03, 0.34]} position={[-side * 0.36, 0.79, 0]} look={{ color: '#3c4642' }} />
    </group>
  );
}

function Bookcase({
  at,
  facing,
  width = 1.6,
  height = 2.05,
}: {
  at: Pair;
  facing: number;
  width?: number;
  height?: number;
}) {
  const rows = [0.4, 0.92, 1.44];
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[0.08, height, 0.42]} position={[-width / 2, height / 2, 0]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.08, height, 0.42]} position={[width / 2, height / 2, 0]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[width, height, 0.04]} position={[0, height / 2, -0.19]} look={{ color: '#1f2724' }} />
      {rows.map((y, row) => (
        <Box key={`shelf-${row}`} size={[width, 0.06, 0.42]} position={[0, y, 0]} look={{ color: WOOD_HEX }} />
      ))}
      {rows.map((y, row) =>
        [0, 1, 2].map((book) => (
          <Box
            key={`book-${row}-${book}`}
            size={[0.1, 0.26 + ((row + book) % 3) * 0.04, 0.26]}
            position={[-width / 2 + 0.28 + book * 0.26, y + 0.18, 0.03]}
            look={{ color: BOOK_HEXES[(row * 3 + book) % BOOK_HEXES.length] }}
          />
        )),
      )}
    </group>
  );
}

function Plant({ at, scale = 1, leaf = '#5d8f63' }: { at: Pair; scale?: number; leaf?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={scale}>
      <Cylinder radius={0.22} height={0.38} position={[0, 0.19, 0]} look={{ color: '#5b4a3a' }} />
      <Cylinder radius={0.035} height={0.5} position={[0, 0.58, 0]} look={{ color: '#4b3c2a' }} />
      <Ball radius={0.34} position={[0, 1.04, 0]} look={{ color: leaf }} />
      <Ball radius={0.22} position={[0.2, 1.28, 0.12]} look={{ color: leaf }} />
      <Ball radius={0.18} position={[-0.18, 1.2, -0.14]} look={{ color: leaf }} />
    </group>
  );
}

/** A tall sculptural planter: the biophilic rhythm of the corridor. */
function Planter({ at, scale = 1, leaf = '#7f9782' }: { at: Pair; scale?: number; leaf?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={scale}>
      <Pool at={[0, 0]} size={[1.9, 1.9]} />
      <Cylinder radius={0.38} height={0.58} segments={26} position={[0, 0.29, 0]} look={{ color: '#b8ab95', roughness: 0.52 }} />
      <Cylinder radius={0.4} height={0.03} segments={26} position={[0, 0.585, 0]} look={{ color: CHAMPAGNE_HEX, metalness: 0.55, roughness: 0.35 }} />
      <Cylinder radius={0.34} height={0.04} segments={26} position={[0, 0.6, 0]} look={{ color: '#2f2a22', roughness: 1 }} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
        const angle = (index / 8) * Math.PI * 2;
        return (
          <Box
            key={`rib-${index}`}
            size={[0.035, 0.5, 0.05]}
            position={[Math.cos(angle) * 0.375, 0.3, Math.sin(angle) * 0.375]}
            rotation={[0, -angle, 0]}
            look={{ color: '#c8bca6', roughness: 0.5 }}
          />
        );
      })}
      <Cylinder radius={0.03} height={0.9} position={[0, 1.04, 0]} look={{ color: '#4c3c2a' }} />
      <Ball radius={0.3} position={[0.06, 1.52, 0.04]} look={{ color: leaf }} />
      <Ball radius={0.22} position={[-0.16, 1.74, -0.1]} look={{ color: '#8ea78f' }} />
      <Ball radius={0.16} position={[0.18, 1.86, 0.1]} look={{ color: leaf }} />
      <Ball radius={0.12} position={[-0.05, 1.96, 0.14]} look={{ color: '#9cb49c' }} />
    </group>
  );
}

function Rug({ at, size, color }: { at: Pair; size: Pair; color: string }) {
  return <Box size={[size[0], 0.02, size[1]]} position={[at[0], 0.02, at[1]]} look={{ color, roughness: 1 }} />;
}

function FloorLamp({ at, color }: { at: Pair; color: string }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Cylinder radius={0.22} height={0.05} position={[0, 0.03, 0]} look={{ color: METAL_HEX, metalness: 0.6, roughness: 0.4 }} />
      <Cylinder radius={0.025} height={1.42} position={[0, 0.73, 0]} look={{ color: METAL_HEX, metalness: 0.6, roughness: 0.4 }} />
      <Cylinder radius={0.24} height={0.3} segments={18} position={[0, 1.56, 0]} look={{ color, emissive: color, emissiveIntensity: 1 }} />
    </group>
  );
}

function Cushion({ at, color, scale = 1 }: { at: Pair; color: string; scale?: number }) {
  return (
    <Cylinder
      radius={0.5 * scale}
      height={0.2 * scale}
      segments={22}
      position={[at[0], 0.1 * scale, at[1]]}
      look={{ color, roughness: 0.98 }}
    />
  );
}

function Mat({ at, color }: { at: Pair; color: string }) {
  return <Box size={[0.9, 0.04, 2]} position={[at[0], 0.03, at[1]]} look={{ color, roughness: 1 }} />;
}

function FoldingScreen({ at, facing, color }: { at: Pair; facing: number; color: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      {[-0.72, 0, 0.72].map((offset, index) => (
        <Box
          key={offset}
          size={[0.72, 1.8, 0.06]}
          position={[offset, 0.9, index === 1 ? -0.08 : 0]}
          rotation={[0, index === 0 ? 0.32 : index === 2 ? -0.32 : 0, 0]}
          look={{ color }}
        />
      ))}
    </group>
  );
}

function Whiteboard({ at, facing, accent }: { at: Pair; facing: number; accent: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[2.4, 1.4, 0.06]} position={[0, 1.9, 0]} look={{ color: '#8d9a92' }} />
      <Box size={[2.24, 1.24, 0.02]} position={[0, 1.9, 0.05]} look={{ color: '#eef4f0' }} />
      <Box size={[0.9, 0.05, 0.02]} position={[-0.4, 2.16, 0.08]} look={{ color: accent }} />
      <Box size={[1.3, 0.05, 0.02]} position={[-0.2, 1.9, 0.08]} look={{ color: accent }} />
      <Box size={[0.7, 0.05, 0.02]} position={[0.2, 1.64, 0.08]} look={{ color: '#7c8a82' }} />
    </group>
  );
}

function WallClock({ at, side }: { at: Pair; side: -1 | 1 }) {
  return (
    <group position={[at[0], 2.35, at[1]]}>
      <Cylinder radius={0.28} height={0.05} rotation={[0, 0, Math.PI / 2]} look={{ color: '#e7ede8', roughness: 0.6 }} />
      <Box size={[0.03, 0.18, 0.02]} position={[-side * 0.03, 0.08, 0]} look={{ color: '#28312d' }} />
      <Box size={[0.13, 0.03, 0.02]} position={[-side * 0.09, 0, 0]} look={{ color: '#28312d' }} />
    </group>
  );
}

/** A framed print on the room's outer wall, in the room's own accent colour. */
function ArtPanel({ at, side, color, size }: { at: Vec3; side: -1 | 1; color: string; size: Pair }) {
  return (
    <mesh position={at} rotation={[0, (-side * Math.PI) / 2, 0]}>
      <planeGeometry args={size} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.5}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

/* ------------------------------------------------------- room architecture */

const GOLD = { color: CHAMPAGNE_HEX, metalness: 0.62, roughness: 0.32 };

/** Vertical timber battens over a dark felt backing, for acoustic comfort. */
function SlatWall({
  at,
  facing,
  width,
  height,
  color = DARK_WOOD_HEX,
}: {
  at: Pair;
  facing: number;
  width: number;
  height: number;
  color?: string;
}) {
  const count = Math.max(4, Math.round(width / 0.24));
  const pitch = width / count;
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[width, height, 0.04]} position={[0, height / 2, -0.02]} look={{ color: '#1c231e', roughness: 1 }} />
      {Array.from({ length: count }, (_, index) => (
        <Box
          key={`battens-${index}`}
          size={[Math.min(0.16, pitch * 0.72), height - 0.08, 0.06]}
          position={[-width / 2 + pitch / 2 + index * pitch, height / 2, 0.02]}
          look={{ color, roughness: 0.5 }}
        />
      ))}
    </group>
  );
}

/** A honed stone face with champagne reveals: the calm accent wall. */
function StonePanel({
  at,
  facing,
  size,
}: {
  at: Pair;
  facing: number;
  size: Pair;
}) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Surfaced
        size={size}
        position={[0, size[1] / 2, 0.01]}
        rotation={[0, 0, 0]}
        tile={1.2}
        material={travertineSurface()}
      />
      <Box size={[size[0] + 0.06, 0.03, 0.05]} position={[0, size[1] + 0.02, 0.02]} look={GOLD} />
      {[-0.5, 0.5].map((fraction) => (
        <Box
          key={`stone-reveal-${fraction}`}
          size={[0.026, size[1], 0.05]}
          position={[size[0] * fraction, size[1] / 2, 0.02]}
          look={GOLD}
        />
      ))}
    </group>
  );
}

/** A green wall: a grid of living foliage in a champagne frame. */
function GreenWall({
  at,
  facing,
  size,
}: {
  at: Pair;
  facing: number;
  size: Pair;
}) {
  const columns = 5;
  const rows = 4;
  const base = 0.5;
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box
        size={[size[0] + 0.08, size[1] + 0.12, 0.05]}
        position={[0, base + size[1] / 2, 0]}
        look={GOLD}
      />
      <Box
        size={[size[0], size[1], 0.04]}
        position={[0, base + size[1] / 2, 0.03]}
        look={{ color: '#33362b', roughness: 1 }}
      />
      {Array.from({ length: rows * columns }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const x = -size[0] / 2 + (size[0] / columns) * (column + 0.5);
        const y = base + (size[1] / rows) * (row + 0.5);
        return (
          <Ball
            key={`leaf-${index}`}
            radius={Math.min(0.11, size[0] / 26)}
            position={[x, y, 0.08]}
            look={{ color: row % 2 === 0 ? '#7d9b77' : '#8fa98a' }}
          />
        );
      })}
    </group>
  );
}

/** A large framed work with its own picture light. */
function ArtFrame({
  at,
  facing,
  size,
  accent,
  y = 2,
}: {
  at: Pair;
  facing: number;
  size: Pair;
  accent: string;
  y?: number;
}) {
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[size[0] + 0.1, size[1] + 0.1, 0.04]} position={[0, 0, 0]} look={GOLD} />
      <mesh position={[0, 0, 0.03]} material={artFor(accent)}>
        <planeGeometry args={[size[0], size[1]]} />
      </mesh>
      <Box
        size={[size[0] * 0.75, 0.02, 0.05]}
        position={[0, size[1] / 2 + 0.1, 0.04]}
        look={{ color: '#ffe9c8', emissive: '#ffe9c8', emissiveIntensity: 1 }}
      />
    </group>
  );
}

/** A timber batten ceiling, a recessed LED line and the cove at the outer wall. */
function WoodCeiling({
  into,
  zc,
  side,
  light,
}: {
  into: (distance: number) => number;
  zc: number;
  side: -1 | 1;
  light: string;
}) {
  return (
    <group>
      <Surfaced
        size={[2.8, ROOM_DEPTH - 1.2]}
        tile={0.9}
        position={[into(6.6), 3.31, zc]}
        rotation={[Math.PI / 2, 0, 0]}
        material={timberCeiling()}
      />
      <Box
        size={[0.04, 0.03, ROOM_DEPTH - 1.2]}
        position={[into(5.1), 3.26, zc]}
        look={{ color: light, emissive: light, emissiveIntensity: 0.7 }}
      />
      <Box
        size={[0.03, 0.03, ROOM_DEPTH - 1]}
        position={[side * (OUTER_X - 0.45), 3.24, zc]}
        look={{ color: light, emissive: light, emissiveIntensity: 0.6 }}
      />
    </group>
  );
}

/* -------------------------------------------------------------------- rooms */

function KidsInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  const play: Pair = [into(5.3), zc - 1.3];
  return (
    <group>
      {/* A soft play floor, a low drawing table and three child stools. */}
      <Rug at={play} size={[4.2, 3.6]} color="#3c4a3e" />
      <RoundTable at={play} radius={0.58} height={0.46} />
      {[-0.95, 0, 0.95].map((offset, index) => (
        <Stool
          key={`kid-stool-${index}`}
          at={[play[0] + offset * 0.75, play[1] + (index === 1 ? 1.0 : -0.25)]}
          color={index === 1 ? '#d9b96a' : '#c8a44e'}
        />
      ))}

      {/* The parents' and therapist's seats, set back by the corridor glass. */}
      <Armchair at={[into(2.7), zc - 2.2]} facing={facingOuter} color="#6f8574" />
      <Armchair at={[into(2.7), zc + 0.2]} facing={facingOuter} color="#6f8574" />
      <SideTable at={[into(2.6), zc - 1.0]} />

      {/* A reading nook on a small rug, with cushions on the floor. */}
      <Rug at={[into(6.4), zc + 2.3]} size={[2.4, 2.0]} color="#4a5a4a" />
      <Cushion at={[into(6.5), zc + 2.5]} color={accent} scale={0.9} />
      <Cushion at={[into(5.6), zc + 2.7]} color="#8fae8c" scale={0.8} />

      {/* Toy storage low under the window, picture books on the partition. */}
      <Bookcase at={[into(7.7), zc - 3.1]} facing={facingCorridor} width={1.8} height={1.0} />
      <Bookcase at={[into(4.2), zc - 4.05]} facing={0} width={1.7} height={1.9} />

      {/* The child's drawings, framed on the near partition. */}
      <ArtFrame at={[into(5.4), zc + 4.05]} facing={Math.PI} size={[1.2, 0.8]} accent="#e8b4c8" y={1.95} />
      <ArtFrame at={[into(3.4), zc + 4.05]} facing={Math.PI} size={[0.9, 0.7]} accent={accent} y={1.9} />

      <SlatWall at={[into(7.0), zc - 4.05]} facing={0} width={2.6} height={2.3} />
      <FloorLamp at={[into(2.6), zc + 3.4]} color="#ffe9c4" />
      <Plant at={[into(6.9), zc + 2.9]} scale={0.8} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function AssessmentInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(5.2), zc - 0.4]} size={[3.8, 4.4]} color="#2f3c40" />

      {/* The assessment workstation: desk, monitor, ergonomic chairs, task light. */}
      <Desk at={[into(6.4), zc - 0.4]} facing={facingCorridor} />
      <Monitor at={[into(6.5), zc - 0.4]} side={side} />
      <Chair at={[into(4.5), zc - 0.4]} facing={facingOuter} color="#41535b" />
      <Cylinder radius={0.02} height={1.34} position={[into(7.2), 1.45, zc - 1.9]} look={{ color: METAL_HEX, metalness: 0.6, roughness: 0.35 }} />
      <Cylinder radius={0.2} height={0.1} segments={18} position={[into(7.2), 2.12, zc - 1.9]} look={{ color: '#fff2d8', emissive: '#ffe9c2', emissiveIntensity: 1 }} />

      {/* Testing materials, kept in order on the desk. */}
      <Box size={[0.5, 0.07, 0.34]} position={[into(6.0), 0.84, zc + 0.2]} look={{ color: '#e7e2d6', roughness: 0.6 }} />
      <Box size={[0.44, 0.04, 0.3]} position={[into(6.0), 0.92, zc + 0.2]} look={{ color: '#d8d2c3', roughness: 0.6 }} />
      <Box size={[0.3, 0.2, 0.22]} position={[into(6.95), 1.15, zc + 0.3]} look={{ color: '#26302f' }} />

      {/* Storage with a long pull, and the professional library. */}
      <Box size={[0.9, 1.4, 0.6]} position={[into(7.6), 0.7, zc + 2.9]} look={{ color: '#5d6a68', roughness: 0.55 }} />
      <Box size={[0.05, 0.5, 0.05]} position={[into(7.12), 0.95, zc + 2.9]} look={GOLD} />
      <Bookcase at={[into(7.7), zc - 3.0]} facing={facingCorridor} width={1.6} height={2.0} />

      <SlatWall at={[into(5.2), zc - 4.05]} facing={0} width={3.4} height={2.4} />
      <ArtFrame at={[into(0.5), zc + 3.1]} facing={facingOuter} size={[1.2, 0.85]} accent={accent} y={2.0} />
      <Plant at={[into(2.6), zc + 3.5]} scale={0.85} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function PairChairsInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.6), zc + 0.2]} size={[4.4, 4.2]} color="#33413a" />

      {/* Two deep armchairs facing one another, with a low table between. */}
      <Armchair at={[into(4.6), zc - 1.7]} facing={0} color="#4f6a5b" />
      <Armchair at={[into(4.6), zc + 2.0]} facing={Math.PI} color="#4f6a5b" />
      <RoundTable at={[into(4.6), zc + 0.15]} radius={0.32} height={0.48} />

      {/* The professional desk by the outer wall, and the library behind it. */}
      <Desk at={[into(6.9), zc + 2.7]} facing={facingCorridor} />
      <Chair at={[into(5.7), zc + 2.7]} facing={facingOuter} color="#40584c" />
      <Bookcase at={[into(4.2), zc - 4.05]} facing={0} width={1.5} height={2.1} />

      <SlatWall at={[into(7.6), zc - 3.2]} facing={facingCorridor} width={2.0} height={2.5} />
      <ArtFrame at={[into(0.5), zc - 3.3]} facing={facingOuter} size={[1.2, 0.85]} accent={accent} y={1.95} />
      <FloorLamp at={[into(3.4), zc + 3.5]} color="#ffe6bb" />
      <Plant at={[into(2.6), zc + 3.4]} scale={0.85} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function FamilyInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(5.3), zc + 0.2]} size={[4.8, 4.8]} color="#3e342b" />

      {/* Three seats around the central table, for a real family conversation. */}
      <Sofa at={[into(5.4), zc - 3.25]} facing={0} color="#6a6553" />
      <Armchair at={[into(3.7), zc + 1.5]} facing={Math.PI} color="#6f6957" />
      <Armchair at={[into(6.9), zc + 1.5]} facing={Math.PI} color="#6f6957" />
      <CoffeeTable at={[into(5.3), zc + 0.1]} />
      <FloorLamp at={[into(7.3), zc + 2.4]} color="#ffdfb8" />

      {/* A second, quieter conversation corner by the corridor glass. */}
      <Armchair at={[into(2.1), zc + 2.9]} facing={facingOuter} color="#7a705c" />
      <Armchair at={[into(2.1), zc + 0.2]} facing={facingOuter} color="#7a705c" />
      <SideTable at={[into(2.1), zc + 1.55]} />

      {/* Acoustic timber either side of the window, and an abstract work. */}
      <SlatWall at={[into(7.7), zc + 3.2]} facing={facingCorridor} width={1.8} height={2.5} />
      <SlatWall at={[into(7.7), zc - 3.2]} facing={facingCorridor} width={1.8} height={2.5} />
      <ArtFrame at={[into(5.0), zc + 4.05]} facing={Math.PI} size={[1.5, 0.95]} accent={accent} y={2.0} />
      <Plant at={[into(7.2), zc - 3.6]} scale={0.95} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function RecoveryInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.8), zc]} size={[4.4, 4.6]} color="#33392c" />

      {/* Two comfortable seats for an honest, private conversation. */}
      <Armchair at={[into(4.8), zc - 1.9]} facing={0} color="#64735c" />
      <Armchair at={[into(4.8), zc + 2.0]} facing={Math.PI} color="#64735c" />
      <RoundTable at={[into(4.8), zc + 0.1]} radius={0.36} height={0.52} topHex="#5f4c35" />
      <SideTable at={[into(6.9), zc - 2.6]} />

      {/* Renewal: a quiet abstract work, sage and stone, and living green. */}
      <ArtFrame at={[into(5.2), zc - 4.05]} facing={0} size={[1.4, 0.95]} accent={accent} y={2.0} />
      <SlatWall at={[into(7.7), zc + 3.2]} facing={facingCorridor} width={1.8} height={2.5} />
      <SlatWall at={[into(7.7), zc - 3.2]} facing={facingCorridor} width={1.8} height={2.5} />
      <StonePanel at={[into(2.6), zc + 4.05]} facing={Math.PI} size={[2.0, 1.1]} />
      <GreenWall at={[into(0.4), zc - 2.6]} facing={facingOuter} size={[1.7, 1.2]} />

      <FloorLamp at={[into(2.6), zc + 3.5]} color="#f3ffd9" />
      <Plant at={[into(7.1), zc - 3.6]} scale={0.9} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function CalmInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.6), zc]} size={[4.6, 5.2]} color="#3b4036" />

      {/* A stone focal wall, and almost nothing in front of it. */}
      <StonePanel at={[into(4.8), zc - 4.05]} facing={0} size={[3.2, 2.2]} />

      {/* Two floor mats, two cushions, and a low stone table with one bowl. */}
      <Mat at={[into(3.8), zc - 1.4]} color="#6e7a5c" />
      <Mat at={[into(3.8), zc + 1.3]} color="#7a725c" />
      <Cushion at={[into(3.0), zc - 1.4]} color={accent} scale={0.85} />
      <Cushion at={[into(3.0), zc + 1.3]} color="#8f9a76" scale={0.85} />

      <Cylinder radius={0.34} height={0.28} position={[into(5.9), 0.14, zc]} look={{ color: '#a99c86', roughness: 0.6 }} />
      <Cylinder radius={0.3} height={0.05} position={[into(5.9), 0.31, zc]} look={{ color: '#cfc4ad', roughness: 0.5 }} />
      <Ball radius={0.1} position={[into(5.9), 0.4, zc]} look={{ color: '#e8dcc4', roughness: 0.7 }} />

      {/* A single pendant, and the quietest greenery in the room. */}
      <Cylinder radius={0.012} height={1.0} position={[into(5.9), 2.75, zc]} look={{ color: '#3f372c' }} />
      <Cylinder radius={0.18} height={0.14} segments={20} position={[into(5.9), 2.22, zc]} look={{ color: '#f0e4c8', emissive: '#ffe9c0', emissiveIntensity: 0.9 }} />

      <Plant at={[into(7.2), zc + 3.3]} scale={0.9} />
      <Plant at={[into(2.6), zc - 3.4]} scale={0.75} leaf="#8aa07f" />
      <GreenWall at={[into(2.6), zc + 4.05]} facing={Math.PI} size={[2.0, 1.3]} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
      <Box
        size={[0.03, 0.03, ROOM_DEPTH - 1]}
        position={[side * (OUTER_X - 0.45), 3.2, zc]}
        look={{ color: accent, emissive: accent, emissiveIntensity: 0.5 }}
      />
    </group>
  );
}

function ReadingInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.9), zc]} size={[4.4, 4.8]} color="#2f3936" />

      {/* Two soft chairs angled towards one another, and a low table. */}
      <Armchair at={[into(4.7), zc - 1.7]} facing={0} color="#5f6f66" />
      <Armchair at={[into(4.7), zc + 2.0]} facing={Math.PI} color="#5f6f66" />
      <CoffeeTable at={[into(4.7), zc + 0.15]} />
      <SideTable at={[into(6.9), zc - 2.7]} />

      {/* Textured stone behind a low bench, and a living green wall. */}
      <StonePanel at={[into(4.6), zc - 4.05]} facing={0} size={[3.4, 1.7]} />
      <Box size={[2.0, 0.34, 0.55]} position={[into(4.6), 0.17, zc - 3.6]} look={{ color: DARK_WOOD_HEX, roughness: 0.55 }} />
      <Box size={[2.1, 0.05, 0.6]} position={[into(4.6), 0.37, zc - 3.6]} look={{ color: '#cdc0aa', roughness: 0.4 }} />
      <Cushion at={[into(3.9), zc - 3.6]} color={accent} scale={0.8} />
      <Cushion at={[into(5.3), zc - 3.6]} color="#8aa79b" scale={0.8} />

      <GreenWall at={[into(2.6), zc + 4.05]} facing={Math.PI} size={[2.6, 1.4]} />
      <ArtFrame at={[into(0.4), zc - 3.6]} facing={facingOuter} size={[1.2, 0.85]} accent={accent} y={2.0} />

      <FloorLamp at={[into(2.6), zc + 3.5]} color="#e9fbf7" />
      <Plant at={[into(7.2), zc - 3.5]} scale={0.9} leaf="#7f9782" />
      <Plant at={[into(7.2), zc + 3.4]} scale={0.75} leaf="#8ea78f" />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
    </group>
  );
}

function GroupCircleInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const centre: Pair = [into(5.2), zc];
  return (
    <group>
      <Rug at={centre} size={[5.8, 5.8]} color="#35302f" />

      {/* Eight chairs on a complete circle, and nothing at all in its centre. */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
        const angle = (index / 8) * Math.PI * 2;
        const x = centre[0] + Math.cos(angle) * 1.9;
        const z = centre[1] + Math.sin(angle) * 1.9;
        return (
          <Chair
            key={`circle-chair-${index}`}
            at={[x, z]}
            facing={Math.atan2(centre[0] - x, centre[1] - z)}
            color="#5a5566"
          />
        );
      })}

      {/* Acoustic timber on the far wall, a console and greenery outside the circle. */}
      <SlatWall at={[into(5.2), zc - 4.05]} facing={0} width={4.6} height={2.6} />
      <Box size={[1.4, 0.5, 0.5]} position={[into(7.6), 0.25, zc + 3.6]} look={{ color: WOOD_HEX, roughness: 0.55 }} />
      <Box size={[0.5, 0.06, 0.5]} position={[into(7.6), 0.53, zc + 3.6]} look={{ color: SAND_HEX, roughness: 0.6 }} />
      <Plant at={[into(2.7), zc + 3.7]} scale={0.9} />
      <Plant at={[into(2.7), zc - 3.7]} scale={0.9} />
      <ArtFrame at={[into(0.4), zc + 3.7]} facing={(side * Math.PI) / 2} size={[1.4, 0.9]} accent={accent} y={2.2} />
      <WoodCeiling into={into} zc={zc} side={side} light={accent} />
      {/* The circle's own soft light, recessed into the timber ceiling. */}
      <Cylinder radius={1.6} height={0.03} position={[centre[0], 3.27, centre[1]]} look={{ color: accent, emissive: accent, emissiveIntensity: 0.5 }} />
    </group>
  );
}

function Interior({ room, frame }: { room: RoomDefinition; frame: Frame }) {
  switch (room.furniture) {
    case 'circle-chairs':
      return <KidsInterior frame={frame} />;
    case 'assessment-desk':
      return <AssessmentInterior frame={frame} />;
    case 'pair-chairs':
      return <PairChairsInterior frame={frame} />;
    case 'family-sofa':
      return <FamilyInterior frame={frame} />;
    case 'calm-mat':
      return <CalmInterior frame={frame} />;
    case 'recovery-seating':
      return <RecoveryInterior frame={frame} />;
    case 'group-circle':
      return <GroupCircleInterior frame={frame} />;
    case 'reading-shelves':
      return <ReadingInterior frame={frame} />;
  }
}

/* ------------------------------------------------------------------- signage */

type GlyphKind =
  | 'play'
  | 'assess'
  | 'person'
  | 'couple'
  | 'private'
  | 'calm'
  | 'ground'
  | 'renew'
  | 'welcome';

const GLYPHS: Record<string, GlyphKind> = {
  'child-adolescent': 'play',
  'clinical-psychology': 'assess',
  'individual-therapy': 'person',
  'couples-family': 'couple',
  'sex-therapy': 'private',
  'anxiety-stress': 'calm',
  'trauma-grief': 'ground',
  addiction: 'renew',
};

/** Every door carries its Persian title and nothing else: no number, no code. */
const TITLE_LINES: Record<string, string[]> = {
  'child-adolescent': ['روان‌شناسی کودک', 'و نوجوان'],
  'clinical-psychology': ['ارزیابی', 'روان‌شناختی'],
  'individual-therapy': ['روان‌درمانی', 'فردی'],
  'couples-family': ['زوج‌درمانی، طلاق', 'و خانواده'],
  'sex-therapy': ['مدیتیشن', 'و آرام‌سازی'],
  'anxiety-stress': ['گروه‌درمانی'],
  'trauma-grief': ['درمان تروما', 'و سوگ'],
  addiction: ['درمان اعتیاد', 'و رفتارهای اجباری'],
};

const GLYPH_LOOK: Look = {
  color: '#d8c097',
  metalness: 0.6,
  roughness: 0.34,
  emissive: '#84683c',
  emissiveIntensity: 0.35,
};

/** The room's own symbol, built in metal so it reads as a small sculpture. */
function Glyph({ kind }: { kind: GlyphKind }) {
  const look = GLYPH_LOOK;
  switch (kind) {
    case 'play':
      return (
        <group>
          <Ball radius={0.052} position={[-0.05, 0.032, 0]} look={look} />
          <Ball radius={0.034} position={[0.05, 0.06, 0.01]} look={look} />
          <Ball radius={0.024} position={[0.035, -0.05, -0.01]} look={look} />
        </group>
      );
    case 'assess':
      return (
        <group>
          <Ball radius={0.062} position={[-0.036, 0.008, 0]} look={look} />
          <Ball radius={0.062} position={[0.036, 0.008, 0]} look={look} />
          <Box size={[0.032, 0.06, 0.032]} position={[0, -0.078, 0]} look={look} />
        </group>
      );
    case 'person':
      return (
        <group>
          <Ball radius={0.04} position={[0, 0.062, 0]} look={look} />
          <Capsule radius={0.032} length={0.07} position={[0, -0.028, 0]} look={look} />
        </group>
      );
    case 'couple':
      return (
        <group>
          <Ring radius={0.058} tube={0.013} position={[-0.028, 0, 0]} look={look} />
          <Ring radius={0.058} tube={0.013} position={[0.028, 0, 0]} look={look} />
        </group>
      );
    case 'private':
      return (
        <group>
          <Ring radius={0.062} tube={0.012} arc={2.1} rotation={[0, 0, 0.5]} look={look} />
          <Ring radius={0.062} tube={0.012} arc={2.1} rotation={[0, 0, Math.PI - 0.5]} look={look} />
        </group>
      );
    case 'calm':
      return (
        <group>
          <Ring radius={0.062} tube={0.011} arc={2.6} rotation={[0, 0, -Math.PI * 0.8]} look={look} />
          <Ball radius={0.024} position={[0, -0.03, 0]} look={look} />
          <Ball radius={0.016} position={[-0.06, 0.04, 0]} look={look} />
          <Ball radius={0.016} position={[0.06, 0.04, 0]} look={look} />
        </group>
      );
    case 'ground':
      return (
        <group>
          <Box size={[0.15, 0.014, 0.014]} position={[0, -0.058, 0]} look={look} />
          <Ring radius={0.07} tube={0.012} arc={Math.PI} position={[0, 0.012, 0]} look={look} />
        </group>
      );
    case 'renew':
      return (
        <group>
          <Cylinder radius={0.009} height={0.13} position={[0, -0.012, 0]} look={look} />
          <Capsule radius={0.02} length={0.05} position={[-0.045, 0.045, 0]} rotation={[0, 0, 0.9]} look={look} />
          <Capsule radius={0.02} length={0.05} position={[0.045, 0.045, 0]} rotation={[0, 0, -0.9]} look={look} />
        </group>
      );
    case 'welcome':
      return (
        <group>
          <Ring radius={0.06} tube={0.012} arc={Math.PI} position={[0, 0.01, 0]} look={look} />
          <Ball radius={0.017} position={[0, -0.055, 0]} look={look} />
        </group>
      );
  }
}

/**
 * A suspended blade sign: a double-faced plaque hung from the ceiling on two
 * bronze rods, standing out from the wall in front of its own door, so the
 * visitor walking down the corridor reads the room's Persian title head-on
 * instead of passing a plaque flat on the wall. Both faces carry the type, the
 * second one unmirrored, and the whole sign is the button: tapping it enters
 * the room, exactly as tapping the door does.
 */
function HangingSign({
  room,
  side,
  doorZ,
  onEnter,
}: {
  room: RoomDefinition;
  side: -1 | 1;
  doorZ: number;
  onEnter: (id: string) => void;
}) {
  const lines = TITLE_LINES[room.id] ?? [room.nameFa];
  void lines;
  const signMaterial = signFaceMaterial();
  const frontGeometry = useMemo(
    () => signFaceGeometry(room.id, false, 1.58, 0.586),
    [room.id],
  );
  const backGeometry = useMemo(
    () => signFaceGeometry(room.id, true, 1.58, 0.586),
    [room.id],
  );
  const gold = shaded({ color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.28 });
  const dark = { color: DARK_WOOD_HEX, roughness: 0.5 };

  const hangerGeometry = useMemo(
    () =>
      mergePositioned(
        [-0.6, 0.6].flatMap((x) => [
          { geometry: new THREE.CylinderGeometry(0.011, 0.011, 0.32, 10), position: [x, 0.5, 0] as Vec3 },
          { geometry: new THREE.CylinderGeometry(0.048, 0.048, 0.018, 18), position: [x, 0.67, 0] as Vec3 },
          { geometry: new THREE.CylinderGeometry(0.026, 0.026, 0.03, 12), position: [x, 0.325, 0] as Vec3 },
        ]),
      ),
    [],
  );
  const frameGeometry = useMemo(
    () =>
      mergePositioned([
        ...[0.312, -0.312].map((y) => ({
          geometry: new THREE.BoxGeometry(1.76, 0.024, 0.072),
          position: [0, y, 0] as Vec3,
        })),
        ...[-0.868, 0.868].map((x) => ({
          geometry: new THREE.BoxGeometry(0.024, 0.648, 0.072),
          position: [x, 0, 0] as Vec3,
        })),
      ]),
    [],
  );
  useEffect(
    () => () => {
      hangerGeometry?.dispose();
      frameGeometry?.dispose();
      frontGeometry.dispose();
      backGeometry.dispose();
    },
    [hangerGeometry, frameGeometry, frontGeometry, backGeometry],
  );

  return (
    <group position={[side * (CORRIDOR_HALF - 1.34), 2.72, doorZ + 0.42]}>
      {/* The rods that carry it, and the plates they are fixed to in the ceiling. */}
      {hangerGeometry && <mesh geometry={hangerGeometry} material={gold} castShadow />}

      {/* The panel: a walnut core, a lit face on each side and a bronze frame. */}
      <group rotation={[0.16, 0, 0]}>
        <Box size={[1.66, 0.6, 0.055]} look={dark} />
        {signMaterial && (
          <>
            <mesh geometry={frontGeometry} material={signMaterial} position={[0, 0, 0.032]} />
            <mesh geometry={backGeometry} material={signMaterial} position={[0, 0, -0.032]} rotation={[0, Math.PI, 0]} />
          </>
        )}
        {frameGeometry && <mesh geometry={frameGeometry} material={gold} castShadow />}
        {/* The line of light under the panel, which also lights the threshold. */}
        <Box
          size={[1.46, 0.014, 0.04]}
          position={[0, -0.35, 0]}
          look={{ color: room.lightHex, emissive: room.lightHex, emissiveIntensity: 1 }}
        />
      </group>

      {/* The whole sign is tappable, on a phone as much as with a mouse. */}
      <mesh
        onClick={(event) => {
          event.stopPropagation();
          onEnter(room.id);
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <boxGeometry args={[1.82, 0.74, 0.22]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** A lit wall niche with one ceramic object on its shelf. */
function Niche({ side, zc }: { side: -1 | 1; zc: number }) {
  return (
    <group
      position={[side * (CORRIDOR_HALF - 0.09), 1.56, zc - 3.72]}
      rotation={[0, (-side * Math.PI) / 2, 0]}
    >
      <Box size={[0.64, 0.84, 0.05]} position={[0, 0, 0.03]} look={{ color: DARK_WOOD_HEX, roughness: 0.55 }} />
      <Box size={[0.7, 0.03, 0.07]} position={[0, 0.435, 0.05]} look={{ color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 }} />
      <Box size={[0.7, 0.03, 0.07]} position={[0, -0.435, 0.05]} look={{ color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 }} />
      <Box size={[0.03, 0.9, 0.07]} position={[-0.335, 0, 0.05]} look={{ color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 }} />
      <Box size={[0.03, 0.9, 0.07]} position={[0.335, 0, 0.05]} look={{ color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 }} />
      <Box size={[0.58, 0.025, 0.12]} position={[0, -0.35, 0.09]} look={{ color: WOOD_HEX, roughness: 0.55 }} />
      <Ball radius={0.072} position={[0, -0.28, 0.1]} look={{ color: SAND_HEX, roughness: 0.5 }} />
      <Box
        size={[0.56, 0.014, 0.03]}
        position={[0, 0.39, 0.09]}
        look={{ color: '#ffe6bc', emissive: '#ffdca6', emissiveIntensity: 1.2 }}
      />
    </group>
  );
}

/** The room's own symbol: a small bronze emblem set into the wall by its door. */
function DoorEmblem({ room, side, doorZ }: { room: RoomDefinition; side: -1 | 1; doorZ: number }) {
  const kind = GLYPHS[room.id] ?? 'person';
  return (
    <group
      position={[side * (CORRIDOR_HALF - 0.1), 1.62, doorZ + 1.35]}
      rotation={[0, (-side * Math.PI) / 2, 0]}
    >
      {/* A walnut roundel, a dark field and the room's symbol in bronze. */}
      <Cylinder
        radius={0.21}
        height={0.03}
        segments={36}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.02]}
        look={{ color: DARK_WOOD_HEX, roughness: 0.5 }}
      />
      <Cylinder
        radius={0.19}
        height={0.02}
        segments={36}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.042]}
        look={{ color: '#2b302b', roughness: 0.9 }}
      />
      <Box
        size={[0.36, 0.016, 0.03]}
        position={[0, 0.238, 0.05]}
        look={{ color: room.accentHex, emissive: room.accentHex, emissiveIntensity: 0.8 }}
      />
      <group position={[0, 0, 0.06]} scale={1.15}>
        <Glyph kind={kind} />
      </group>
    </group>
  );
}

/** The corridor side of one room: wainscot, slats, niche, art and its sign. */
function RoomWallsInner({
  room,
  side,
  zc,
  onEnter,
}: {
  room: RoomDefinition;
  side: -1 | 1;
  zc: number;
  onEnter: (id: string) => void;
}) {
  const half = ROOM_DEPTH / 2;
  const doorZ = zc + 2.2;
  const rotation: Vec3 = [0, (-side * Math.PI) / 2, 0];
  const face = side * (CORRIDOR_HALF - 0.102);
  const guide = side * (CORRIDOR_HALF - 0.11);
  const trim = side * (CORRIDOR_HALF - 0.115);
  const firstFrom = zc - half + 0.1;
  const firstTo = doorZ - 1;
  const secondFrom = doorZ + 1;
  const secondTo = zc + half - 0.1;
  const gold = { color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 };

  return (
    <group>
      <StaticBatch key={`${room.id}-corridor`} chunkSize={4}>
        {/* Honed travertine on the lower wall, split either side of the doorway. */}
        <Surfaced
          size={[firstTo - firstFrom, 0.94]}
          position={[face, 0.47, (firstFrom + firstTo) / 2]}
          rotation={rotation}
          tile={1.2}
          material={travertineSurface()}
        />
        <Surfaced
          size={[secondTo - secondFrom, 0.94]}
          position={[face, 0.47, (secondFrom + secondTo) / 2]}
          rotation={rotation}
          tile={1.2}
          material={travertineSurface()}
        />

        {/* A champagne shadow-gap line above the stone. */}
        <Box size={[0.045, 0.026, firstTo - firstFrom]} position={[trim, 0.955, (firstFrom + firstTo) / 2]} look={gold} />
        <Box size={[0.045, 0.026, secondTo - secondFrom]} position={[trim, 0.955, (secondFrom + secondTo) / 2]} look={gold} />

        {/* A quiet line of light at the floor, guiding the way. */}
        <Box
          size={[0.03, 0.012, firstTo - firstFrom]}
          position={[guide, 0.035, (firstFrom + firstTo) / 2]}
          look={{ color: '#ffe6bf', emissive: '#ffdcaa', emissiveIntensity: 0.55 }}
        />
        <Box
          size={[0.03, 0.012, secondTo - secondFrom]}
          position={[guide, 0.035, (secondFrom + secondTo) / 2]}
          look={{ color: '#ffe6bf', emissive: '#ffdcaa', emissiveIntensity: 0.55 }}
        />

        {/* Vertical walnut slats on the pier beside the door, ending at its edge. */}
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <Box
            key={`slat-${index}`}
            size={[0.09, 2.22, 0.2]}
            position={[side * (CORRIDOR_HALF - 0.16), 2.12, zc - 0.6 + index * 0.3]}
            look={{ color: DARK_WOOD_HEX, roughness: 0.52 }}
          />
        ))}

        {/* A shadow gap at the foot of the wall: the skirting reads as real. */}
        <Box
          size={[0.028, 0.026, firstTo - firstFrom]}
          position={[side * (CORRIDOR_HALF - 0.088), 0.013, (firstFrom + firstTo) / 2]}
          look={{ color: '#191d19', roughness: 1 }}
        />
        <Box
          size={[0.028, 0.026, secondTo - secondFrom]}
          position={[side * (CORRIDOR_HALF - 0.088), 0.013, (secondFrom + secondTo) / 2]}
          look={{ color: '#191d19', roughness: 1 }}
        />

        <HangingSign room={room} side={side} doorZ={doorZ} onEnter={onEnter} />
      </StaticBatch>

      <DetailLod maxDistance={17}>
        <StaticBatch key={`${room.id}-ornament`} chunkSize={4}>
          <Niche side={side} zc={zc} />
          <DoorEmblem room={room} side={side} doorZ={doorZ} />
        </StaticBatch>
      </DetailLod>
    </group>
  );
}

const RoomWalls = memo(RoomWallsInner);

/**
 * One room, memoised on primitive props: stepping into a room then rebuilds
 * only the rooms whose state actually changed, not all eight of them.
 */
const Room = memo(function Room({
  room,
  side,
  slot,
  active,
  occupied,
  detail,
  shadows,
  shadowMapSize,
  onEnter,
  player,
}: {
  room: RoomDefinition;
  side: -1 | 1;
  slot: number;
  active: boolean;
  occupied: boolean;
  detail: number;
  shadows: boolean;
  shadowMapSize: number;
  onEnter: (id: string) => void;
  player: ClinicPlayer;
}) {
  const zc = roomCenterZ(slot);
  const half = ROOM_DEPTH / 2;
  const into = (distance: number) => side * (CORRIDOR_HALF + distance);
  const wallX = side * CORRIDOR_HALF;
  const outerX = side * OUTER_X;
  const doorZ = zc + 2.2;
  const windowZ = zc - 2;
  const privateRoom =
    room.furniture === 'calm-mat' ||
    room.furniture === 'reading-shelves' ||
    room.furniture === 'recovery-seating';

  // The corridor wall: solid, a window, a pier, the doorway and its header.
  const corridorWall: { size: Vec3; position: Vec3 }[] = [
    { size: [0.18, WALL_H, half - 3.3], position: [wallX, WALL_H / 2, zc - (half + 3.3) / 2] },
    { size: [0.18, 1, 2.6], position: [wallX, 0.5, windowZ] },
    { size: [0.18, 0.9, 2.6], position: [wallX, 2.95, windowZ] },
    { size: [0.18, WALL_H, 2], position: [wallX, WALL_H / 2, zc + 0.3] },
    { size: [0.18, 1.3, 1.8], position: [wallX, 2.75, doorZ] },
    { size: [0.18, WALL_H, 1.15], position: [wallX, WALL_H / 2, zc + 3.675] },
  ];

  // The outer wall, with the window the daylight comes through.
  const outerWall: { size: Vec3; position: Vec3 }[] = [
    { size: [0.18, 1.1, 3.8], position: [outerX, 0.55, zc] },
    { size: [0.18, 0.8, 3.8], position: [outerX, 3, zc] },
    { size: [0.18, WALL_H, half - 1.9], position: [outerX, WALL_H / 2, zc + (half + 1.9) / 2] },
    { size: [0.18, WALL_H, half - 1.9], position: [outerX, WALL_H / 2, zc - (half + 1.9) / 2] },
  ];

  const frame: Frame = {
    into,
    zc,
    side,
    accent: room.accentHex,
    light: room.lightHex,
    active,
    occupied,
    detail,
    shadows,
    shadowMapSize,
  };

  return (
    <group>
      {/*
        The room floor, level with the corridor oak and tucked under the wall.
        It used to sit at 0.01 while the corridor oak sits at 0.018, and its
        plane stopped exactly on the wall's centre line, so every doorway had an
        8 mm step and a hairline seam where the oak edge ended above it. It is
        now at the corridor's own height and runs 9 cm past the wall centre, so
        the two surfaces overlap under the wall instead of meeting at an edge.
      */}
      <Slab
        size={[OUTER_X - CORRIDOR_HALF + 0.18, ROOM_DEPTH]}
        position={[into(4), 0.018, zc]}
        look={{ color: room.floorHex, roughness: 0.75 }}
      />

      {corridorWall.map((piece) => (
        <BoxMat
          key={piece.position.join()}
          size={piece.size}
          position={piece.position}
          material={plasterSurface('#d7cdba')}
        />
      ))}
      {outerWall.map((piece) => (
        <BoxMat
          key={piece.position.join()}
          size={piece.size}
          position={piece.position}
          material={plasterSurface('#d5cbb7')}
        />
      ))}

      {/* The far partition of this room, shared with the room beyond it. */}
      <BoxMat
        size={[OUTER_X - CORRIDOR_HALF, WALL_H, 0.18]}
        position={[into(4), WALL_H / 2, zc - half]}
        material={plasterSurface('#d2c8b4')}
      />

      {/* Skirting along the corridor wall, in walnut. */}
      <BoxMat size={[0.06, 0.1, ROOM_DEPTH]} position={[into(0.03), 0.05, zc]} material={darkWood()} />

      {/* Window to the corridor: the room is visible from the corridor. */}
      <Pane
        size={[2.6, 1.5]}
        position={[wallX, 1.75, windowZ]}
        rotation={[0, (side * Math.PI) / 2, 0]}
        opacity={privateRoom ? 0.42 : 0.16}
      />
      <Box size={[0.2, 0.08, 2.7]} position={[wallX, 1, windowZ]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.2, 1.5, 0.07]} position={[wallX, 1.75, windowZ]} look={{ color: DARK_WOOD_HEX }} />

      {/* The physical walnut-and-glass door, hinged to swing into the room. */}
      <Box size={[0.2, 2.1, 0.12]} position={[wallX, 1.05, doorZ - 0.9]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.2, 2.1, 0.12]} position={[wallX, 1.05, doorZ + 0.9]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.2, 0.12, 1.92]} position={[wallX, 2.16, doorZ]} look={{ color: DARK_WOOD_HEX }} />
      <Box
        size={[0.05, 0.09, 1.5]}
        position={[into(0.11), 2.3, doorZ]}
        look={{ color: room.accentHex, emissive: room.accentHex, emissiveIntensity: 1.6 }}
      />
      <RoomDoor roomId={room.id} player={player} />

      {/* Window to the outside: clear glazing in a timber frame, a stone sill,
          a bronze curtain rail and two pleated sheer drapes. Only built while
          this room is mounted, so the other seven pay nothing for it. */}
      {occupied || active ? (
        <>
          <mesh
            position={[outerX - side * 0.02, 1.85, zc]}
            rotation={[0, (side * Math.PI) / 2, 0]}
            material={windowGlass()}
          >
            <planeGeometry args={[3.8, 1.5]} />
          </mesh>
          <Daylight size={[3.9, 1.6]} position={[side * 11.24, 1.85, zc]} rotation={[0, (-side * Math.PI) / 2, 0]} />
          {[-0.95, 0, 0.95].map((offset) => (
            <BoxMat
              key={`window-mullion-${offset}`}
              size={[0.16, 1.52, 0.06]}
              position={[outerX - side * 0.02, 1.85, zc + offset]}
              material={darkWood()}
            />
          ))}
          {[1.08, 2.62].map((y) => (
            <BoxMat
              key={`window-transom-${y}`}
              size={[0.16, 0.07, 3.9]}
              position={[outerX - side * 0.02, y, zc]}
              material={darkWood()}
            />
          ))}
          <BoxMat
            size={[0.04, 1.54, 0.035]}
            position={[outerX - side * 0.13, 1.85, zc]}
            material={bronzeSurface()}
            castShadow={false}
          />
          <BoxMat size={[0.035, 0.035, 4.38]} position={[into(7.52), 2.735, zc]} material={bronzeSurface()} />
          {[-2.17, 2.17].map((offset) => (
            <mesh
              key={`curtain-finial-${offset}`}
              material={bronzeSurface()}
              position={[into(7.52), 2.735, zc + offset]}
              castShadow
            >
              <sphereGeometry args={[0.035, 12, 10]} />
            </mesh>
          ))}
          {[-1.67, 1.67].map((offset) => (
            <PleatedCurtain
              key={`curtain-${offset}`}
              at={[into(7.54), zc + offset]}
              facing={(-side * Math.PI) / 2}
              width={1.05}
              height={2.5}
              y={1.44}
            />
          ))}
        </>
      ) : null}

      {occupied || active ? (
        <RoomPortal active={active} side={side} slotZ={zc}>
          <RoomInterior room={room} frame={frame} />

          {/* The room's own light: only while the visitor is inside, or while
              a high-profile device can afford lit windows from the corridor. */}
          {(active || (occupied && shadowMapSize >= 2048)) && (
            <pointLight
              position={[into(4.4), 2.88, zc]}
              intensity={active ? 6.5 : 3.0}
              distance={13}
              decay={1.8}
              color={room.lightHex}
            />
          )}
        </RoomPortal>
      ) : null}
      <RoomWalls room={room} side={side} zc={zc} onEnter={onEnter} />

      {/* The doorway: one tap on the corridor side steps in, one more steps out. */}
      <mesh
        position={[into(-0.16), 1.2, doorZ]}
        rotation={[0, (side * Math.PI) / 2, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onEnter(room.id);
        }}
      >
        <planeGeometry args={[2.4, 2.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
});

/* ------------------------------------------------------------------- ceiling */

const SLAT_COUNT = 20;
const SLAT_PITCH = 0.26;
const SLAT_FIRST = -2.56 + 0.095;

/** A walnut slat ceiling over the corridor, with a line of light between slats. */
const SlatCeiling = memo(function SlatCeiling() {
  const ceiling = useMemo(() => {
    const length = CLINIC_NEAR - CLINIC_FAR - 1.6;
    const geometry = new THREE.BoxGeometry(0.19, 0.07, length);
    const mesh = new THREE.InstancedMesh(geometry, walnutSurface(), SLAT_COUNT);
    const matrix = new THREE.Matrix4();
    const midZ = (CLINIC_NEAR + CLINIC_FAR) / 2;
    for (let index = 0; index < SLAT_COUNT; index += 1) {
      matrix.makeTranslation(SLAT_FIRST + index * SLAT_PITCH, WALL_H - 0.07, midZ);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    /*
     * The slats shadow each other, so the ceiling reads as a row of real boards
     * with a dark slot between them instead of a flat painted ceiling. An
     * instanced mesh needs both flags: it is one draw call either way.
     */
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }, []);

  useEffect(() => () => ceiling.geometry.dispose(), [ceiling]);

  return <primitive object={ceiling} />;
});

/** A small probe the performance workflow and automated tests use. */
function ClinicMetrics({
  profile,
  player,
}: {
  profile: Exclude<QualityProfile, 'accessible'>;
  player: ClinicPlayer;
}) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const target = window as unknown as {
      __RAVANPLUS_CLINIC__?: {
        snapshot: () => Record<string, unknown>;
        state: () => Record<string, unknown>;
        setPose: (pose: ClinicPose) => void;
        visitRoom: (roomId: string) => boolean;
        interact: () => { roomId: string; opening: boolean } | null;
        toggleDoor: (roomId: string, force?: boolean) => boolean;
        setSpeed: (speed: number) => void;
        setLayout: (layout: 'two' | 'one') => void;
        setHand: (hand: 'left' | 'right') => void;
        sit: () => boolean;
        stand: () => boolean;
        toggleSeat: () => boolean;
        sitRoom: (roomId: string) => boolean;
        setStick: (x: number, y: number) => void;
        look: (dx: number, dy: number) => void;
      };
    };
    target.__RAVANPLUS_CLINIC__ = {
      snapshot: () => ({
          profile,
          calls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          programs: gl.info.programs?.length ?? 0,
          pixelRatio: gl.getPixelRatio(),
          shadows: gl.shadowMap.enabled,
          shadowAutoUpdate: gl.shadowMap.autoUpdate,
          player: player.snapshot(),
        }),
        state: () => player.snapshot(),
        setPose: (pose) => player.setPose(pose),
        visitRoom: (roomId) => {
          if (!ROOMS.some((room) => room.id === roomId)) return false;
          player.setPose(viewPoseForRoom(roomId));
          return true;
        },
        interact: () => player.interact(),
        toggleDoor: (roomId, force = true) => player.toggleDoor(roomId, force),
        setSpeed: (speed) => player.setSpeed(speed),
        setLayout: (layout) => player.setLayout(layout),
        setHand: (hand) => player.setHand(hand),
        sit: () => player.sit(),
        stand: () => player.stand(),
        toggleSeat: () => player.toggleSeat(),
        sitRoom: (roomId) => {
          const approach = seatApproachPose(roomId);
          if (!approach || !VISITOR_SEATS[roomId]) return false;
          player.setPose(approach);
          return player.sit(roomId);
        },
        setStick: (x, y) => player.setStick(x, y),
        look: (dx, dy) => player.look(dx, dy),
      };
    return () => {
      delete target.__RAVANPLUS_CLINIC__;
    };
  }, [gl, profile, player]);
  return null;
}

/** The studio environment that gives the oak, the stone and the bronze their sheen. */
function StudioLight({ intensity }: { intensity: number }) {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const environment = studioEnvironment();
    if (!environment) return;
    scene.environment = environment;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      scene.environmentIntensity = 1;
    };
  }, [scene, intensity]);
  return null;
}

/* ------------------------------------------------------------------- clinic */

function ReceptionDesk() {
  return (
    <group position={[6.4, 0, 14.9]}>
      <Pool at={[0, 0]} size={[5.2, 2]} />
      <Box size={[3.7, 0.92, 0.72]} position={[0, 0.46, 0]} look={{ color: DARK_WOOD_HEX, roughness: 0.55 }} />
      {Array.from({ length: 9 }, (_, index) => (
        <Box
          key={`reception-slat-${index}`}
          size={[0.17, 0.78, 0.05]}
          position={[-1.52 + index * 0.38, 0.47, -0.36]}
          look={{ color: WOOD_HEX, roughness: 0.52 }}
        />
      ))}
      <Box size={[4, 0.1, 0.95]} position={[0, 0.97, 0]} look={{ color: '#cdc0aa', roughness: 0.35 }} />
      <Box
        size={[3.74, 0.035, 0.05]}
        position={[0, 0.9, -0.36]}
        look={{ color: CHAMPAGNE_HEX, metalness: 0.6, roughness: 0.3 }}
      />
      <Box size={[0.72, 0.05, 0.5]} position={[-0.9, 1.05, 0.05]} look={{ color: '#20272a' }} />
      <Box size={[0.9, 0.12, 0.62]} position={[0.75, 1.08, 0.02]} look={{ color: '#f1ece1', roughness: 0.7 }} />
      <Chair at={[0, -1.15]} facing={0} color="#4c5a4f" />
    </group>
  );
}

/** The welcome plaque on the wall behind reception, facing the entrance. */
function WelcomeSign({ lang }: { lang: LocaleCode }) {
  const english = lang !== 'fa';
  const plaque = welcomePanel(
    `welcome-${lang}`,
    english ? 'Welcome lounge' : 'سالن خوش‌آمد',
    english ? 'en' : 'fa',
  );
  const gold = { color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 };

  return (
    <group position={[6.4, 2.42, ROOMS_NEAR + 0.13]}>
      <mesh position={[0, 0, -0.012]}>
        <planeGeometry args={[2.6, 0.76]} />
        <meshBasicMaterial color="#cbb48c" transparent opacity={0.16} toneMapped={false} />
      </mesh>
      <Box size={[2.44, 0.66, 0.04]} position={[0, 0, 0.02]} look={{ color: DARK_WOOD_HEX, roughness: 0.6 }} />
      {plaque && (
        <mesh position={[0.24, 0, 0.042]} material={plaque}>
          <planeGeometry args={[1.82, 0.46]} />
        </mesh>
      )}
      <group position={[-1, 0, 0.06]} scale={1.2}>
        <Glyph kind="welcome" />
      </group>
      <Box size={[2.5, 0.026, 0.07]} position={[0, 0.34, 0.035]} look={gold} />
      <Box size={[2.5, 0.026, 0.07]} position={[0, -0.34, 0.035]} look={gold} />
      <Box size={[0.026, 0.7, 0.07]} position={[-1.24, 0, 0.035]} look={gold} />
      <Box size={[0.026, 0.7, 0.07]} position={[1.24, 0, 0.035]} look={gold} />
    </group>
  );
}

/** The far wall: travertine, walnut fins, a large work and a bench. */function CorridorEnd() {
  const z = CLINIC_FAR;
  const gold = { color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 };
  return (
    <group>
      <Box size={[CORRIDOR_HALF * 2, WALL_H, 0.18]} position={[0, WALL_H / 2, z + 0.09]} look={{ color: WALL_HEX, roughness: 0.95 }} />

      <Surfaced
        size={[CORRIDOR_HALF * 2 - 0.1, 1.1]}
        position={[0, 0.55, z + 0.19]}
        rotation={[0, 0, 0]}
        tile={1.2}
        material={travertineSurface()}
      />
      <Box size={[CORRIDOR_HALF * 2 - 0.1, 0.026, 0.05]} position={[0, 1.115, z + 0.2]} look={gold} />

      {[-2.2, 2.2].map((x) => (
        <group key={`fin-${x}`}>
          <Box size={[0.9, 2.1, 0.06]} position={[x, 2.3, z + 0.2]} look={{ color: DARK_WOOD_HEX, roughness: 0.52 }} />
          <Box size={[0.03, 2.14, 0.07]} position={[x - 0.46, 2.3, z + 0.2]} look={gold} />
          <Box size={[0.03, 2.14, 0.07]} position={[x + 0.46, 2.3, z + 0.2]} look={gold} />
        </group>
      ))}

      <Box size={[2.1, 1.34, 0.05]} position={[0, 2.15, z + 0.2]} look={gold} />
      <mesh position={[0, 2.15, z + 0.23]} material={artFor('#c9bda0')}>
        <planeGeometry args={[1.94, 1.18]} />
      </mesh>
      <Box
        size={[1.7, 0.024, 0.05]}
        position={[0, 2.9, z + 0.24]}
        look={{ color: '#ffe9c8', emissive: '#ffe9c8', emissiveIntensity: 1.1 }}
      />

      <Pool at={[0, z + 0.78]} size={[3.8, 1.5]} />
      <Box size={[2.6, 0.42, 0.62]} position={[0, 0.21, z + 0.72]} look={{ color: DARK_WOOD_HEX, roughness: 0.55 }} />
      <Box size={[2.7, 0.06, 0.7]} position={[0, 0.45, z + 0.72]} look={{ color: '#cdc0aa', roughness: 0.4 }} />
      <Planter at={[-2.15, z + 0.95]} scale={0.95} />
      <Planter at={[2.15, z + 0.95]} scale={0.95} />
    </group>
  );
}

/** The lobby's own ceiling: oak slats across it, with a line of light between. */
function LobbyCeiling() {
  const from = ROOMS_NEAR + 0.5;
  const to = CLINIC_NEAR - 0.9;
  const count = 18;
  const pitch = (to - from) / count;
  const light = { color: '#ffe3bd', emissive: '#ffd9a8', emissiveIntensity: 0.9 };
  return (
    <group>
      {Array.from({ length: count }, (_, index) => (
        <Box
          key={`lobby-slat-${index}`}
          size={[OUTER_X * 2 - 1.4, 0.07, Math.min(0.18, pitch * 0.68)]}
          position={[0, WALL_H - 0.085, from + pitch / 2 + index * pitch]}
          look={{ color: WOOD_HEX, roughness: 0.55 }}
        />
      ))}
      {[-6.4, -2.4, 2.4, 6.4].map((x) => (
        <Box
          key={`lobby-line-${x}`}
          size={[0.05, 0.03, to - from]}
          position={[x, WALL_H - 0.15, (from + to) / 2]}
          look={light}
        />
      ))}
    </group>
  );
}

/**
 * The corridor's recessed downlights: two rows of real fixtures under the timber
 * slats, each with the pool of light it throws on the floor. The pools are
 * painted rather than cast by a light of their own, so a corridor lined with
 * downlights reads as a properly lit corridor and stays cheap on a phone.
 */
const DOWNLIGHT_Z = [11.5, 7.5, 3.5, -0.5, -4.5, -8.5, -12.5, -16.5, -20.5];

const RecessedDownlights = memo(function RecessedDownlights() {
  const trim = { color: '#8b8274', roughness: 0.45, metalness: 0.25 };
  const lens = { color: '#fff2d6', emissive: '#ffdfae', emissiveIntensity: 1.5 };

  return (
    <group>
      {[-1.55, 1.55].map((x) =>
        DOWNLIGHT_Z.map((z) => (
          <group key={`downlight-${x}-${z}`}>
            <Cylinder radius={0.099} height={0.02} segments={22} position={[x, WALL_H - 0.138, z]} look={trim} />
            <Cylinder radius={0.075} height={0.016} segments={22} position={[x, WALL_H - 0.154, z]} look={lens} />
            <mesh position={[x, 0.028, z]} rotation={[-Math.PI / 2, 0, 0]} material={lightPool('#ffe3b8', 0.26)}>
              <circleGeometry args={[1.05, 26]} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
});

function ClinicShellInner({ lang }: { lang: LocaleCode }) {
  const length = CLINIC_NEAR - CLINIC_FAR;
  const midZ = (CLINIC_NEAR + CLINIC_FAR) / 2;
  const width = OUTER_X * 2;
  const lobbyDepth = CLINIC_NEAR - ROOMS_NEAR;
  const lobbyZ = (CLINIC_NEAR + ROOMS_NEAR) / 2;
  const corridorLength = ROOMS_NEAR - CLINIC_FAR;
  const corridorZ = (ROOMS_NEAR + CLINIC_FAR) / 2;
  const gold = { color: CHAMPAGNE_HEX, metalness: 0.65, roughness: 0.3 };
  const cove = { color: '#ffe3bd', emissive: '#ffd9a8', emissiveIntensity: 0.6 };

  return (
    <group>
      {/*
        The stone under the rooms, the oak along the corridor and the lobby.
        The boards are measured in metres from the building itself, so the
        corridor and the lobby are one continuous floor: the planks run on
        through the entrance instead of restarting at the joint.
      */}
      <Slab size={[width + 0.6, length + 0.6]} position={[0, 0, midZ]} look={{ color: FLOOR_HEX, roughness: 0.85 }} />
      <Surfaced
        size={[CORRIDOR_HALF * 2, corridorLength]}
        position={[0, 0.018, corridorZ]}
        material={oakFloor()}
        metres={{ tile: 2.4, alongZ: true }}
      />
      <Surfaced
        size={[width + 0.6, lobbyDepth]}
        position={[0, 0.018, lobbyZ]}
        material={oakFloor()}
        metres={{ tile: 2.4, alongZ: true }}
      />

      {/* A slightly deeper oak walk between two brass inlay lines. */}
      <Surfaced
        size={[1.5, corridorLength - 1.2]}
        position={[0, 0.021, corridorZ]}
        material={runnerFloor()}
        metres={{ tile: 2.4, alongZ: true }}
      />
      {[-0.81, 0.81].map((x) => (
        <Box
          key={`inlay-${x}`}
          size={[0.028, 0.008, corridorLength - 1.2]}
          position={[x, 0.0242, corridorZ]}
          look={gold}
        />
      ))}

      {/* The entrance threshold in honed travertine, flush with the oak. */}
      <Surfaced
        size={[width, 1.5]}
        position={[0, 0.0235, CLINIC_NEAR - 1]}
        material={travertineSurface()}
        metres={{ tile: 1.2 }}
      />
      <Box size={[width, 0.012, 0.06]} position={[0, 0.0235, CLINIC_NEAR - 1.78]} look={gold} />

      {/* A champagne strip across the corridor mouth, where the lobby begins. */}
      <Box size={[CORRIDOR_HALF * 2, 0.009, 0.05]} position={[0, 0.0238, ROOMS_NEAR]} look={gold} />

      {/* The ceiling: a warm ivory soffit, walnut slats and the light lines. */}
      <Slab
        size={[width + 0.6, length + 0.6]}
        position={[0, WALL_H + 0.02, midZ]}
        look={{ color: CEILING_HEX, roughness: 1 }}
        down
      />

      {/* The cove lights that wash the corridor walls, warm and indirect. */}
      {[-1, 1].map((side) => (
        <Box
          key={`cove-${side}`}
          size={[0.05, 0.03, corridorLength]}
          position={[side * (CORRIDOR_HALF - 0.22), WALL_H - 0.18, corridorZ]}
          look={cove}
        />
      ))}

      {/* Recessed light lines between the ceiling slats. */}
      {[-1.295, 0.005, 1.305].map((x) => (
        <Box key={`line-${x}`} size={[0.05, 0.03, length - 1.6]} position={[x, WALL_H - 0.1, midZ]} look={cove} />
      ))}

      <RecessedDownlights />

      {/* The wall between the lobby and the rooms, and the entrance wall. */}
      {[-1, 1].map((side) => (
        <group key={`lobby-walls-${side}`}>
          <Box size={[8, WALL_H, 0.18]} position={[side * 7, WALL_H / 2, ROOMS_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[8, WALL_H, 0.18]} position={[side * 7, WALL_H / 2, CLINIC_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[0.18, 1.1, 4]} position={[side * OUTER_X, 0.55, lobbyZ]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[0.18, 0.8, 4]} position={[side * OUTER_X, 3, lobbyZ]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Surfaced
            size={[8, 1.1]}
            tile={1.2}
            position={[side * 7, 0.55, ROOMS_NEAR + 0.13]}
            rotation={[0, 0, 0]}
            material={travertineSurface()}
          />
          <Box size={[8, 0.026, 0.05]} position={[side * 7, 1.115, ROOMS_NEAR + 0.14]} look={gold} />
          {[-1, 1].map((edge) => (
            <Box
              key={`lobby-outer-${edge}`}
              size={[0.18, WALL_H, 2]}
              position={[side * OUTER_X, WALL_H / 2, lobbyZ + edge * 3]}
              look={{ color: PLASTER_HEX, roughness: 1 }}
            />
          ))}
          <Pane size={[4, 1.5]} position={[side * OUTER_X, 1.85, lobbyZ]} rotation={[0, (side * Math.PI) / 2, 0]} opacity={0.1} />
          <Daylight
            size={[4.1, 1.6]}
            position={[side * 11.24, 1.85, lobbyZ]}
            rotation={[0, (-side * Math.PI) / 2, 0]}
          />
          <Box size={[0.22, 0.08, 4.1]} position={[side * OUTER_X, 1.1, lobbyZ]} look={{ color: DARK_WOOD_HEX }} />
        </group>
      ))}

      {/* A walnut slat wall on the lobby side, and the warm ceiling coves. */}
      <group>
        <Box size={[2.3, 2.1, 0.05]} position={[-5.8, 2.2, ROOMS_NEAR + 0.15]} look={{ color: DARK_WOOD_HEX, roughness: 0.52 }} />
        <Box size={[0.03, 2.14, 0.07]} position={[-7, 2.2, ROOMS_NEAR + 0.16]} look={gold} />
        <Box size={[0.03, 2.14, 0.07]} position={[-4.6, 2.2, ROOMS_NEAR + 0.16]} look={gold} />
      </group>
      {[-4.9, 4.9].map((x) => (
        <Box key={`lobby-cove-${x}`} size={[0.05, 0.03, lobbyDepth - 1]} position={[x, WALL_H - 0.17, lobbyZ]} look={cove} />
      ))}

      <CorridorEnd />
      <LobbyCeiling />

      {/* The far wall closes the corridor and the entrance closes the lobby. */}
      <Box size={[6, 0.5, 0.18]} position={[0, 3.15, CLINIC_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
      {[-2.8, 0, 2.8].map((x) => (
        <Box
          key={`entrance-post-${x}`}
          size={[0.12, 2.9, 0.16]}
          position={[x, 1.45, CLINIC_NEAR - 0.05]}
          look={gold}
        />
      ))}
      <Box size={[5.8, 0.12, 0.16]} position={[0, 2.95, CLINIC_NEAR - 0.05]} look={gold} />
      {[-1.4, 1.4].map((x) => (
        <Pane key={`entrance-glass-${x}`} size={[2.7, 2.8]} position={[x, 1.45, CLINIC_NEAR - 0.08]} opacity={0.12} />
      ))}
      <Daylight size={[5.4, 2.9]} position={[0, 1.5, CLINIC_NEAR + 0.3]} />
      <Box
        size={[3.4, 0.3, 0.05]}
        position={[0, 3.15, CLINIC_NEAR - 0.15]}
        look={{ color: '#ffe6bd', emissive: '#ffdcaa', emissiveIntensity: 0.8 }}
      />
      <Box
        size={[8, 0.04, 0.4]}
        position={[0, WALL_H - 0.24, CLINIC_NEAR - 0.9]}
        look={{ color: '#ffe3bd', emissive: '#ffd9a8', emissiveIntensity: 1 }}
      />

      {/* The lobby: reception, a welcome wall, seating and tall greenery. */}
      <ReceptionDesk />
      <WelcomeSign lang={lang} />
      {/*
        The lobby rug belongs under the lounge seating, not in the entrance.
        It was a flat 4.4 x 2.6 m box at [0, 18], which put it across the
        entrance camera's near field at x -2.2..2.2, z 16.7..19.3, and in the
        entrance render it read as a green patch on the floor rather than a rug.
        The armchairs sit at x -8.4 and the coffee table at -6.6, so the rug is
        moved to hold that seating instead, and the whole visible entrance floor
        is the oak.
      */}
      <Rug at={[-7.3, 17]} size={[4.6, 4.2]} color="#3b4a40" />
      <Armchair at={[-8.4, 15.6]} facing={Math.PI / 2} color="#4d5b4f" />
      <Armchair at={[-8.4, 18.4]} facing={Math.PI / 2} color="#4d5b4f" />
      <CoffeeTable at={[-6.6, 17]} />
      <Planter at={[-5.2, 19.5]} scale={1.15} />
      <Planter at={[5.2, 19.5]} scale={1.15} />
      <Plant at={[-9.6, 20.2]} scale={0.9} />
      <Plant at={[9.6, 13.6]} scale={0.9} />
      <Box size={[2.6, 0.85, 0.06]} position={[-9.5, 2.1, 18]} look={{ color: '#c9bda0', roughness: 1 }} />

      {/* The planters that bring the living rhythm into the corridor itself. */}
      {[4.5, -4, -12.5].map((z) => (
        <group key={`pair-${z}`}>
          <Planter at={[-2.42, z]} scale={0.86} />
          <Planter at={[2.42, z]} scale={0.86} />
        </group>
      ))}

      <pointLight position={[0, WALL_H - 0.35, lobbyZ]} intensity={22} distance={24} color="#ffeccc" />
      {[6, -12].map((z) => (
        <pointLight key={`corridor-light-${z}`} position={[0, WALL_H - 0.35, z]} intensity={15} distance={23} color="#ffe6c2" />
      ))}
    </group>
  );
}

const ClinicShell = memo(ClinicShellInner);

/* ------------------------------------------------------------------- camera */

/* -------------------------------------------------------------------- scene */

function ClinicAssets({ profile }: { profile: 'high' | 'balanced' | 'low' }) {
  const gl = useThree((state) => state.gl);
  const held = useRef<PsychologistAsset[]>([]);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const retain = useCallback((asset: PsychologistAsset | null) => {
    if (!asset || held.current.includes(asset)) return;
    retainPsychologistAsset(asset);
    held.current = [...held.current, asset];
    requestClinicShadowRefresh();
  }, []);
  useEffect(() => {
    let alive = true;
    loadPsychologistAsset(gl, profileRef.current).then((asset) => {
      if (alive) retain(asset);
    });
    const unsubscribe = subscribePsychologistUpgrade((upgraded) => {
      if (alive) retain(upgraded);
    });
    return () => {
      alive = false;
      unsubscribe();
      for (const asset of held.current) releasePsychologistAsset(asset);
      held.current = [];
    };
  }, [gl, retain]);
  return null;
}

function ClinicFrameScheduler({
  profile,
  mountedKey,
  activeRoomId,
  player,
}: {
  profile: 'high' | 'balanced' | 'low';
  mountedKey: string;
  activeRoomId: string | null;
  player: ClinicPlayer;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const lastSig = useRef('');
  const settle = useRef(3);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    settle.current = 3;
  }, [gl, profile, mountedKey, activeRoomId]);

  // Warm the next room's shaders after a mount change instead of on the frame
  // the visitor walks through its door.
  useEffect(() => {
    const timer = window.setTimeout(() => requestClinicCompile(), 260);
    return () => window.clearTimeout(timer);
  }, [mountedKey, activeRoomId, profile]);

  useFrame(() => {
    const signature = `${profile}|${mountedKey}|${activeRoomId}|${player.seatPhase}|${player.roomId ?? ''}`;
    if (signature !== lastSig.current) {
      lastSig.current = signature;
      settle.current = Math.max(settle.current, 2);
    }
    let doorsMoving = false;
    for (const door of player.world.doors) {
      const state = player.doors[door.roomId];
      if (state && Math.abs(state.progress - state.target) > 0.002) {
        doorsMoving = true;
        break;
      }
    }
    const shadowRefresh = consumeClinicShadowRefresh();
    if (consumeClinicCompile() && profile !== 'low') {
      const renderer = gl as THREE.WebGLRenderer & {
        compileAsync?: (target: THREE.Scene, view: THREE.Camera) => Promise<unknown>;
      };
      if (renderer.compileAsync) renderer.compileAsync(scene, camera).catch(() => undefined);
    }
    if (doorsMoving || shadowRefresh || settle.current > 0) {
      if (settle.current > 0) settle.current -= 1;
      gl.shadowMap.needsUpdate = true;
    }
  });

  return null;
}

export default function RoomsScene({
  lang,
  profile,
  onRoomChange,
  onFailure,
  onQualityChange,
  onOpenChat,
}: {
  lang: LocaleCode;
  profile: Exclude<QualityProfile, 'accessible'>;
  onRoomChange?: (roomId: string | null) => void;
  onFailure?: () => void;
  onQualityChange?: (profile: Exclude<QualityProfile, 'accessible'>) => void;
  onOpenChat?: (roomId: string) => void;
}) {
  // Set the procedural-map resolution before any material of this clinic is built.
  setFinishQuality(profile);
  const quality = QUALITY_SETTINGS[profile];
  const [lost, setLost] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const world = useMemo(() => createClinicWorld(), []);
  const player = useMemo(() => new ClinicPlayer(world), [world]);
  const [audio] = useState(() => new ClinicAudio());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stickVisual = useRef<StickVisual>({ base: null, knob: null, zone: null });
  const [status, setStatus] = useState<PlayerStatus>(() => ({
    roomId: null,
    zone: 'lobby',
    nearDoor: null,
    nearSeatRoomId: null,
    seatPhase: 'standing',
    seatedRoomId: null,
    mounted: roomsToMount(player.x, player.z, profile, player.roomId).sort(),
  }));

  useEffect(
    () => () => {
      audio.stop();
      if (document.pointerLockElement && containerRef.current?.contains(document.pointerLockElement)) {
        document.exitPointerLock?.();
      }
    },
    [audio],
  );

  // Warm the procedural finish maps one at a time in idle slices while the
  // visitor is in reception, so a new room does not paint its textures on the
  // first frame of entry.
  useEffect(() => {
    const steps = finishWarmupSteps();
    let cancelled = false;
    let idleId: number | null = null;
    let timer: number | null = null;
    const view = window as unknown as {
      requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const run = () => {
      if (cancelled) return;
      const step = steps.shift();
      if (!step) return;
      step();
      schedule();
    };
    const schedule = () => {
      if (cancelled || steps.length === 0) return;
      if (typeof view.requestIdleCallback === 'function') {
        idleId = view.requestIdleCallback(() => {
          idleId = null;
          run();
        }, { timeout: 800 });
      } else {
        timer = window.setTimeout(() => {
          timer = null;
          run();
        }, 60);
      }
    };
    schedule();
    return () => {
      cancelled = true;
      if (idleId !== null && typeof view.cancelIdleCallback === 'function') view.cancelIdleCallback(idleId);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const sync = () => setIsTouch(query.matches);
    sync();
    query.addEventListener?.('change', sync);
    return () => query.removeEventListener?.('change', sync);
  }, []);

  const handleRoomChange = useCallback(
    (roomId: string | null) => {
      onRoomChange?.(roomId);
    },
    [onRoomChange],
  );
  const handleStatus = useCallback((next: PlayerStatus) => setStatus(next), []);
  const handleSign = useCallback(
    (id: string) => {
      player.toggleDoor(id);
    },
    [player],
  );
  const handlePointerLock = useCallback((locked: boolean) => setPointerLocked(locked), []);
  const handleEscape = useCallback(() => setControlsOpen(false), []);

  useClinicInput({
    container: containerRef,
    stickVisual,
    player,
    audio,
    enabled: !lost,
    onPointerLockChange: handlePointerLock,
    onEscape: handleEscape,
  });

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        data-testid="clinic-scene"
        className="clinic-surface relative h-[64vh] min-h-[420px] w-full select-none overflow-hidden rounded-[28px] border border-white/10 bg-[#07100f]"
        style={{
          touchAction: 'none',
          overscrollBehavior: 'contain',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
        onPointerDownCapture={() => {
          void audio.start();
        }}
      >
        {lost ? (
          <div
            role="alert"
            className="flex h-full w-full items-center justify-center bg-[#0a1310] px-6 text-center text-sm text-slate-200"
          >
            {lang === 'fa'
              ? 'پردازنده گرافیکی این نما را رها کرد. هشت اتاق از فهرست زیر باز و قابل استفاده‌اند.'
              : 'The graphics processor dropped this view. All eight rooms stay open in the list below.'}
          </div>
        ) : (
          <Canvas
            style={{ touchAction: 'none' }}
            shadows={quality.shadows}
            dpr={quality.dpr[1]}
            camera={{ position: [0, 1.62, 18.6], fov: 62, near: 0.05, far: 90 }}
            gl={{ antialias: quality.antialias, powerPreference: profile === 'high' ? 'high-performance' : 'default' }}
            onCreated={({ gl }) => {
              /*
               * One filmic curve for the whole clinic, with soft shadow edges and
               * an exposure that keeps the oak and the light lines from blowing
               * out: highlights roll off instead of clipping, so the wood keeps
               * its grain in the brightest part of the room.
               */
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.06;
              gl.shadowMap.type = THREE.PCFSoftShadowMap;
              if (gl.outputColorSpace !== THREE.SRGBColorSpace) {
                gl.outputColorSpace = THREE.SRGBColorSpace;
              }
              // A phone can lose the WebGL context under memory pressure; say so
              // instead of leaving a black canvas behind.
              gl.domElement.addEventListener('webglcontextlost', (event) => {
                event.preventDefault();
                setLost(true);
                onFailure?.();
              });
            }}
          >
            <color attach="background" args={['#101410']} />
            <fog attach="fog" args={['#101410', 36, 84]} />
            <RenderScaleSync profile={profile} />
            <QualityWatcher profile={profile} onChange={onQualityChange ?? keepProfile} />
            <ClinicMetrics profile={profile} player={player} />
            <ClinicAssets profile={profile} />
            <ClinicFrameScheduler
              profile={profile}
              mountedKey={status.mounted.join(',')}
              activeRoomId={status.roomId}
              player={player}
            />
            <StudioLight
              intensity={profile === 'high' ? 0.74 : profile === 'balanced' ? 0.6 : 0.44}
            />
            {/*
              A cinematic two-source balance: a warm key from the window side, a
              cooler fill from the opposite side, low ambient and hemisphere
              spill, and each room's own practical spot and ceiling light. The
              shadows only exist where the profile pays for them, and use the
              profile's own map size.
            */}
            <ambientLight intensity={0.22} color="#fff2e1" />
            <hemisphereLight args={['#fff0dc', '#23251f', 0.4]} />
            <directionalLight
              position={[10, 16, 12]}
              intensity={1.5}
              color="#ffeed5"
              castShadow={profile === 'high'}
              shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
              shadow-bias={-0.0004}
              shadow-normalBias={0.02}
              shadow-camera-left={-16}
              shadow-camera-right={16}
              shadow-camera-top={26}
              shadow-camera-bottom={-26}
            />
            <directionalLight position={[-12, 9, -10]} intensity={0.36} color="#dbe8f2" />
            <SlatCeiling />
            <StaticBatch key={`shell-${lang}`} chunkSize={4}>
              <ClinicShell lang={lang} />
            </StaticBatch>
            {ROOMS.map((room) => (
              <Room
                key={room.id}
                room={room}
                side={roomSide(room.id)}
                slot={roomSlot(room.id)}
                active={status.roomId === room.id}
                occupied={status.mounted.includes(room.id)}
                detail={profile === 'high' ? 1 : profile === 'balanced' ? 0.85 : 0.45}
                shadows={quality.shadows}
                shadowMapSize={quality.shadowMapSize}
                onEnter={handleSign}
                player={player}
              />
            ))}
            <PlayerRig
              player={player}
              audio={audio}
              profile={profile}
              onRoomChange={handleRoomChange}
              onStatus={handleStatus}
            />
          </Canvas>
        )}

        {!lost && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[5]"
            style={{
              background: 'radial-gradient(ellipse at center, transparent 52%, rgba(3, 8, 7, 0.42) 100%)',
              boxShadow: 'inset 0 0 96px rgba(0, 0, 0, 0.35)',
            }}
          />
        )}

        {!lost && (
          <ClinicHud
            lang={lang}
            player={player}
            audio={audio}
            status={status}
            isTouch={isTouch}
            pointerLocked={pointerLocked}
            controlsOpen={controlsOpen}
            onControlsOpen={setControlsOpen}
            onStartConversation={onOpenChat}
            stickVisual={stickVisual}
          />
        )}
      </div>
    </div>
  );
}
