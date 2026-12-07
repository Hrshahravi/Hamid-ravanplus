import { useMemo } from 'react';
import * as THREE from 'three';
import { RoomDefinition } from './roomsData';
import {
  ceilingPlaster,
  ceramicFor,
  feltPanel,
  glassSurface,
  litSurface,
  marbleSurface,
  microcementSurface,
  oakFloor,
  parquetFloor,
  plasterSurface,
  stoneFloor,
  timberCeiling,
  travertineSurface,
  veneerWall,
  wallWash,
} from './finishes';
import {
  Armchair,
  Artwork,
  Bowl,
  Chair,
  CoffeeTable,
  Console,
  Cushion,
  Desk,
  DeskObjects,
  DisplayShelf,
  FloorLamp,
  FloorRug,
  FloorSurface,
  Glassware,
  ObjectGroup,
  PendantLamp,
  Plant,
  Planter,
  RoundTable,
  ShelfUnit,
  Sofa,
  StoneTable,
  Stool,
  TaskChair,
  ToyShelf,
  WallSconce,
} from './furniture';
import {
  ASSESSOR,
  CHILD,
  CLIENT_MAN,
  CLIENT_WOMAN,
  FATHER,
  GROUP_MEMBER,
  GROUP_MEMBER_TWO,
  MOTHER,
  Person,
  RECOVERY_VISITOR,
  THERAPIST,
} from './people';

/*
 * The eight interiors of the clinic.
 *
 * Every room is built the same way and none of them looks the same: a finished
 * floor, layered walls, a ceiling of its own, a lighting composition, fitted
 * furniture and, where the room calls for it, the people who use it. The corridor
 * shell, the doors, the windows and the camera are left exactly as they were —
 * this file only dresses what is behind them.
 */

export interface Frame {
  /** Distance from the corridor wall into this room. */
  into: (distance: number) => number;
  zc: number;
  side: -1 | 1;
  accent: string;
  light: string;
  active: boolean;
  detail: number;
}

const HALF = 4.25;

type Vec3 = [number, number, number];
type Pair = [number, number];

/* ------------------------------------------------------------- architecture */

/** The room's floor, in its own finished material and at its own tile size. */
function Floor({ frame, material, tile = 2.4 }: { frame: Frame; material: THREE.Material; tile?: number }) {
  return (
    <FloorSurface
      size={[7.9, HALF * 2 - 0.1]}
      position={[frame.into(4), 0.022, frame.zc]}
      tile={tile}
      material={material}
    />
  );
}

/** A finished face on one of the room's walls, with an optional reveal. */
function Face({
  frame,
  at,
  rotation,
  width,
  height,
  y,
  material,
  reveal,
}: {
  frame: Frame;
  at: Vec3;
  rotation: Vec3;
  width: number;
  height: number;
  y: number;
  material: THREE.Material;
  reveal?: string;
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height]);
  return (
    <group>
      <mesh geometry={geometry} material={material} position={[at[0], y, at[2]]} rotation={rotation} receiveShadow />
      {reveal && (
        <>
          <mesh
            material={litSurface(reveal, 0.5)}
            position={[at[0], y + height / 2 + 0.015, at[2]]}
            rotation={rotation}
          >
            <planeGeometry args={[width, 0.02]} />
          </mesh>
          <mesh
            material={litSurface(reveal, 0.4)}
            position={[at[0], y - height / 2 - 0.015, at[2]]}
            rotation={rotation}
          >
            <planeGeometry args={[width, 0.02]} />
          </mesh>
        </>
      )}
      <group />
    </group>
  );
}

/** Vertical timber battens over felt: acoustic comfort that also looks calm. */
function SlatWall({
  frame,
  at,
  facing,
  width,
  height,
  color = '#4a3627',
}: {
  frame: Frame;
  at: Pair;
  facing: number;
  width: number;
  height: number;
  color?: string;
}) {
  const count = Math.max(5, Math.round(width / 0.23));
  const pitch = width / count;
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height]);
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh geometry={geometry} material={feltPanel('#22271f')} position={[0, height / 2, -0.012]} receiveShadow />
      {Array.from({ length: count }, (_, index) => (
        <mesh
          key={`batten-${index}`}
          material={veneerWall()}
          position={[-width / 2 + pitch / 2 + index * pitch, height / 2, 0.014]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[Math.min(0.16, pitch * 0.72), height - 0.06, 0.05]} />
        </mesh>
      ))}
      {Array.from({ length: count }, (_, index) => (
        <mesh
          key={`batten-colour-${index}`}
          material={litSurface(color, 0.35)}
          position={[-width / 2 + pitch / 2 + index * pitch, height / 2 - 0.02, 0.042]}
          rotation={[0, 0, 0]}
        >
          <planeGeometry args={[0.012, height - 0.14]} />
        </mesh>
      ))}
    </group>
  );
}

/** A living green wall in a bronze frame: a real biophilic surface. */
function GreenWall({
  at,
  facing,
  width,
  height,
}: {
  at: Pair;
  facing: number;
  width: number;
  height: number;
}) {
  const columns = 6;
  const rows = 5;
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={feltPanel('#2c322a')} position={[0, 0.5 + height / 2, 0]} receiveShadow>
        <boxGeometry args={[width + 0.08, height + 0.08, 0.03]} />
      </mesh>
      {Array.from({ length: rows * columns }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const seed = (index * 29) % 97;
        return (
          <mesh
            key={`living-${index}`}
            material={PlanterLeaf(seed)}
            position={[
              -width / 2 + (width / columns) * (column + 0.5),
              0.5 + (height / rows) * (row + 0.5),
              0.06,
            ]}
            rotation={[seed * 0.11, seed * 0.17, seed * 0.07]}
            scale={[0.13, 0.09, 0.11]}
            castShadow
          >
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
        );
      })}
    </group>
  );
}

const leafMaterials = new Map<number, THREE.Material>();

function PlanterLeaf(seed: number): THREE.Material {
  const key = seed % 3;
  const cached = leafMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: ['#6f8d68', '#829c79', '#5f7d5e'][key],
    roughness: 0.82,
    metalness: 0,
    envMapIntensity: 0.25,
  });
  leafMaterials.set(key, material);
  return material;
}

/** A plaster ceiling of the room's own, with a lit slot or a cove cut into it. */
function Ceiling({
  frame,
  color,
  width = 7.9,
  depth = HALF * 2 - 0.1,
  y = 3.36,
  slot,
}: {
  frame: Frame;
  color: string;
  width?: number;
  depth?: number;
  y?: number;
  slot?: { x: number; z: number; width: number; depth: number };
}) {
  const material = ceilingPlaster(color);
  const bore = slot ?? { x: frame.into(4), z: frame.zc, width: 2.6, depth: 0.14 };
  return (
    <group>
      <mesh material={material} position={[frame.into(4), y, frame.zc]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
      </mesh>
      <mesh material={litSurface(frame.light, 1)} position={[bore.x, y - 0.02, bore.z]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[bore.width, bore.depth]} />
      </mesh>
      <mesh material={wallWash(frame.light, 0.16)} position={[bore.x, y - 0.03, bore.z]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[bore.width * 2.4, bore.depth * 9]} />
      </mesh>
    </group>
  );
}

/** A lit timber ceiling: battens under a warm soffit, with light between them. */
function TimberCeiling({ frame, width = 7.9 }: { frame: Frame; width?: number }) {
  const count = 26;
  const pitch = width / count;
  return (
    <group position={[frame.into(4), 3.36, frame.zc]}>
      <mesh material={timberCeiling()} position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, HALF * 2 - 0.1]} />
      </mesh>
      {Array.from({ length: count }, (_, index) => (
        <mesh
          key={`ceiling-batten-${index}`}
          material={timberCeiling()}
          position={[-width / 2 + pitch / 2 + index * pitch, -0.055, 0]}
          castShadow
        >
          <boxGeometry args={[Math.min(0.17, pitch * 0.74), 0.09, HALF * 2 - 0.24]} />
        </mesh>
      ))}
      {[-0.6, 0.6].map((offset) => (
        <mesh key={`ceiling-line-${offset}`} material={litSurface(frame.light, 1)} position={[offset, -0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.03, HALF * 2 - 0.4]} />
        </mesh>
      ))}
      <mesh material={wallWash(frame.light, 0.2)} position={[0, -0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4, HALF * 2 - 0.2]} />
      </mesh>
    </group>
  );
}

/** Wall washing: a soft painted gradient, so the stone is lit from the cove. */
function WallGlow({ frame, at, facing, width, y = 2.1 }: { frame: Frame; at: Pair; facing: number; width: number; y?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={wallWash(frame.light, 0.22)} position={[0, y, 0.02]} rotation={[0, 0, 0]}>
        <planeGeometry args={[width, 2.4]} />
      </mesh>
    </group>
  );
}

/** A shallow lit niche with one ceramic object, for the calm rooms. */
function Niche({ frame, at, facing }: { frame: Frame; at: Pair; facing: number }) {
  return (
    <group position={[at[0], 1.42, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={veneerWall()} position={[0, 0, 0.03]} receiveShadow>
        <boxGeometry args={[1.16, 0.98, 0.05]} />
      </mesh>
      <mesh material={feltPanel('#20251f')} position={[0, 0, 0.04]}>
        <planeGeometry args={[1.04, 0.86]} />
      </mesh>
      <mesh material={litSurface(frame.light, 1)} position={[0, 0.42, 0.05]}>
        <planeGeometry args={[1.0, 0.02]} />
      </mesh>
      <mesh material={marbleSurface()} position={[0, -0.32, 0.1]} receiveShadow>
        <boxGeometry args={[1.0, 0.035, 0.18]} />
      </mesh>
      <mesh material={ceramicFor('#d9cdb6')} position={[0.18, -0.24, 0.1]} castShadow>
        <sphereGeometry args={[0.085, 16, 12]} />
      </mesh>
      <mesh material={ceramicFor('#9a9484')} position={[-0.2, -0.19, 0.1]} castShadow>
        <cylinderGeometry args={[0.05, 0.04, 0.15, 18]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------- rooms */

function ChildRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const play: Pair = [into(4.9), zc - 1.5];
  return (
    <group>
      <Floor frame={frame} material={oakFloor()} tile={2.4} />

      {/* Walls: soft pastel plaster, a timber slat wall, the child's gallery. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={plasterSurface('#dcd3c0')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#cfc9b6')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d7d0be')} />
      <SlatWall frame={frame} at={[into(6.6), zc - 4.14]} facing={0} width={3.2} height={2.6} color="#c9a86a" />
      <Face frame={frame} at={[into(0.14), 0, zc]} rotation={[0, inward, 0]} width={7.2} height={1.1} y={0.56} material={oakFloor()} />

      <TimberCeiling frame={frame} />

      {/* Art: a big soft work, and the children's own drawings in a row. */}
      <Artwork at={[into(4.2), zc - 4.08]} facing={0} size={[1.7, 1.1]} accent={frame.accent} y={2.18} />
      {[-0.9, 0, 0.9].map((offset, index) => (
        <Artwork
          key={`drawing-${index}`}
          at={[into(7.9), zc + offset]}
          facing={inward}
          size={[0.52, 0.4]}
          accent={['#e8b4c8', '#a9c3d8', '#c9d39a'][index]}
          y={1.9}
        />
      ))}

      {/* The play table, the child chairs and a soft rug under them. */}
      <FloorRug at={play} size={[3.6, 3.2]} color="#5d6156" />
      <RoundTable at={play} radius={0.62} height={0.46} />
      {[
        [play[0] - 0.95, play[1] + 0.15],
        [play[0] + 0.95, play[1] + 0.15],
        [play[0], play[1] - 1.02],
      ].map(([x, z], index) => (
        <Chair key={`child-chair-${index}`} at={[x, z]} facing={Math.atan2(play[0] - x, play[1] - z)} fabric={['#d9b96a', '#a9bfa4', '#c9a3a0'][index]} scale={0.74} />
      ))}

      {/* Parents and therapist, set back by the corridor glass. */}
      <Armchair at={[into(1.9), zc - 2.5]} facing={facingOuter} fabric="#6f8574" />
      <Armchair at={[into(1.9), zc + 0.5]} facing={facingOuter} fabric="#6f8574" />
      <Stool at={[into(2.2), zc - 1.0]} fabric="#9a8a6c" height={0.42} />

      {/* Storage a child can reach, and a reading corner of cushions. */}
      <ToyShelf at={[into(7.4), zc + 3.3]} facing={inward} width={1.9} detail={detail} />
      <ShelfUnit at={[into(3.1), zc + 4.06]} facing={Math.PI} width={1.8} height={1.9} detail={detail} />
      <Cushion at={[into(6.6), zc + 2.5]} facing={0.6} color="#8fa4a0" />
      <Cushion at={[into(6.9), zc + 3.2]} facing={-0.4} color="#c2a468" />
      <Plant at={[into(2.4), zc + 4.0]} scale={0.8} leaf="#7f9782" detail={detail} />

      {/* A soft pendant over the table, and the people who use the room. */}
      <PendantLamp at={[play[0], play[1]]} y={2.62} radius={0.36} color={frame.light} />
      <Person at={[play[0] + 0.02, play[1] + 1.25]} facing={facingOuter} pose="chair" figure={CHILD} detail={detail} />
      <Person at={[into(2.0), zc - 1.0]} facing={facingCorridor} pose="chair" figure={THERAPIST} detail={detail} animate={frame.active} />
      {frame.active && (
        <spotLight position={[play[0], 2.9, play[1]]} angle={0.72} penumbra={0.85} intensity={9} distance={8} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function RecoveryRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.7), zc - 0.6];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.6} />

      {/* Walls: sage microcement, walnut slats, living green and the work. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={microcementSurface('#8f9683')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={microcementSurface('#a9a892')} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#cfc7b4')} />
      <SlatWall frame={frame} at={[into(2.4), zc + 4.14]} facing={Math.PI} width={3} height={2.7} color="#9aa88a" />
      <GreenWall at={[into(7.9), zc + 2.4]} facing={inward} width={2.2} height={1.5} />
      <WallGlow frame={frame} at={[into(7.95), zc - 1.4]} facing={inward} width={3.2} />
      <Artwork at={[into(4.8), zc - 4.08]} facing={0} size={[1.5, 1.0]} accent={frame.accent} y={2.0} />

      <TimberCeiling frame={frame} />
      <Niche frame={frame} at={[into(1.4), zc - 4.1]} facing={0} />

      {/* Two deep seats facing one another, a table between them and stone under. */}
      <FloorRug at={centre} size={[3.8, 3.6]} color="#4a5346" />
      <Armchair at={[centre[0] - 1.25, centre[1]]} facing={Math.PI / 2} fabric="#5f6f60" />
      <Armchair at={[centre[0] + 1.25, centre[1]]} facing={-Math.PI / 2} fabric="#5f6f60" />
      <RoundTable at={[centre[0], centre[1]]} radius={0.34} height={0.5} />
      <Bowl at={[centre[0], centre[1]]} y={0.53} color="#e4dcc8" />
      <Console at={[into(7.4), zc + 3.4]} facing={inward} width={1.7} />
      <ObjectGroup at={[into(7.4), zc + 3.4]} y={0.82} accent="#b9c0ac" />
      <FloorLamp at={[into(2.3), zc + 2.9]} color={frame.light} />
      <Planter at={[into(2.4), zc - 3.2]} scale={1.15} leaf="#7f9782" />
      <SideTable at={[into(6.6), zc - 2.8]} />
      <TableLamp at={[into(6.6), zc - 2.8]} y={0.5} color={frame.light} />

      <Person at={[centre[0] - 1.3, centre[1]]} facing={Math.PI / 2} pose="chair" figure={RECOVERY_VISITOR} detail={detail} animate={frame.active} />
      <Person at={[centre[0] + 1.3, centre[1]]} facing={-Math.PI / 2} pose="chair" figure={THERAPIST} detail={detail} />
      {frame.active && (
        <spotLight position={[centre[0], 2.9, centre[1]]} angle={0.7} penumbra={0.9} intensity={8} distance={8} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function FamilyRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.9), zc - 0.4];
  return (
    <group>
      <Floor frame={frame} material={parquetFloor()} tile={1.6} />

      {/* Walls: fabric acoustic panels, a stone face and one large work. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={plasterSurface('#d3c8b4')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#c9bfae')} />
      {[-2.2, 0, 2.2].map((offset) => (
        <mesh
          key={`acoustic-${offset}`}
          material={feltPanel('#8d8272')}
          position={[into(4) + offset, 2.05, zc - 4.12]}
          receiveShadow
        >
          <boxGeometry args={[2.0, 2.5, 0.07]} />
        </mesh>
      ))}
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d8cfbd')} />
      <SlatWall frame={frame} at={[into(7.94), zc + 2.6]} facing={inward} width={2.6} height={2.7} color="#b08a5e" />
      <Artwork at={[into(4.9), zc - 4.08]} facing={0} size={[1.9, 1.15]} accent={frame.accent} y={2.0} />

      <Ceiling frame={frame} color="#e8e0d0" slot={{ x: into(4.6), z: zc - 0.4, width: 3.4, depth: 0.16 }} />

      {/* A three-seat sofa, two armchairs, a central table and a rug. */}
      <FloorRug at={centre} size={[4.8, 3.8]} color="#4c473d" />
      <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6553" seats={3} />
      <CoffeeTable at={[centre[0], centre[1] + 0.35]} width={1.7} depth={0.95} />
      <Armchair at={[centre[0] - 2.0, centre[1] + 1.5]} facing={Math.PI / 2.5} fabric="#716a58" />
      <Armchair at={[centre[0] + 2.0, centre[1] + 1.5]} facing={-Math.PI / 2.5} fabric="#716a58" />
      <Console at={[into(7.4), zc - 3.2]} facing={inward} width={1.9} />
      <ObjectGroup at={[into(7.4), zc - 3.2]} y={0.82} accent="#c2b49a" />
      <FloorLamp at={[into(6.9), zc + 2.4]} color={frame.light} />
      <Plant at={[into(2.5), zc + 3.6]} scale={1.0} leaf="#7f9782" detail={detail} />
      <SideTable at={[into(2.4), zc + 1.4]} />
      <Glassware at={[centre[0], centre[1] + 0.35]} y={0.46} />

      <Person at={[centre[0] - 0.75, zc - 2.95]} facing={0} pose="chair" figure={MOTHER} detail={detail} />
      <Person at={[centre[0] + 0.75, zc - 2.95]} facing={0} pose="chair" figure={FATHER} detail={detail} />
      <Person at={[centre[0] - 2.05, centre[1] + 1.5]} facing={Math.PI / 2.5} pose="chair" figure={THERAPIST} detail={detail} animate={frame.active} />
      {frame.active && (
        <spotLight position={[centre[0], 2.9, centre[1]]} angle={0.8} penumbra={0.9} intensity={9} distance={10} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

/** The reference room: a psychologist at a real desk, and the person opposite. */
function IndividualRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const desk: Pair = [into(6.3), zc - 0.2];
  return (
    <group>
      <Floor frame={frame} material={oakFloor()} tile={2.4} />

      {/* Walls: walnut veneer, honed stone and a large work behind the desk. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={veneerWall()} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={travertineSurface()} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d5cbb8')} />
      <SlatWall frame={frame} at={[into(2.5), zc - 4.14]} facing={0} width={2.8} height={2.8} color="#b08a5e" />
      <WallGlow frame={frame} at={[into(7.94), zc + 1.4]} facing={inward} width={3.4} />
      <Artwork at={[into(4.2), zc + 4.1]} facing={Math.PI} size={[1.5, 1.0]} accent={frame.accent} y={2.05} />

      <Ceiling
        frame={frame}
        color="#ece4d4"
        slot={{ x: into(6.3), z: zc - 0.2, width: 0.14, depth: 3.0 }}
      />

      {/* The desk, its top in marble, and the seats on the visitor's side. */}
      <FloorRug at={[into(4.8), zc - 0.2]} size={[4.6, 4.2]} color="#3f3b32" />
      <Desk at={desk} facing={facingCorridor} width={2.3} depth={0.95} top={marbleSurface()} />
      <TaskChair at={[into(7.1), zc - 0.2]} facing={facingCorridor} fabric="#3f4a44" />
      <Chair at={[into(4.6), zc - 0.85]} facing={facingOuter} fabric="#54655a" />
      <Chair at={[into(4.6), zc + 0.55]} facing={facingOuter} fabric="#54655a" />
      <DeskObjects at={[into(6.3), zc - 0.2]} y={0.78} facing={facingCorridor} />
      <TableLamp at={[into(7.2), zc - 2.1]} y={0.78} color={frame.light} />

      {/* The library behind the desk, and a tall plant by the window. */}
      <ShelfUnit at={[into(4.6), zc + 4.06]} facing={Math.PI} width={2.2} height={2.2} detail={detail} />
      <Plant at={[into(2.6), zc + 3.5]} scale={1.05} leaf="#7f9782" detail={detail} />
      <SideTable at={[into(5.4), zc + 2.9]} />
      <ObjectGroup at={[into(5.4), zc + 2.9]} y={0.5} accent="#c2b39a" />
      <Bowl at={[into(4.9), zc + 2.9]} y={0.52} color="#e6dcc6" />

      {/* The psychologist behind the desk, and the person they are seeing. */}
      <Person at={[into(7.15), zc - 0.2]} facing={facingCorridor} pose="desk" figure={THERAPIST} detail={detail} />
      <Person at={[into(4.55), zc + 0.55]} facing={facingOuter} pose="chair" figure={CLIENT_WOMAN} detail={detail} animate={frame.active} />
      {frame.active && (
        <spotLight position={[desk[0], 2.95, desk[1]]} angle={0.62} penumbra={0.86} intensity={11} distance={9} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function CalmRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.6), zc];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.4} />

      {/* Walls: microcement, a stone focal wall and almost nothing in front of it. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={microcementSurface('#9d9a86')} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={travertineSurface()} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={microcementSurface('#a8a48f')} />
      <SlatWall frame={frame} at={[into(2.3), zc - 4.14]} facing={0} width={2.6} height={2.9} color="#c9bda0" />
      <Niche frame={frame} at={[into(7.9), zc + 2.9]} facing={inward} />

      <Ceiling frame={frame} color="#e3ddcc" slot={{ x: into(4.5), z: zc, width: 3.6, depth: 0.1 }} />

      {/* Two mats, two cushions, and a low stone table with one bowl. */}
      <FloorRug at={[centre[0], zc - 0.2]} size={[4.6, 3.8]} color="#57554a" />
      <Cushion at={[centre[0] - 1.35, zc - 1.2]} facing={1.2} color="#8f9276" />
      <Cushion at={[centre[0] - 1.35, zc + 1.0]} facing={-1.2} color="#a39a80" />
      <StoneTable at={[centre[0], zc - 0.1]} radius={0.34} height={0.3} color="#cfc4ad" />
      <Plant at={[into(7.2), zc - 3.4]} scale={1.0} leaf="#88a07f" detail={detail} />
      <Planter at={[into(2.6), zc + 3.3]} scale={1.0} leaf="#7f9782" />
      <FloorLamp at={[into(6.9), zc + 3.2]} color={frame.light} />

      {/* A paper pendant low over the centre, and one person seated on the floor. */}
      <PendantLamp at={[centre[0], zc - 0.1]} y={2.3} radius={0.34} color="#f4e7cd" />
      <Person at={[centre[0] + 1.5, zc + 0.1]} facing={-Math.PI / 2} pose="floor" figure={CLIENT_WOMAN} detail={detail} animate={frame.active} />
      {frame.active && (
        <spotLight position={[centre[0], 2.8, centre[1]]} angle={0.66} penumbra={0.95} intensity={6} distance={8} color="#f6ecd6" castShadow={false} />
      )}
    </group>
  );
}

function GroupRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.8), zc - 0.3];
  const seats = 9;
  return (
    <group>
      <Floor frame={frame} material={oakFloor()} tile={2.4} />

      {/* Walls: acoustic felt panels, timber, and one wide work on the far wall. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={feltPanel('#7c8073')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d2c8b6')} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#cec4b2')} />
      <SlatWall frame={frame} at={[into(4.4), zc - 4.14]} facing={0} width={4.6} height={2.7} color="#b08a5e" />
      <Artwork at={[into(0.6), zc + 2.6]} facing={inward} size={[1.2, 0.85]} accent={frame.accent} y={2.1} />

      {/* A plaster ceiling with a lit ring above the circle, and no table inside. */}
      <Ceiling frame={frame} color="#e9e1d1" slot={{ x: centre[0], z: centre[1], width: 2.4, depth: 2.4 }} />
      <mesh material={litSurface(frame.light, 0.9)} position={[centre[0], 3.32, centre[1]]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.5, 1.7, 40]} />
      </mesh>

      <FloorRug at={centre} size={[5.6, 5.6]} color="#43433a" />
      {Array.from({ length: seats }, (_, index) => {
        const angle = (index / seats) * Math.PI * 2;
        const x = centre[0] + Math.cos(angle) * 2.0;
        const z = centre[1] + Math.sin(angle) * 2.0;
        return (
          <Chair
            key={`circle-chair-${index}`}
            at={[x, z]}
            facing={Math.atan2(centre[0] - x, centre[1] - z)}
            fabric="#5b5f52"
          />
        );
      })}
      <Console at={[into(7.4), zc + 3.6]} facing={inward} width={1.8} />
      <Plant at={[into(2.4), zc + 3.7]} scale={0.9} leaf="#7f9782" detail={detail} />
      <Plant at={[into(2.4), zc - 3.8]} scale={0.9} leaf="#88a07f" detail={detail} />

      {/* The circle is occupied: five people, and the therapist at its head. */}
      {[0, 1, 2, 4, 6, 8].map((index) => {
        const angle = (index / seats) * Math.PI * 2;
        const x = centre[0] + Math.cos(angle) * 2.0;
        const z = centre[1] + Math.sin(angle) * 2.0;
        return (
          <Person
            key={`circle-person-${index}`}
            at={[x, z]}
            facing={Math.atan2(centre[0] - x, centre[1] - z)}
            pose="group"
            figure={index === 0 ? THERAPIST : index % 2 === 0 ? GROUP_MEMBER : GROUP_MEMBER_TWO}
            detail={detail}
            animate={frame.active && index % 2 === 0}
          />
        );
      })}
      {frame.active && (
        <spotLight position={[centre[0], 3.2, centre[1]]} angle={0.9} penumbra={0.92} intensity={12} distance={11} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function AssessmentRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const desk: Pair = [into(6.4), zc - 0.4];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.5} />

      {/* Walls: neutral plaster, acoustic felt and a glazed observation panel. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={plasterSurface('#dfd8c9')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={feltPanel('#5f665e')} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d6cebf')} />
      <mesh material={glassSurface()} position={[into(2.4), 1.9, zc - 4.12]} receiveShadow>
        <planeGeometry args={[2.6, 1.7]} />
      </mesh>
      <mesh material={litSurface(frame.light, 0.8)} position={[into(2.4), 2.82, zc - 4.08]}>
        <planeGeometry args={[2.6, 0.03]} />
      </mesh>

      {/* A neutral ceiling with a lit slot over the workstation. */}
      <Ceiling frame={frame} color="#eee8da" slot={{ x: desk[0], z: desk[1], width: 2.8, depth: 0.12 }} />

      {/* The workstation: desk, monitor, task chair and the observer's chair. */}
      <FloorRug at={[into(4.9), zc - 0.4]} size={[4.2, 4.2]} color="#3c4142" />
      <Desk at={desk} facing={facingCorridor} width={2.4} depth={0.95} top={marbleSurface()} />
      <TaskChair at={[into(7.2), zc - 0.4]} facing={facingCorridor} fabric="#39424a" />
      <Chair at={[into(4.7), zc - 1.1]} facing={facingOuter} fabric="#4a555c" />
      <DeskObjects at={[desk[0], desk[1]]} y={0.78} facing={facingCorridor} />

      {/* A monitor on the desk, angled to the psychologist. */}
      <group position={[desk[0], 0.78, desk[1]]} rotation={[0, facingCorridor, 0]}>
        <mesh material={darkWoodFor()} position={[0, 0.012, 0]} castShadow>
          <boxGeometry args={[0.34, 0.024, 0.22]} />
        </mesh>
        <mesh material={darkWoodFor()} position={[0, 0.15, -0.02]} castShadow>
          <boxGeometry args={[0.05, 0.28, 0.06]} />
        </mesh>
        <mesh material={litSurface('#e8f4f2', 0.9)} position={[0, 0.36, -0.04]} castShadow>
          <boxGeometry args={[0.92, 0.54, 0.035]} />
        </mesh>
        <mesh material={litSurface('#9ad3c8', 0.6)} position={[0, 0.36, -0.058]}>
          <planeGeometry args={[0.84, 0.46]} />
        </mesh>
      </group>

      {/* Materials kept in order, and the professional library. */}
      <DisplayShelf at={[into(7.4), zc + 3.2]} facing={inward} width={1.7} height={2.1} />
      <ShelfUnit at={[into(4.5), zc + 4.06]} facing={Math.PI} width={1.9} height={2.1} detail={detail} />
      <Plant at={[into(2.5), zc + 3.6]} scale={0.85} leaf="#7f9782" detail={detail} />
      <Stool at={[into(3.5), zc + 2.4]} fabric="#8a8878" height={0.44} />

      <Person at={[into(7.25), zc - 0.4]} facing={facingCorridor} pose="desk" figure={ASSESSOR} detail={detail} />
      <Person at={[into(4.65), zc - 1.1]} facing={facingOuter} pose="chair" figure={CLIENT_MAN} detail={detail} animate={frame.active} />
      {frame.active && (
        <spotLight position={[desk[0], 3.0, desk[1]]} angle={0.6} penumbra={0.8} intensity={12} distance={9} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function TraumaRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.6), zc - 0.4];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.6} />

      {/* Walls: warm plaster, soft felt and one restrained work of nature. */}
      <Face frame={frame} at={[into(7.98), 0, zc]} rotation={[0, inward, 0]} width={8.2} height={3.3} y={1.66} material={plasterSurface('#cfc5b2')} reveal={frame.light} />
      <Face frame={frame} at={[into(4), 0, zc - 4.16]} rotation={[0, 0, 0]} width={7.9} height={3.3} y={1.66} material={microcementSurface('#a9a390')} />
      <Face frame={frame} at={[into(4), 0, zc + 4.16]} rotation={[0, Math.PI, 0]} width={7.9} height={3.3} y={1.66} material={plasterSurface('#d4cbb9')} />
      <SlatWall frame={frame} at={[into(2.4), zc + 4.14]} facing={Math.PI} width={2.8} height={2.9} color="#b09a76" />
      <Artwork at={[into(4.6), zc - 4.08]} facing={0} size={[1.3, 0.9]} accent={frame.accent} y={2.05} />
      <Niche frame={frame} at={[into(7.9), zc + 3.2]} facing={inward} />

      <Ceiling frame={frame} color="#e6dfcf" slot={{ x: into(4.6), z: zc - 0.4, width: 2.2, depth: 0.1 }} />

      {/* Two generous seats, a low table and a woven rug: nothing loud. */}
      <FloorRug at={centre} size={[4.4, 3.8]} color="#4f4a3f" />
      <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6a5c" seats={2} />
      <Armchair at={[centre[0] - 1.7, centre[1] + 1.4]} facing={Math.PI / 2.2} fabric="#6f6c5e" />
      <Armchair at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} fabric="#6f6c5e" />
      <CoffeeTable at={[centre[0], centre[1] + 0.3]} width={1.4} depth={0.8} />
      <Bowl at={[centre[0], centre[1] + 0.3]} y={0.47} color="#e8dfc9" />
      <Cushion at={[centre[0] + 2.6, centre[1] + 2.2]} facing={0.4} color="#a49a84" />
      <FloorLamp at={[into(6.9), zc + 3.0]} color={frame.light} />
      <Plant at={[into(2.4), zc - 3.4]} scale={1.0} leaf="#88a07f" detail={detail} />
      <Console at={[into(7.4), zc - 3.4]} facing={inward} width={1.6} />
      <ObjectGroup at={[into(7.4), zc - 3.4]} y={0.82} accent="#c8bda4" />

      <Person at={[centre[0] - 1.7, centre[1] + 1.4]} facing={Math.PI / 2.2} pose="group" figure={RECOVERY_VISITOR} detail={detail} animate={frame.active} />
      <Person at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} pose="group" figure={THERAPIST} detail={detail} />
      {frame.active && (
        <spotLight position={[centre[0], 2.9, centre[1]]} angle={0.75} penumbra={0.95} intensity={6} distance={9} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

const darkWoodMaterials = new Map<string, THREE.Material>();

function darkWoodFor(): THREE.Material {
  const cached = darkWoodMaterials.get('all');
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({ color: '#4b3a29', roughness: 0.45, metalness: 0.05 });
  darkWoodMaterials.set('all', material);
  return material;
}

/* ------------------------------------------------------------------ mapping */

export function RoomInterior({ room, frame }: { room: RoomDefinition; frame: Frame }) {
  switch (room.id) {
    case 'child-adolescent':
      return <ChildRoom frame={frame} />;
    case 'addiction':
      return <RecoveryRoom frame={frame} />;
    case 'couples-family':
      return <FamilyRoom frame={frame} />;
    case 'individual-therapy':
      return <IndividualRoom frame={frame} />;
    case 'sex-therapy':
      return <CalmRoom frame={frame} />;
    case 'anxiety-stress':
      return <GroupRoom frame={frame} />;
    case 'clinical-psychology':
      return <AssessmentRoom frame={frame} />;
    case 'trauma-grief':
      return <TraumaRoom frame={frame} />;
    default:
      return <IndividualRoom frame={frame} />;
  }
}
