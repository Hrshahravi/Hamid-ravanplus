import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { LocaleCode } from '../../types/mindsync';
import { QUALITY_SETTINGS, QualityProfile } from '../quality';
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
 */

const FLOOR_HEX = '#19221e';
const CORRIDOR_HEX = '#223029';
const WALL_HEX = '#33423a';
const PLASTER_HEX = '#bfb49d';
const WOOD_HEX = '#4d3b2a';
const DARK_WOOD_HEX = '#2f2519';
const METAL_HEX = '#5a655f';
const GLASS_HEX = '#cfe6ff';
const BOOK_HEXES = ['#8d5a4a', '#4a6b7d', '#7d7452', '#5b6b57', '#6b5a7d', '#8d7b4a'];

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

/** Daylight behind a window: sky over ground, so it reads as a view and not a glow. */
function Daylight({ size, position, rotation }: { size: Pair; position: Vec3; rotation?: Vec3 }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, size[1] * 0.19, 0]}>
        <planeGeometry args={[size[0], size[1] * 0.62]} />
        <meshBasicMaterial color="#cfdde4" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -size[1] * 0.31, 0]}>
        <planeGeometry args={[size[0], size[1] * 0.38]} />
        <meshBasicMaterial color="#8e9c93" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ furniture */

function Armchair({ at, facing, color = '#46584e' }: { at: Pair; facing: number; color?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[0.84, 0.18, 0.82]} position={[0, 0.42, 0]} look={{ color }} />
      <Box size={[0.84, 0.72, 0.16]} position={[0, 0.79, -0.33]} look={{ color }} />
      <Box size={[0.15, 0.3, 0.82]} position={[-0.35, 0.58, 0]} look={{ color }} />
      <Box size={[0.15, 0.3, 0.82]} position={[0.35, 0.58, 0]} look={{ color }} />
      {[[-0.33, -0.3], [0.33, -0.3], [-0.33, 0.3], [0.33, 0.3]].map(([x, z]) => (
        <Box key={`${x}-${z}`} size={[0.07, 0.34, 0.07]} position={[x, 0.17, z]} look={{ color: DARK_WOOD_HEX }} />
      ))}
    </group>
  );
}

function Chair({ at, facing, color = '#4d5f53' }: { at: Pair; facing: number; color?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[0.46, 0.09, 0.46]} position={[0, 0.45, 0]} look={{ color }} />
      <Box size={[0.44, 0.5, 0.09]} position={[0, 0.72, -0.19]} look={{ color }} />
      {[[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].map(([x, z]) => (
        <Box key={`${x}-${z}`} size={[0.05, 0.45, 0.05]} position={[x, 0.22, z]} look={{ color: DARK_WOOD_HEX }} />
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
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[2.3, 0.34, 0.95]} position={[0, 0.18, 0]} look={{ color: DARK_WOOD_HEX }} />
      {[-0.68, 0, 0.68].map((x) => (
        <Box key={x} size={[0.66, 0.18, 0.85]} position={[x, 0.42, 0.02]} look={{ color }} />
      ))}
      <Box size={[2.3, 0.66, 0.2]} position={[0, 0.66, -0.37]} look={{ color }} />
      <Box size={[0.18, 0.54, 0.95]} position={[-1.06, 0.46, 0]} look={{ color }} />
      <Box size={[0.18, 0.54, 0.95]} position={[1.06, 0.46, 0]} look={{ color }} />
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
      <Cylinder radius={radius} height={0.07} position={[0, height, 0]} look={{ color: topHex }} />
      <Cylinder radius={0.07} height={height} position={[0, height / 2, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.4 }} />
      <Cylinder radius={0.3} height={0.04} position={[0, 0.02, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.4 }} />
    </group>
  );
}

function CoffeeTable({ at }: { at: Pair }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Box size={[1.7, 0.08, 0.95]} position={[0, 0.4, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[1.5, 0.05, 0.78]} position={[0, 0.18, 0]} look={{ color: DARK_WOOD_HEX }} />
      {[[-0.75, -0.38], [0.75, -0.38], [-0.75, 0.38], [0.75, 0.38]].map(([x, z]) => (
        <Box key={`${x}-${z}`} size={[0.06, 0.4, 0.06]} position={[x, 0.2, z]} look={{ color: DARK_WOOD_HEX }} />
      ))}
    </group>
  );
}

function SideTable({ at }: { at: Pair }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Box size={[0.56, 0.06, 0.5]} position={[0, 0.48, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[0.08, 0.46, 0.08]} position={[0, 0.24, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.45 }} />
      <Box size={[0.34, 0.04, 0.34]} position={[0, 0.02, 0]} look={{ color: METAL_HEX, metalness: 0.5, roughness: 0.45 }} />
    </group>
  );
}

function Desk({ at, facing }: { at: Pair; facing: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Box size={[2.2, 0.08, 0.9]} position={[0, 0.74, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[0.07, 0.7, 0.84]} position={[-1.02, 0.37, 0]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.07, 0.7, 0.84]} position={[1.02, 0.37, 0]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[1.9, 0.5, 0.05]} position={[0, 0.5, -0.4]} look={{ color: DARK_WOOD_HEX }} />
      <Box size={[0.5, 0.62, 0.72]} position={[0.72, 0.4, 0.02]} look={{ color: '#5b5244' }} />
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

/* -------------------------------------------------------------------- rooms */

interface Frame {
  /** Distance from the corridor wall into this room. */
  into: (distance: number) => number;
  zc: number;
  side: -1 | 1;
  accent: string;
}

function KidsInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const centre: Pair = [into(4.3), zc];
  return (
    <group>
      <Rug at={centre} size={[4.4, 3.6]} color="#3a4a3c" />
      <RoundTable at={centre} radius={0.6} height={0.48} />
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = (index / 5) * Math.PI * 2 + Math.PI / 5;
        return (
          <Stool
            key={index}
            at={[centre[0] + Math.cos(angle) * 1.25, centre[1] + Math.sin(angle) * 1.25]}
            color="#c8a44e"
          />
        );
      })}
      <Bookcase at={[into(7.6), zc - 2.5]} facing={(-side * Math.PI) / 2} width={1.4} height={1.5} />
      <Cushion at={[into(2.5), zc + 1.7]} color={accent} />
      <Cushion at={[into(2.5), zc - 1.7]} color="#6f9a6f" />
      <Rug at={[into(1.6), zc + 3.1]} size={[1.3, 1.6]} color="#5c7f52" />
      <Plant at={[into(2.5), zc - 3.3]} scale={0.9} />
      <ArtPanel at={[into(7.86), 2.05, zc - 3.15]} side={side} color={accent} size={[1.3, 0.8]} />
    </group>
  );
}

function AssessmentInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(5.2), zc]} size={[3.6, 3.2]} color="#2f3c40" />
      <Desk at={[into(6.2), zc]} facing={facingCorridor} />
      <Monitor at={[into(6.35), zc]} side={side} />
      <Chair at={[into(7.4), zc - 0.6]} facing={facingCorridor} color="#3e4f56" />
      <Chair at={[into(4.4), zc + 0.7]} facing={facingOuter} color="#56707a" />
      <Box size={[0.6, 1.35, 0.9]} position={[into(7.7), 0.68, zc + 2.9]} look={{ color: '#5a6a68', roughness: 0.6 }} />
      <Bookcase at={[into(7.6), zc - 2.9]} facing={facingCorridor} width={1.4} />
      <FloorLamp at={[into(2.6), zc + 3.2]} color="#e6dcc4" />
      <Plant at={[into(2.5), zc - 3.4]} scale={0.85} />
      <ArtPanel at={[into(7.86), 2.2, zc - 3.15]} side={side} color={accent} size={[1.1, 0.75]} />
    </group>
  );
}

function PairChairsInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const x = into(4.4);
  return (
    <group>
      <Rug at={[x, zc]} size={[3.8, 3.8]} color="#33413a" />
      <Armchair at={[x, zc - 1.6]} facing={0} color="#46604f" />
      <Armchair at={[x, zc + 1.6]} facing={Math.PI} color="#46604f" />
      <RoundTable at={[into(5.9), zc]} radius={0.3} height={0.52} />
      <FloorLamp at={[into(5.9), zc + 0.62]} color="#ffe6bb" />
      <Plant at={[into(2.5), zc - 3.3]} />
      <ArtPanel at={[into(7.86), 2.0, zc - 3.15]} side={side} color={accent} size={[1.4, 0.9]} />
    </group>
  );
}

function FamilyInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.6), zc - 0.4]} size={[4.4, 3.6]} color="#3f362d" />
      <Sofa at={[into(6.9), zc - 0.6]} facing={facingCorridor} color="#5f6350" />
      <Armchair at={[into(3.4), zc - 0.6]} facing={facingOuter} color="#6a6151" />
      <CoffeeTable at={[into(5.1), zc - 0.6]} />
      <Stool at={[into(6.4), zc + 2.2]} color={accent} />
      <SideTable at={[into(2.6), zc - 2.9]} />
      <Plant at={[into(2.5), zc + 3.2]} scale={0.95} />
      <ArtPanel at={[into(7.86), 2.05, zc - 3.15]} side={side} color={accent} size={[1.5, 0.9]} />
    </group>
  );
}

function SoftPlatformInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const x = into(5);
  return (
    <group>
      <Rug at={[into(5.2), zc]} size={[4.2, 4.2]} color="#3a3345" />
      <Box size={[2.6, 0.36, 2.4]} position={[x, 0.18, zc]} look={{ color: '#4a4159' }} />
      {[[-0.8, -0.7], [0.7, -0.6], [-0.6, 0.7], [0.8, 0.75]].map(([dx, dz]) => (
        <Cushion key={`${dx}-${dz}`} at={[x + dx, zc + dz]} color={accent} scale={0.85} />
      ))}
      <FoldingScreen at={[into(7.3), zc + 2.5]} facing={(-side * Math.PI) / 2} color="#6b5f7a" />
      <SideTable at={[into(7.2), zc - 2.9]} />
      <FloorLamp at={[into(2.6), zc - 3.2]} color="#f0e2ff" />
      <Plant at={[into(2.5), zc + 3.2]} scale={0.8} leaf="#6f8f7a" />
    </group>
  );
}

function CalmInterior({ frame }: { frame: Frame }) {
  const { into, zc, accent } = frame;
  const x = into(4.2);
  return (
    <group>
      <Rug at={[x, zc]} size={[4.2, 4.8]} color="#39402f" />
      <Mat at={[x - 0.72, zc - 1.3]} color="#6e7f56" />
      <Mat at={[x + 0.72, zc + 1.3]} color="#7f6e56" />
      <Cushion at={[into(6.9), zc - 0.4]} color={accent} scale={0.9} />
      <Cushion at={[into(6.9), zc + 0.9]} color="#8f9a62" scale={0.8} />
      <RoundTable at={[into(7.2), zc - 2.9]} radius={0.3} height={0.42} />
      <Ball
        radius={0.16}
        position={[into(7.2), 0.6, zc - 2.9]}
        look={{ color: '#e8d9a0', emissive: '#e8d9a0', emissiveIntensity: 1.2 }}
      />
      <FloorLamp at={[into(2.6), zc - 3.3]} color="#fff0c9" />
      <Plant at={[into(2.5), zc + 3.3]} scale={0.9} />
    </group>
  );
}

function ReadingInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const facingOuter = (side * Math.PI) / 2;
  return (
    <group>
      <Rug at={[into(4.4), zc]} size={[3.4, 3.8]} color="#2b3a37" />
      <Bookcase at={[into(7.5), zc - 2.9]} facing={facingCorridor} width={1.6} height={2.1} />
      <Bookcase at={[into(7.5), zc + 2.9]} facing={facingCorridor} width={1.6} height={2.1} />
      <Armchair at={[into(4.3), zc]} facing={facingOuter} color="#4f6159" />
      <SideTable at={[into(3.2), zc + 1.2]} />
      <FloorLamp at={[into(3.0), zc - 1.7]} color="#e9fbf7" />
      <Plant at={[into(2.5), zc + 3.4]} scale={0.9} />
      <ArtPanel at={[into(7.86), 2.4, zc - 3.15]} side={side} color={accent} size={[1.1, 0.65]} />
    </group>
  );
}

function GroupInterior({ frame }: { frame: Frame }) {
  const { into, zc, side, accent } = frame;
  const centre: Pair = [into(4.9), zc];
  return (
    <group>
      <Rug at={centre} size={[4.6, 4.6]} color="#2f3a2a" />
      <RoundTable at={centre} radius={1.3} height={0.74} topHex="#5b4a33" />
      {[0, 1, 2, 3, 4, 5].map((index) => {
        const angle = (index / 6) * Math.PI * 2;
        const x = centre[0] + Math.cos(angle) * 2;
        const z = centre[1] + Math.sin(angle) * 2;
        return <Chair key={index} at={[x, z]} facing={Math.atan2(centre[0] - x, centre[1] - z)} color="#4a5c47" />;
      })}
      <Whiteboard at={[into(7.84), zc]} facing={(-side * Math.PI) / 2} accent={accent} />
      <SideTable at={[into(6.6), zc - 3.2]} />
      <WallClock at={[into(7.95), zc + 3.3]} side={side} />
      <Plant at={[into(2.5), zc + 3.3]} scale={0.95} leaf="#6f9a5f" />
      <ArtPanel at={[into(7.86), 1.95, zc - 3.15]} side={side} color={accent} size={[1.0, 0.7]} />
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
    case 'soft-platform':
      return <SoftPlatformInterior frame={frame} />;
    case 'calm-mat':
      return <CalmInterior frame={frame} />;
    case 'reading-shelves':
      return <ReadingInterior frame={frame} />;
    case 'group-table':
      return <GroupInterior frame={frame} />;
  }
}

function Room({
  room,
  side,
  slot,
  active,
  onEnter,
}: {
  room: RoomDefinition;
  side: -1 | 1;
  slot: number;
  active: boolean;
  onEnter: () => void;
}) {
  const zc = roomCenterZ(slot);
  const half = ROOM_DEPTH / 2;
  const into = (distance: number) => side * (CORRIDOR_HALF + distance);
  const wallX = side * CORRIDOR_HALF;
  const outerX = side * OUTER_X;
  const doorZ = zc + 2.2;
  const windowZ = zc - 2;
  const privateRoom = room.furniture === 'soft-platform';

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

  const frame: Frame = { into, zc, side, accent: room.accentHex };

  return (
    <group>
      <Slab
        size={[OUTER_X - CORRIDOR_HALF, ROOM_DEPTH]}
        position={[into(4), 0.01, zc]}
        look={{ color: room.floorHex, roughness: 0.75 }}
      />

      {corridorWall.map((piece) => (
        <Box key={piece.position.join()} size={piece.size} position={piece.position} look={{ color: WALL_HEX, roughness: 0.95 }} />
      ))}
      {outerWall.map((piece) => (
        <Box key={piece.position.join()} size={piece.size} position={piece.position} look={{ color: PLASTER_HEX, roughness: 1 }} />
      ))}

      {/* The far partition of this room, shared with the room beyond it. */}
      <Box
        size={[OUTER_X - CORRIDOR_HALF, WALL_H, 0.18]}
        position={[into(4), WALL_H / 2, zc - half]}
        look={{ color: PLASTER_HEX, roughness: 1 }}
      />

      {/* Skirting along the corridor wall. */}
      <Box size={[0.06, 0.1, ROOM_DEPTH]} position={[into(0.03), 0.05, zc]} look={{ color: '#1d2622' }} />

      {/* Window to the corridor: the room is visible from the corridor. */}
      <Pane size={[2.6, 1.5]} position={[wallX, 1.75, windowZ]} rotation={[0, (side * Math.PI) / 2, 0]} opacity={privateRoom ? 0.42 : 0.16} />
      <Box size={[0.2, 0.08, 2.7]} position={[wallX, 1, windowZ]} look={{ color: '#3a4640' }} />
      <Box size={[0.2, 1.5, 0.07]} position={[wallX, 1.75, windowZ]} look={{ color: '#3a4640' }} />

      {/* Glass door, its frame, the handle and the lit sign above it. */}
      <Pane size={[1.7, 1.95]} position={[wallX, 1.05, doorZ]} rotation={[0, (side * Math.PI) / 2, 0]} opacity={0.06} />
      <Box size={[0.2, 2.1, 0.12]} position={[wallX, 1.05, doorZ - 0.9]} look={{ color: '#3a4640' }} />
      <Box size={[0.2, 2.1, 0.12]} position={[wallX, 1.05, doorZ + 0.9]} look={{ color: '#3a4640' }} />
      <Box size={[0.2, 0.12, 1.92]} position={[wallX, 2.16, doorZ]} look={{ color: '#3a4640' }} />
      <Box size={[0.06, 0.06, 0.32]} position={[into(0.06), 1.05, doorZ - 0.6]} look={{ color: METAL_HEX, metalness: 0.7, roughness: 0.35 }} />
      <Box
        size={[0.05, 0.09, 1.5]}
        position={[into(0.11), 2.3, doorZ]}
        look={{ color: room.accentHex, emissive: room.accentHex, emissiveIntensity: 1.6 }}
      />

      {/* Window to the outside, the daylight behind it and its curtains. */}
      <Pane size={[3.8, 1.5]} position={[outerX, 1.85, zc]} rotation={[0, (side * Math.PI) / 2, 0]} opacity={0.1} />
      <Daylight size={[3.9, 1.6]} position={[side * 11.24, 1.85, zc]} rotation={[0, (-side * Math.PI) / 2, 0]} />
      <Box size={[0.2, 1.5, 0.07]} position={[outerX, 1.85, zc]} look={{ color: '#3a4640' }} />
      {[-0.95, 0.95].map((offset) => (
        <Box key={offset} size={[0.2, 1.5, 0.07]} position={[outerX, 1.85, zc + offset]} look={{ color: '#3a4640' }} />
      ))}
      <Box size={[0.22, 0.08, 4]} position={[outerX, 1.1, zc]} look={{ color: '#3a4640' }} />
      {[-1.62, 1.62].map((offset) => (
        <Box key={`curtain-${offset}`} size={[0.04, 1.9, 0.9]} position={[into(7.6), 1.9, zc + offset]} look={{ color: '#b9ab92', roughness: 1 }} />
      ))}

      <Interior room={room} frame={frame} />

      {/* The room's own recessed light and its warm pool of light. */}
      <Box
        size={[1.8, 0.05, 1.8]}
        position={[into(4), 3.33, zc]}
        look={{ color: room.lightHex, emissive: room.lightHex, emissiveIntensity: 1.1 }}
      />
      <pointLight position={[into(4), 3, zc]} intensity={active ? 24 : 17} distance={15} color={room.lightHex} />

      {/* The doorway: one tap on the corridor side steps in, one more steps out. */}
      <mesh
        position={[into(-0.16), 1.2, doorZ]}
        rotation={[0, (side * Math.PI) / 2, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onEnter();
        }}
      >
        <planeGeometry args={[2.4, 2.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------- clinic */

function ReceptionDesk() {
  return (
    <group position={[6.2, 0, 14.4]}>
      <Box size={[3.6, 1, 0.8]} position={[0, 0.5, 0]} look={{ color: '#4a5a4f' }} />
      <Box size={[3.9, 0.09, 1]} position={[0, 1.05, 0]} look={{ color: WOOD_HEX }} />
      <Box size={[0.7, 0.16, 0.5]} position={[-0.9, 1.18, 0.1]} look={{ color: '#20272a' }} />
      <Box size={[0.9, 0.12, 0.62]} position={[0.7, 1.16, 0.05]} look={{ color: '#e7ede8', roughness: 0.7 }} />
      <Chair at={[0, -0.95]} facing={0} color="#40544a" />
      <Box
        size={[3.2, 0.9, 0.06]}
        position={[0, 2.15, -1.3]}
        look={{ color: '#dcefe4', emissive: '#a8d8c6', emissiveIntensity: 0.55 }}
      />
    </group>
  );
}

function ClinicShell() {
  const length = CLINIC_NEAR - CLINIC_FAR;
  const midZ = (CLINIC_NEAR + CLINIC_FAR) / 2;
  const width = OUTER_X * 2;
  const lobbyDepth = CLINIC_NEAR - ROOMS_NEAR;
  const lobbyZ = (CLINIC_NEAR + ROOMS_NEAR) / 2;

  return (
    <group>
      <Slab
        size={[width + 0.6, length + 0.6]}
        position={[0, 0, midZ]}
        look={{ color: FLOOR_HEX, roughness: 0.5, metalness: 0.2 }}
      />
      <Slab size={[CORRIDOR_HALF * 2, ROOMS_NEAR - CLINIC_FAR]} position={[0, 0.01, (ROOMS_NEAR + CLINIC_FAR) / 2]} look={{ color: CORRIDOR_HEX, roughness: 0.7 }} />
      <Slab size={[2.2, ROOMS_NEAR - CLINIC_FAR - 3]} position={[0, 0.02, (ROOMS_NEAR + CLINIC_FAR) / 2 - 0.6]} look={{ color: '#2f3d34', roughness: 1 }} />
      <Slab size={[width - 0.4, lobbyDepth]} position={[0, 0.01, lobbyZ]} look={{ color: '#2b3330', roughness: 0.45, metalness: 0.2 }} />
      <Slab size={[width + 0.6, length + 0.6]} position={[0, WALL_H + 0.02, midZ]} look={{ color: PLASTER_HEX, roughness: 1 }} down />

      {/* The wall between the lobby and the rooms, and the entrance wall. */}
      {[-1, 1].map((side) => (
        <group key={`lobby-walls-${side}`}>
          <Box size={[8, WALL_H, 0.18]} position={[side * 7, WALL_H / 2, ROOMS_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[8, WALL_H, 0.18]} position={[side * 7, WALL_H / 2, CLINIC_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[0.18, 1.1, 4]} position={[side * OUTER_X, 0.55, lobbyZ]} look={{ color: PLASTER_HEX, roughness: 1 }} />
          <Box size={[0.18, 0.8, 4]} position={[side * OUTER_X, 3, lobbyZ]} look={{ color: PLASTER_HEX, roughness: 1 }} />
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
        </group>
      ))}

      {/* The far wall closes the corridor: a niche, a bench and a plant. */}
      <Box size={[CORRIDOR_HALF * 2, WALL_H, 0.18]} position={[0, WALL_H / 2, CLINIC_FAR + 0.09]} look={{ color: WALL_HEX, roughness: 0.95 }} />
      <Box
        size={[2.4, 1.5, 0.05]}
        position={[0, 1.7, CLINIC_FAR + 0.2]}
        look={{ color: '#dcefe4', emissive: '#a8d8c6', emissiveIntensity: 0.5 }}
      />
      <Box size={[1.7, 0.45, 0.5]} position={[1.9, 0.23, CLINIC_FAR + 1.1]} look={{ color: WOOD_HEX }} />
      <Plant at={[-1.9, CLINIC_FAR + 1.2]} scale={0.95} />

      {/* The entrance: glass doors, a frame and the sign over them. */}
      <Box size={[6, 0.5, 0.18]} position={[0, 3.15, CLINIC_NEAR]} look={{ color: PLASTER_HEX, roughness: 1 }} />
      {[-2.8, 0, 2.8].map((x) => (
        <Box key={`entrance-post-${x}`} size={[0.12, 2.9, 0.16]} position={[x, 1.45, CLINIC_NEAR - 0.05]} look={{ color: METAL_HEX, metalness: 0.6, roughness: 0.4 }} />
      ))}
      <Box size={[5.8, 0.12, 0.16]} position={[0, 2.95, CLINIC_NEAR - 0.05]} look={{ color: METAL_HEX, metalness: 0.6, roughness: 0.4 }} />
      {[-1.4, 1.4].map((x) => (
        <Pane key={`entrance-glass-${x}`} size={[2.7, 2.8]} position={[x, 1.45, CLINIC_NEAR - 0.08]} opacity={0.12} />
      ))}
      <Daylight size={[5.4, 2.9]} position={[0, 1.5, CLINIC_NEAR + 0.3]} />
      <Box
        size={[3.4, 0.32, 0.06]}
        position={[0, 3.15, CLINIC_NEAR - 0.16]}
        look={{ color: '#dcefe4', emissive: '#a8d8c6', emissiveIntensity: 0.6 }}
      />

      {/* Ceiling light in the corridor, and the pool of light in the lobby. */}
      {[-17, -10.2, -3.4, 3.4, 10.2].map((z) => (
        <Box
          key={`cove-${z}`}
          size={[1.5, 0.05, 3.2]}
          position={[0, 3.3, z]}
          look={{ color: '#f3efe2', emissive: '#f3efe2', emissiveIntensity: 0.9 }}
        />
      ))}
      <pointLight position={[0, 3.1, lobbyZ]} intensity={30} distance={24} color="#ffeccc" />

      {/* The lobby: reception, a waiting corner and two plants. */}
      <ReceptionDesk />
      <Rug at={[0, 18]} size={[4.4, 2.6]} color="#3b4a40" />
      <Armchair at={[-8.4, 15.6]} facing={Math.PI / 2} color="#4d5b4f" />
      <Armchair at={[-8.4, 18.4]} facing={Math.PI / 2} color="#4d5b4f" />
      <CoffeeTable at={[-6.6, 17]} />
      <Plant at={[-9.6, 14.2]} scale={1.05} />
      <Plant at={[9.6, 20.1]} scale={1.05} />
      <Plant at={[-9.6, 20.2]} scale={0.9} />
      <Plant at={[9.6, 13.6]} scale={0.9} />
      <Box
        size={[2.6, 0.85, 0.06]}
        position={[-9.5, 2.1, 18]}
        look={{ color: '#c9bda0', roughness: 1 }}
      />
    </group>
  );
}

/* ------------------------------------------------------------------- camera */

type View = { kind: 'corridor'; slot: number } | { kind: 'room'; id: string };

function ClinicCamera({ view }: { view: View }) {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.5, 6));
  const slot = view.kind === 'corridor' ? view.slot : -1;
  const id = view.kind === 'room' ? view.id : '';

  const goal = useMemo(() => {
    const roomView =
      id === ''
        ? null
        : (() => {
            const side = roomSide(id);
            const z = roomCenterZ(roomSlot(id));
            return {
              position: new THREE.Vector3(side * 4, 1.68, z + 2.2),
              target: new THREE.Vector3(side * 8, 1.15, z - 0.8),
            };
          })();
    if (roomView) return roomView;
    const z = roomCenterZ(slot);
    return {
      position: new THREE.Vector3(0, 1.72, z + 3.8),
      target: new THREE.Vector3(0, 1.5, z - 8),
    };
  }, [slot, id]);

  useFrame((_, delta) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.position.x, 3, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.position.y, 3, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.position.z, 3, delta);
    look.current.lerp(goal.target, 1 - Math.exp(-3 * delta));
    camera.lookAt(look.current);
  });

  return null;
}

/* -------------------------------------------------------------------- scene */

export default function RoomsScene({
  lang,
  profile,
  activeRoomId,
  onSelect,
  onFailure,
}: {
  lang: LocaleCode;
  profile: Exclude<QualityProfile, 'accessible'>;
  activeRoomId: string | null;
  onSelect: (id: string | null) => void;
  onFailure?: () => void;
}) {
  const [slot, setSlot] = useState(0);
  const [lost, setLost] = useState(false);
  const quality = QUALITY_SETTINGS[profile];
  const activeRoom = activeRoomId ? ROOMS.find((room) => room.id === activeRoomId) ?? null : null;
  const view: View = activeRoom ? { kind: 'room', id: activeRoom.id } : { kind: 'corridor', slot };
  const place = activeRoom
    ? lang === 'fa'
      ? activeRoom.nameFa
      : activeRoom.nameEn
    : lang === 'fa'
      ? `راهرو · ایستگاه ${slot + 1} از ۴`
      : `Corridor · stop ${slot + 1} of 4`;

  return (
    <div className="space-y-3" data-testid="clinic-scene">
      <div className="relative h-[58vh] min-h-[360px] w-full overflow-hidden rounded-[28px] border border-white/10">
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
            shadows={quality.shadows}
            dpr={quality.dpr[1]}
            camera={{ position: [0, 1.75, 19.5], fov: 55, near: 0.1, far: 90 }}
            gl={{ antialias: quality.antialias, powerPreference: profile === 'high' ? 'high-performance' : 'default' }}
            onPointerMissed={() => onSelect(null)}
            onCreated={({ gl }) => {
              // A phone can lose the WebGL context under memory pressure; say so
              // instead of leaving a black canvas behind.
              gl.domElement.addEventListener('webglcontextlost', (event) => {
                event.preventDefault();
                setLost(true);
                onFailure?.();
              });
            }}
          >
            <color attach="background" args={['#0a1310']} />
            <fog attach="fog" args={['#0a1310', 36, 82]} />
            <ambientLight intensity={0.7} color="#f4ead8" />
            <hemisphereLight args={['#dfeaf2', '#1d2620', 0.45]} />
            <directionalLight
              position={[8, 16, 18]}
              intensity={0.85}
              color="#fff1d8"
              castShadow={quality.shadows}
              shadow-mapSize={[1024, 1024]}
              shadow-camera-left={-14}
              shadow-camera-right={14}
              shadow-camera-top={24}
              shadow-camera-bottom={-24}
            />
            <ClinicShell />
            {ROOMS.map((room) => (
              <Room
                key={room.id}
                room={room}
                side={roomSide(room.id)}
                slot={roomSlot(room.id)}
                active={room.id === activeRoomId}
                onEnter={() => onSelect(room.id === activeRoomId ? null : room.id)}
              />
            ))}
            <ClinicCamera view={view} />
          </Canvas>
        )}

        {/* The name stays in one short pill, so the room itself keeps the frame. */}
        <p className="pointer-events-none absolute inset-x-3 top-3 w-fit max-w-[70%] truncate rounded-xl border border-white/15 bg-[#07100f]/80 px-3 py-1.5 text-xs text-[var(--text-muted-warm)] backdrop-blur-xl">
          {place}
        </p>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setSlot((prev) => (prev + 3) % 4);
              }}
              data-testid="corridor-prev"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 bg-[#07100f]/70 px-3 text-sm text-slate-100 backdrop-blur-xl"
            >
              {lang === 'fa' ? 'قبلی' : 'Previous'}
            </button>
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setSlot((prev) => (prev + 1) % 4);
              }}
              data-testid="corridor-next"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 bg-[#07100f]/70 px-3 text-sm text-slate-100 backdrop-blur-xl"
            >
              {lang === 'fa' ? 'بعدی' : 'Next'}
            </button>
          </div>
          {activeRoom && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              data-testid="corridor-back"
              className="pointer-events-auto inline-flex min-h-[44px] items-center rounded-xl border border-white/20 bg-[#07100f]/70 px-3 text-sm text-slate-100 backdrop-blur-xl"
            >
              {lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the corridor'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
