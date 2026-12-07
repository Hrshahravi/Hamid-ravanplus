import { useMemo } from 'react';
import * as THREE from 'three';
import { RoomDefinition } from './roomsData';
import {
  ceilingPlaster,
  ceramicFor,
  feltPanel,
  glassSurface,
  lightPool,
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
import { Avatar } from './characters';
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
  SideTable,
  Sofa,
  StoneTable,
  Stool,
  TableLamp,
  TaskChair,
  ToyShelf,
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
 * furniture and, where the room calls for it, the people who use it.
 *
 * The corridor shell, the doors, the windows and the camera are untouched: this
 * file only dresses what is behind them. The daylight window on the outer wall
 * is always left open — the wall finishes stop at its two solid returns, and
 * nothing is hung across it.
 */

export interface Frame {
  /** Distance from the corridor wall into this room. */
  into: (distance: number) => number;
  zc: number;
  side: -1 | 1;
  accent: string;
  light: string;
  active: boolean;
  /** True for the room being entered and the ones beside the corridor stop. */
  occupied: boolean;
  detail: number;
}

const HALF = 4.25;
/** The outer window runs from zc − 1.9 to zc + 1.9. */
const WINDOW_HALF = 1.9;

type Vec3 = [number, number, number];
type Pair = [number, number];

/* ------------------------------------------------------------- architecture */

/**
 * The room's floor, in its own finished material and at its own tile size.
 * The tile is measured from the building, so the boards line up with the
 * boards in the corridor outside the door.
 */
function Floor({ frame, material, tile = 2.4 }: { frame: Frame; material: THREE.Material; tile?: number }) {
  return (
    <FloorSurface
      size={[7.9, HALF * 2 - 0.1]}
      position={[frame.into(4), 0.022, frame.zc]}
      tile={tile}
      material={material}
      origin={[frame.into(4), frame.zc]}
    />
  );
}

/** A plane of a given material, standing on a wall, optionally lit at its edges. */
function Face({
  position,
  rotation,
  width,
  height,
  y,
  material,
  reveal,
}: {
  position: Vec3;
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
      <mesh geometry={geometry} material={material} position={[position[0], y, position[2]]} rotation={rotation} receiveShadow />
      {reveal && (
        <>
          <mesh material={litSurface(reveal, 0.5)} position={[position[0], y + height / 2 + 0.012, position[2]]} rotation={rotation}>
            <planeGeometry args={[width, 0.018]} />
          </mesh>
          <mesh material={litSurface(reveal, 0.35)} position={[position[0], y - height / 2 - 0.012, position[2]]} rotation={rotation}>
            <planeGeometry args={[width, 0.018]} />
          </mesh>
        </>
      )}
    </group>
  );
}

/** A partition of the room, in its own finish: the far one, or the one behind. */
function Partition({
  frame,
  material,
  reveal,
  near = false,
}: {
  frame: Frame;
  material: THREE.Material;
  reveal?: string;
  near?: boolean;
}) {
  return (
    <Face
      position={[frame.into(4), 0, near ? frame.zc + 4.145 : frame.zc - 4.145]}
      rotation={[0, near ? Math.PI : 0, 0]}
      width={7.9}
      height={3.3}
      y={1.66}
      material={material}
      reveal={reveal}
    />
  );
}

/**
 * The outer wall, finished in the two solid returns either side of the window:
 * the daylight itself is never covered by a wall face.
 */
function OuterFlanks({ frame, material, reveal }: { frame: Frame; material: THREE.Material; reveal?: string }) {
  const inward = (-frame.side * Math.PI) / 2;
  const width = HALF - WINDOW_HALF;
  const centre = (HALF + WINDOW_HALF) / 2;
  return (
    <group>
      {[1, -1].map((direction) => (
        <Face
          key={`outer-flank-${direction}`}
          position={[frame.into(7.89), 0, frame.zc + direction * centre]}
          rotation={[0, inward, 0]}
          width={width}
          height={2.5}
          y={1.5}
          material={material}
          reveal={reveal}
        />
      ))}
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
        >
          <planeGeometry args={[0.012, height - 0.14]} />
        </mesh>
      ))}
    </group>
  );
}

/** A living green wall in a felt field: a real biophilic surface. */
function GreenWall({ at, facing, width, height }: { at: Pair; facing: number; width: number; height: number }) {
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
            material={leafMaterial(seed)}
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

function leafMaterial(seed: number): THREE.Material {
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

/** A plaster ceiling of the room's own, with a lit slot or a lit ring in it. */
function Ceiling({
  frame,
  color,
  y = 3.36,
  slot,
  ring,
}: {
  frame: Frame;
  color: string;
  y?: number;
  slot?: { x: number; z: number; width: number; depth: number };
  ring?: { x: number; z: number; inner: number; outer: number };
}) {
  return (
    <group>
      <mesh material={ceilingPlaster(color)} position={[frame.into(4), y, frame.zc]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.9, HALF * 2 - 0.1]} />
      </mesh>
      {slot && (
        <>
          {/* A dark reveal round the channel, so the light is recessed in the
              plaster instead of laid on top of it, and a dimmer line inside. */}
          <mesh material={ceilingPlaster('#c9c2b2')} position={[slot.x, y - 0.006, slot.z]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[slot.width + 0.09, slot.depth + 0.09]} />
          </mesh>
          <mesh material={litSurface(frame.light, 0.55)} position={[slot.x, y - 0.018, slot.z]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[slot.width, slot.depth]} />
          </mesh>
          <mesh material={wallWash(frame.light, 0.09)} position={[slot.x, y - 0.03, slot.z]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[slot.width * 1.35, slot.depth * 4.5]} />
          </mesh>
        </>
      )}
      {ring && (
        <>
          <mesh material={ceilingPlaster('#c9c2b2')} position={[ring.x, y - 0.006, ring.z]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[ring.inner - 0.06, ring.outer + 0.06, 40]} />
          </mesh>
          <mesh material={litSurface(frame.light, 0.58)} position={[ring.x, y - 0.018, ring.z]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[ring.inner, ring.outer, 40]} />
          </mesh>
        </>
      )}
      {/* Recessed downlights in the plaster, and the pools they lay on the floor. */}
      <Downlights frame={frame} y={y} />
    </group>
  );
}

/** A lit timber ceiling: battens under a warm soffit, with light between them. */
function TimberCeiling({ frame }: { frame: Frame }) {
  const width = 7.9;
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
      <mesh material={wallWash(frame.light, 0.18)} position={[0, -0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4, HALF * 2 - 0.2]} />
      </mesh>
      {/* Spots under the battens, and the pools they lay between them. */}
      <Downlights frame={frame} y={3.25} strength={0.26} />
    </group>
  );
}

/**
 * The room's recessed downlights: real fixtures sunk into its ceiling, each with
 * the pool of light it lays on the floor. Two rows of three, set clear of the
 * walls, so the room is lit in overlapping cones instead of one flat sheet, and
 * the floor carries the gradient that makes an interior photograph read as lit.
 */
function Downlights({
  frame,
  y = 3.36,
  strength = 0.3,
  xs = [2.55, 6.35],
  zs = [-2.7, 0, 2.7],
  spread = 1.15,
}: {
  frame: Frame;
  y?: number;
  strength?: number;
  xs?: number[];
  zs?: number[];
  spread?: number;
}) {
  const trim = { color: '#b6ad9c', roughness: 0.4, metalness: 0.3 };
  return (
    <group>
      {xs.map((dx) =>
        zs.map((dz) => {
          const x = frame.into(dx);
          const z = frame.zc + dz;
          return (
            <group key={`down-${dx}-${dz}`}>
              {/* The fixture: a bronze trim ring and the lens inside it. */}
              <mesh material={veneerWall()} position={[x, y - 0.006, z]} rotation={[Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.072, 0.104, 24]} />
              </mesh>
              <mesh material={litSurface(frame.light, 1)} position={[x, y - 0.014, z]} rotation={[Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.074, 22]} />
              </mesh>
              {/* The pool it throws, painted rather than lit by a light of its own. */}
              <mesh material={lightPool(frame.light, strength)} position={[x, 0.034, z]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[spread, 26]} />
              </mesh>
            </group>
          );
        }),
      )}
    </group>
  );
}

/**
 * The skirting: a walnut board where every wall meets the floor, with a
 * champagne shadow gap above it. Without it a wall and a floor meet in a raw
 * edge, which is the single clearest sign of an unfinished room.
 */
function Skirting({ frame, height = 0.11 }: { frame: Frame; height?: number }) {
  const board = veneerWall();
  const gap = litSurface(frame.light, 0.16);
  const runs = [
    { at: [frame.into(4), frame.zc - 4.12] as Pair, width: 7.9, facing: 0 },
    { at: [frame.into(4), frame.zc + 4.12] as Pair, width: 7.9, facing: Math.PI },
  ];
  return (
    <group>
      {runs.map((run) => (
        <group key={`skirt-${run.at[1]}`} position={[run.at[0], 0, run.at[1]]} rotation={[0, run.facing, 0]}>
          <mesh material={board} position={[0, height / 2, 0.03]} receiveShadow castShadow>
            <boxGeometry args={[run.width, height, 0.028]} />
          </mesh>
          <mesh material={gap} position={[0, height + 0.008, 0.042]}>
            <planeGeometry args={[run.width, 0.014]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Wall washing: a soft painted gradient, so the stone is lit from the cove. */
function WallGlow({ frame, at, facing, width, y = 2.1 }: { frame: Frame; at: Pair; facing: number; width: number; y?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={wallWash(frame.light, 0.2)} position={[0, y, 0.02]}>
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

      {/* Soft pastel plaster, a timber slat wall, the child's own gallery. */}
      <OuterFlanks frame={frame} material={plasterSurface('#dcd3c0')} reveal={frame.light} />
      <Partition frame={frame} material={plasterSurface('#cfc9b6')} reveal={frame.light} />
      <Partition frame={frame} material={plasterSurface('#d7d0be')} near />
      <SlatWall frame={frame} at={[into(6.9), zc - 4.12]} facing={0} width={3.0} height={2.6} color="#c9a86a" />
      <WallGlow frame={frame} at={[into(2.4), zc - 4.14]} facing={0} width={2.4} y={2.2} />

      <TimberCeiling frame={frame} />

      {/* A big soft work on the partition, and the children's drawings by it. */}
      <Artwork at={[into(3.4), zc - 4.08]} facing={0} size={[1.6, 1.05]} accent={frame.accent} y={2.16} />
      {[-0.85, 0, 0.85].map((offset, index) => (
        <Artwork
          key={`drawing-${index}`}
          at={[into(6.2) + offset * 0.6, zc - 4.08]}
          facing={0}
          size={[0.46, 0.36]}
          accent={['#e8b4c8', '#a9c3d8', '#c9d39a'][index]}
          y={1.94}
        />
      ))}

      {/* The play table, the child chairs and the soft rug under them. */}
      <FloorRug at={play} size={[3.6, 3.2]} color="#5d6156" />
      <RoundTable at={play} radius={0.62} height={0.46} />
      {[
        [play[0] - 0.95, play[1] + 0.15],
        [play[0] + 0.95, play[1] + 0.15],
        [play[0], play[1] - 1.02],
      ].map(([x, z], index) => (
        <Chair key={`child-chair-${index}`} at={[x, z]} facing={Math.atan2(play[0] - x, play[1] - z)} fabric={['#d9b96a', '#a9bfa4', '#c9a3a0'][index]} scale={0.74} />
      ))}

      {/*
        The therapist and a parent sit either side of the play table, facing it
        and the child, instead of against the corridor glass where the room's own
        camera never sees them.
      */}
      <Armchair at={[into(6.6), zc - 3.3]} facing={Math.PI / 2} fabric="#6f8574" />
      <Armchair at={[into(6.6), zc + 0.3]} facing={Math.PI / 2} fabric="#6f8574" />
      <Stool at={[into(2.4), zc - 1.0]} fabric="#9a8a6c" height={0.42} />

      {/* Storage a child can reach, and a reading corner of cushions. */}
      <ToyShelf at={[into(7.3), zc + 3.3]} facing={inward} width={1.9} detail={detail} />
      <ShelfUnit at={[into(3.2), zc + 4.06]} facing={Math.PI} width={1.8} height={1.9} detail={detail} />
      <Cushion at={[into(6.6), zc + 2.5]} facing={0.6} color="#8fa4a0" />
      <Cushion at={[into(6.9), zc + 3.2]} facing={-0.4} color="#c2a468" />
      <Plant at={[into(2.4), zc + 3.9]} scale={0.8} leaf="#7f9782" detail={detail} />

      {/*
        The play table is in use: a few blocks out of the shelf, at a child's own
        scale, each one sitting on the top instead of floating over it. Children
        read the room as a place to do something, and the table stops looking
        like furniture laid out for a photograph.
      */}
      {[
        [-0.19, 0.1, '#e8b4c8', 0.072],
        [-0.04, 0.21, '#a9c3d8', 0.06],
        [0.17, 0.12, '#d9c07a', 0.055],
        [0.08, -0.13, '#a9bfa4', 0.066],
        [-0.16, -0.14, '#c9a3a0', 0.052],
      ].map(([dx, dz, tint, size], index) => (
        <mesh
          key={`play-block-${index}`}
          material={ceramicFor(tint as string)}
          position={[play[0] + (dx as number), 0.49 + (size as number) / 2, play[1] + (dz as number)]}
          rotation={[0, index * 0.57, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[size as number, size as number, size as number]} />
        </mesh>
      ))}

      {/* A soft pendant over the table, and the people who use the room. */}
      <PendantLamp at={[play[0], play[1]]} y={2.62} radius={0.36} color={frame.light} />
      {frame.occupied && (
        <>
          {/*
            Real rigged people, not mannequins: a child at the play table, the
            therapist in the armchair facing it and a parent beside them, each
            seated at the real height of the room's own furniture.
          */}
          <Avatar
            at={[play[0], play[1] - 1.02]}
            facing={Math.atan2(play[0] - play[0], play[1] - (play[1] - 1.02))}
            height={1.28}
            seat={0.34}
            variant={{ outfit: '#d9b96a', skin: '#ffe0c8', hair: '#6b4a33' }}
          />
          <Avatar
            at={[into(6.6), zc - 3.3]}
            facing={Math.PI / 2}
            height={1.66}
            seat={0.44}
            animate={frame.active}
            variant={{ outfit: '#8ea3b8', skin: '#e6c3a6', hair: '#3b2a20' }}
          />
          <Avatar
            at={[into(6.6), zc + 0.3]}
            facing={Math.PI / 2}
            height={1.72}
            seat={0.44}
            turnTowards={0.3}
            variant={{ outfit: '#c9a3a0', skin: '#d3a583', hair: '#241a14' }}
          />
        </>
      )}
      {frame.active && (
        <spotLight position={[play[0], 2.9, play[1]]} angle={0.72} penumbra={0.85} intensity={9} distance={8} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function RecoveryRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.7), zc - 0.6];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.6} />

      {/* Sage microcement, walnut slats, living green and one quiet work. */}
      <OuterFlanks frame={frame} material={microcementSurface('#8f9683')} reveal={frame.light} />
      <Partition frame={frame} material={microcementSurface('#a9a892')} />
      <Partition frame={frame} material={plasterSurface('#cfc7b4')} near />
      <SlatWall frame={frame} at={[into(6.9), zc - 4.12]} facing={0} width={2.8} height={2.7} color="#9aa88a" />
      <GreenWall at={[into(7.86), zc + 3.0]} facing={inward} width={1.9} height={1.6} />
      <WallGlow frame={frame} at={[into(2.4), zc - 4.14]} facing={0} width={2.6} />

      <TimberCeiling frame={frame} />
      <Niche frame={frame} at={[into(3.0), zc - 4.1]} facing={0} />

      {/* Two deep seats facing one another, a table between them, stone under. */}
      <FloorRug at={centre} size={[3.2, 3.0]} color="#4a5346" />
      <Armchair at={[centre[0] - 1.25, centre[1]]} facing={Math.PI / 2} fabric="#5f6f60" />
      <Armchair at={[centre[0] + 1.25, centre[1]]} facing={-Math.PI / 2} fabric="#5f6f60" />
      <RoundTable at={[centre[0], centre[1]]} radius={0.34} height={0.5} />
      <Bowl at={[centre[0], centre[1]]} y={0.53} color="#e4dcc8" />
      <Console at={[into(7.3), zc + 3.5]} facing={inward} width={1.7} />
      <ObjectGroup at={[into(7.3), zc + 3.5]} y={0.82} accent="#b9c0ac" />
      <FloorLamp at={[into(2.3), zc + 2.9]} color={frame.light} />
      <Planter at={[into(2.3), zc - 3.2]} scale={1.15} leaf="#7f9782" />
      <SideTable at={[into(6.3), zc + 2.4]} />
      <TableLamp at={[into(6.3), zc + 2.4]} y={0.5} color={frame.light} />

      {frame.occupied && (
        <>
          <Person at={[centre[0] - 1.3, centre[1]]} facing={Math.PI / 2} pose="chair" figure={RECOVERY_VISITOR} detail={detail} animate={frame.active} />
          <Person at={[centre[0] + 1.3, centre[1]]} facing={-Math.PI / 2} pose="chair" figure={THERAPIST} detail={detail} />
        </>
      )}
      {frame.active && (
        <spotLight position={[centre[0], 2.9, centre[1]]} angle={0.7} penumbra={0.9} intensity={8} distance={8} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function FamilyRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.9), zc - 0.4];
  return (
    <group>
      <Floor frame={frame} material={parquetFloor()} tile={1.6} />

      {/* Acoustic fabric, a stone face and one large work: a family suite. */}
      <OuterFlanks frame={frame} material={plasterSurface('#d3c8b4')} reveal={frame.light} />
      {[-2.2, 0, 2.2].map((offset) => (
        <mesh key={`acoustic-${offset}`} material={feltPanel('#8d8272')} position={[into(4) + offset, 2.0, zc - 4.12]} receiveShadow>
          <boxGeometry args={[2.0, 2.3, 0.07]} />
        </mesh>
      ))}
      <Partition frame={frame} material={plasterSurface('#c9bfae')} />
      <Partition frame={frame} material={plasterSurface('#d8cfbd')} near />
      <SlatWall frame={frame} at={[into(2.3), zc - 4.12]} facing={0} width={2.4} height={2.7} color="#b08a5e" />
      <Artwork at={[into(6.4), zc + 4.1]} facing={Math.PI} size={[1.7, 1.05]} accent={frame.accent} y={2.0} />

      <Ceiling frame={frame} color="#e8e0d0" slot={{ x: into(4.8), z: zc - 0.4, width: 3.4, depth: 0.16 }} />

      {/* A three-seat sofa, two armchairs, a central table and a rug. */}
      <FloorRug at={centre} size={[4.2, 3.2]} color="#4c473d" />
      <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6553" seats={3} />
      <CoffeeTable at={[centre[0], centre[1] + 0.35]} width={1.7} depth={0.95} />
      <Armchair at={[centre[0] - 2.0, centre[1] + 1.5]} facing={Math.PI / 2.5} fabric="#716a58" />
      <Armchair at={[centre[0] + 2.0, centre[1] + 1.5]} facing={-Math.PI / 2.5} fabric="#716a58" />
      <Console at={[into(7.3), zc - 3.2]} facing={inward} width={1.9} />
      <ObjectGroup at={[into(7.3), zc - 3.2]} y={0.82} accent="#c2b49a" />
      <FloorLamp at={[into(6.6), zc + 2.6]} color={frame.light} />
      <Plant at={[into(2.4), zc + 3.6]} scale={1.0} leaf="#7f9782" detail={detail} />
      <SideTable at={[into(2.3), zc + 1.4]} />
      <Glassware at={[centre[0], centre[1] + 0.35]} y={0.46} />

      {frame.occupied && (
        <>
          <Person at={[centre[0] - 0.75, zc - 2.95]} facing={0} pose="chair" figure={MOTHER} detail={detail} />
          <Person at={[centre[0] + 0.75, zc - 2.95]} facing={0} pose="chair" figure={FATHER} detail={detail} />
          <Person at={[centre[0] - 2.05, centre[1] + 1.5]} facing={Math.PI / 2.5} pose="chair" figure={THERAPIST} detail={detail} animate={frame.active} />
        </>
      )}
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
  const desk: Pair = [into(6.3), zc - 0.2];
  return (
    <group>
      <Floor frame={frame} material={oakFloor()} tile={2.4} />

      {/* Walnut veneer, honed stone, a large work and the professional library. */}
      <OuterFlanks frame={frame} material={veneerWall()} reveal={frame.light} />
      <Partition frame={frame} material={travertineSurface()} />
      <Partition frame={frame} material={plasterSurface('#d5cbb8')} near />
      <SlatWall frame={frame} at={[into(2.5), zc - 4.12]} facing={0} width={2.6} height={2.8} color="#b08a5e" />
      <WallGlow frame={frame} at={[into(2.4), zc + 4.14]} facing={Math.PI} width={3.2} />
      <Artwork at={[into(6.8), zc - 4.08]} facing={0} size={[1.7, 1.1]} accent={frame.accent} y={2.1} />

      <Ceiling frame={frame} color="#ece4d4" slot={{ x: into(6.2), z: zc - 0.2, width: 0.14, depth: 3.0 }} />

      {/* The desk, its top in marble, and the seats on the visitor's side. */}
      <FloorRug at={[into(4.8), zc - 0.2]} size={[3.6, 3.2]} color="#3f3b32" />
      <Desk at={desk} facing={facingCorridor} width={2.3} depth={0.95} top={marbleSurface()} />
      <TaskChair at={[into(7.1), zc - 0.2]} facing={facingCorridor} fabric="#3f4a44" />
      <Chair at={[into(4.6), zc - 0.85]} facing={facingOuter} fabric="#54655a" />
      <Chair at={[into(4.6), zc + 0.55]} facing={facingOuter} fabric="#54655a" />
      <DeskObjects at={[into(6.3), zc - 0.2]} y={0.78} facing={facingCorridor} />
      <TableLamp at={[into(7.3), zc - 2.0]} y={0.78} color={frame.light} />

      {/* The library on the near partition, and a tall plant by the window. */}
      <ShelfUnit at={[into(4.4), zc + 4.06]} facing={Math.PI} width={2.2} height={2.2} detail={detail} />
      <Plant at={[into(2.5), zc + 3.5]} scale={1.05} leaf="#7f9782" detail={detail} />
      <SideTable at={[into(5.3), zc + 3.0]} />
      <ObjectGroup at={[into(5.3), zc + 3.0]} y={0.5} accent="#c2b39a" />
      <Bowl at={[into(4.8), zc + 3.0]} y={0.52} color="#e6dcc6" />

      {/* The psychologist behind the desk, and the person they are seeing. */}
      {frame.occupied && (
        <>
          <Person at={[into(7.15), zc - 0.2]} facing={facingCorridor} pose="desk" figure={THERAPIST} detail={detail} />
          <Person at={[into(4.55), zc + 0.55]} facing={facingOuter} pose="chair" figure={CLIENT_WOMAN} detail={detail} animate={frame.active} />
        </>
      )}
      {frame.active && (
        <spotLight position={[desk[0], 2.95, desk[1]]} angle={0.62} penumbra={0.86} intensity={11} distance={9} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function CalmRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const centre: Pair = [into(4.6), zc];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.4} />

      {/* Microcement, a stone focal wall, and almost nothing in front of it. */}
      <OuterFlanks frame={frame} material={microcementSurface('#9d9a86')} />
      <Partition frame={frame} material={travertineSurface()} reveal={frame.light} />
      <Partition frame={frame} material={microcementSurface('#a8a48f')} near />
      <SlatWall frame={frame} at={[into(6.9), zc + 4.12]} facing={Math.PI} width={2.6} height={2.8} color="#c9bda0" />
      <Niche frame={frame} at={[into(2.6), zc - 4.1]} facing={0} />

      <Ceiling frame={frame} color="#e3ddcc" slot={{ x: into(4.5), z: zc, width: 3.6, depth: 0.1 }} />

      {/* Cushions on a woven field, and a low stone table with one bowl. */}
      <FloorRug at={[centre[0], zc - 0.2]} size={[3.8, 3.2]} color="#57554a" />
      <Cushion at={[centre[0] - 1.35, zc - 1.2]} facing={1.2} color="#8f9276" />
      <Cushion at={[centre[0] - 1.35, zc + 1.0]} facing={-1.2} color="#a39a80" />
      <StoneTable at={[centre[0], zc - 0.1]} radius={0.34} height={0.3} color="#cfc4ad" />
      <Plant at={[into(7.2), zc + 3.2]} scale={1.0} leaf="#88a07f" detail={detail} />
      <Planter at={[into(2.5), zc + 3.4]} scale={1.0} leaf="#7f9782" />
      <FloorLamp at={[into(6.8), zc - 3.3]} color={frame.light} />

      {/* A paper pendant low over the centre, and one person seated on the floor. */}
      <PendantLamp at={[centre[0], zc - 0.1]} y={2.3} radius={0.34} color="#f4e7cd" />
      {frame.occupied && (
        <Person at={[centre[0] + 1.5, zc + 0.1]} facing={-Math.PI / 2} pose="floor" figure={CLIENT_WOMAN} detail={detail} animate={frame.active} />
      )}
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

      {/* Acoustic felt panels, timber, and one wide work on the near wall. */}
      <OuterFlanks frame={frame} material={feltPanel('#7c8073')} reveal={frame.light} />
      <Partition frame={frame} material={plasterSurface('#d2c8b6')} />
      <Partition frame={frame} material={plasterSurface('#cec4b2')} near />
      <SlatWall frame={frame} at={[into(6.6), zc - 4.12]} facing={0} width={3.6} height={2.7} color="#b08a5e" />
      <Artwork at={[into(0.9), zc + 3.4]} facing={inward} size={[1.1, 0.8]} accent={frame.accent} y={2.1} />

      {/* A plaster ceiling with a lit ring above the circle, and no table inside. */}
      <Ceiling frame={frame} color="#e9e1d1" ring={{ x: centre[0], z: centre[1], inner: 1.5, outer: 1.72 }} />

      <FloorRug at={centre} size={[4.9, 4.9]} color="#43433a" />
      {Array.from({ length: seats }, (_, index) => {
        const angle = (index / seats) * Math.PI * 2;
        const x = centre[0] + Math.cos(angle) * 2.0;
        const z = centre[1] + Math.sin(angle) * 2.0;
        return <Chair key={`circle-chair-${index}`} at={[x, z]} facing={Math.atan2(centre[0] - x, centre[1] - z)} fabric="#5b5f52" />;
      })}
      <Console at={[into(7.3), zc + 3.7]} facing={inward} width={1.8} />
      <Plant at={[into(2.4), zc + 3.9]} scale={0.9} leaf="#7f9782" detail={detail} />
      <Plant at={[into(2.4), zc - 3.9]} scale={0.9} leaf="#88a07f" detail={detail} />

      {/* The circle is occupied: five people, and the therapist at its head. */}
      {frame.occupied &&
        [0, 1, 2, 4, 6, 8].map((index) => {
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

      {/* Neutral plaster, acoustic felt and a glazed observation panel. */}
      <OuterFlanks frame={frame} material={plasterSurface('#dfd8c9')} reveal={frame.light} />
      <Partition frame={frame} material={feltPanel('#5f665e')} />
      <Partition frame={frame} material={plasterSurface('#d6cebf')} near />
      <SlatWall frame={frame} at={[into(2.4), zc + 4.11]} facing={Math.PI} width={2.2} height={2.6} color="#9aa4a0" />
      <mesh material={glassSurface()} position={[into(6.6), 1.9, zc - 4.12]} receiveShadow>
        <planeGeometry args={[2.4, 1.7]} />
      </mesh>
      <mesh material={litSurface(frame.light, 0.8)} position={[into(6.6), 2.78, zc - 4.08]}>
        <planeGeometry args={[2.4, 0.03]} />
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
      <DisplayShelf at={[into(7.3), zc + 3.2]} facing={inward} width={1.7} height={2.1} />
      <ShelfUnit at={[into(4.4), zc + 4.06]} facing={Math.PI} width={1.9} height={2.1} detail={detail} />
      <Plant at={[into(2.5), zc + 3.6]} scale={0.85} leaf="#7f9782" detail={detail} />
      <Stool at={[into(3.6), zc + 2.4]} fabric="#8a8878" height={0.44} />

      {frame.occupied && (
        <>
          <Person at={[into(7.25), zc - 0.4]} facing={facingCorridor} pose="desk" figure={ASSESSOR} detail={detail} />
          <Person at={[into(4.65), zc - 1.1]} facing={facingOuter} pose="chair" figure={CLIENT_MAN} detail={detail} animate={frame.active} />
        </>
      )}
      {frame.active && (
        <spotLight position={[desk[0], 3.0, desk[1]]} angle={0.6} penumbra={0.8} intensity={12} distance={9} color={frame.light} castShadow={false} />
      )}
    </group>
  );
}

function TraumaRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.6), zc - 0.4];
  return (
    <group>
      <Floor frame={frame} material={stoneFloor()} tile={1.6} />

      {/* Warm plaster, soft felt and one restrained work of nature. */}
      <OuterFlanks frame={frame} material={plasterSurface('#cfc5b2')} reveal={frame.light} />
      <Partition frame={frame} material={microcementSurface('#a9a390')} />
      <Partition frame={frame} material={plasterSurface('#d4cbb9')} near />
      <SlatWall frame={frame} at={[into(6.9), zc + 4.12]} facing={Math.PI} width={2.8} height={2.9} color="#b09a76" />
      <Artwork at={[into(3.0), zc - 4.08]} facing={0} size={[1.3, 0.9]} accent={frame.accent} y={2.05} />
      <Niche frame={frame} at={[into(6.4), zc - 4.1]} facing={0} />
      <WallGlow frame={frame} at={[into(2.4), zc - 4.14]} facing={0} width={2.4} y={2.3} />

      <Ceiling frame={frame} color="#e6dfcf" slot={{ x: into(4.6), z: zc - 0.4, width: 2.2, depth: 0.1 }} />

      {/* Two generous seats, a low table and a woven rug: nothing loud. */}
      <FloorRug at={centre} size={[3.6, 3.0]} color="#4f4a3f" />
      <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6a5c" seats={2} />
      <Armchair at={[centre[0] - 1.7, centre[1] + 1.4]} facing={Math.PI / 2.2} fabric="#6f6c5e" />
      <Armchair at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} fabric="#6f6c5e" />
      <CoffeeTable at={[centre[0], centre[1] + 0.3]} width={1.4} depth={0.8} />
      <Bowl at={[centre[0], centre[1] + 0.3]} y={0.47} color="#e8dfc9" />
      <Cushion at={[centre[0] + 2.7, centre[1] + 2.4]} facing={0.4} color="#a49a84" />
      <FloorLamp at={[into(6.6), zc + 3.0]} color={frame.light} />
      <Plant at={[into(2.4), zc - 3.4]} scale={1.0} leaf="#88a07f" detail={detail} />
      <Console at={[into(7.3), zc + 3.6]} facing={inward} width={1.6} />
      <ObjectGroup at={[into(7.3), zc + 3.6]} y={0.82} accent="#c8bda4" />

      {frame.occupied && (
        <>
          <Person at={[centre[0] - 1.7, centre[1] + 1.4]} facing={Math.PI / 2.2} pose="group" figure={RECOVERY_VISITOR} detail={detail} animate={frame.active} />
          <Person at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} pose="group" figure={THERAPIST} detail={detail} />
        </>
      )}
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
  return (
    <>
      {/* Every room meets its floor in a walnut skirting and a shadow gap, so
          no wall lands on the boards as a raw unfinished edge. */}
      <Skirting frame={frame} />
      <RoomBody room={room} frame={frame} />
    </>
  );
}

function RoomBody({ room, frame }: { room: RoomDefinition; frame: Frame }) {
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
