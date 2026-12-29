import { useMemo } from 'react';
import * as THREE from 'three';
import { RoomDefinition } from './roomsData';
import {
  ceilingEdgeShade,
  ceilingPlaster,
  ceramicFor,
  cornerShade,
  feltPanel,
  glassSurface,
  lightPool,
  litSurface,
  marbleSurface,
  microcementSurface,
  oakFloor,
  oakWood,
  parquetFloor,
  plasterSurface,
  stoneFloor,
  timberCeiling,
  travertineSurface,
  veneerWall,
  wallBaseShade,
  wallWash,
} from './finishes';
import { ChildAdolescentRoom } from './childRoom';
import { Avatar } from './characters';
import {
  Armchair,
  Artwork,
  BookRow,
  BotanicalVase,
  Bowl,
  Chair,
  CoffeeTable,
  Console,
  Cushion,
  Desk,
  DeskObjects,
  DisplayShelf,
  FloorLamp,
  FloorLantern,
  FloorMirror,
  FloorRug,
  FloorSurface,
  Glassware,
  LanternCluster,
  ObjectGroup,
  PendantLamp,
  Plant,
  Planter,
  RoundTable,
  SandGarden,
  Sculpture,
  ShelfUnit,
  SideTable,
  Sofa,
  StoneTable,
  Stool,
  TableLamp,
  TaskChair,
  VisitorChair,
  WallClock,
} from './furniture';
import { DetailLod, StaticBatch } from './StaticBatch';
import { VISITOR_SEATS } from './visitorSeats';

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
  /** True when this device profile can afford real shadows. */
  shadows: boolean;
  /** Shadow map edge chosen for the active quality profile. */
  shadowMapSize: number;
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
export function Floor({ frame, material, tile = 2.4 }: { frame: Frame; material: THREE.Material; tile?: number }) {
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
export function Partition({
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
export function OuterFlanks({ frame, material, reveal }: { frame: Frame; material: THREE.Material; reveal?: string }) {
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
          height={3.3}
          y={1.66}
          material={material}
          reveal={reveal}
        />
      ))}
      {/* The wall above and below the window takes the same finish, so the
          window is set into a real wall rather than a flat plaster block. */}
      <Face
        position={[frame.into(7.89), 0, frame.zc]}
        rotation={[0, inward, 0]}
        width={WINDOW_HALF * 2}
        height={0.76}
        y={2.98}
        material={material}
        reveal={reveal}
      />
      <Face
        position={[frame.into(7.89), 0, frame.zc]}
        rotation={[0, inward, 0]}
        width={WINDOW_HALF * 2}
        height={1.08}
        y={0.54}
        material={material}
      />
      <mesh material={marbleSurface()} position={[frame.into(7.76), 1.084, frame.zc]} castShadow receiveShadow>
        <boxGeometry args={[0.34, 0.042, 3.94]} />
      </mesh>
      <mesh material={oakWood()} position={[frame.into(7.82), 1.05, frame.zc]} receiveShadow>
        <boxGeometry args={[0.12, 0.03, 3.86]} />
      </mesh>
    </group>
  );
}

/** Vertical timber battens over felt: acoustic comfort that also looks calm. */
export function SlatWall({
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
export function Ceiling({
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
      {/* A recessed tray outline gives the ceiling a real edge and breaks the
          flat plane into a dressed architectural surface. */}
      {[
        { size: [6.1, 0.012, 0.03] as Vec3, at: [frame.into(4), y - 0.006, frame.zc - 3.15] as Vec3 },
        { size: [6.1, 0.012, 0.03] as Vec3, at: [frame.into(4), y - 0.006, frame.zc + 3.15] as Vec3 },
        { size: [0.03, 0.012, 6.33] as Vec3, at: [frame.into(4) - 3.05, y - 0.006, frame.zc] as Vec3 },
        { size: [0.03, 0.012, 6.33] as Vec3, at: [frame.into(4) + 3.05, y - 0.006, frame.zc] as Vec3 },
      ].map((strip, index) => (
        <mesh key={`ceiling-tray-${index}`} material={ceilingPlaster('#c5bcab')} position={strip.at}>
          <boxGeometry args={strip.size} />
        </mesh>
      ))}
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
export function TimberCeiling({ frame }: { frame: Frame }) {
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
export function Downlights({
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
export function WallGlow({ frame, at, facing, width, y = 2.1 }: { frame: Frame; at: Pair; facing: number; width: number; y?: number }) {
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

/**
 * One warm key light for the active room, aimed at the room's own centre.
 * The old spot lights relied on a default target at the world origin, so they
 * usually lit the corridor instead of the room; this target sits on the floor
 * under the fitting and can cast a soft real shadow when the profile allows.
 */
export function RoomSpot({
  frame,
  at,
  intensity = 10,
  angle = 0.74,
  distance = 10,
  color = frame.light,
  shadow = true,
}: {
  frame: Frame;
  at: Pair;
  intensity?: number;
  angle?: number;
  distance?: number;
  color?: string;
  shadow?: boolean;
}) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const size = frame.shadowMapSize >= 2048 ? 1024 : 512;
  return (
    <group>
      <primitive object={target} position={[at[0], 0.72, at[1]]} />
      <spotLight
        position={[at[0], 2.96, at[1]]}
        target={target}
        angle={angle}
        penumbra={0.92}
        intensity={intensity}
        distance={distance}
        decay={1.6}
        color={color}
        castShadow={frame.shadows && shadow}
        shadow-mapSize={[size, size]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
    </group>
  );
}

/**
 * Natural daylight entering through the outer window of the active room: a
 * soft, slightly cool key aimed back into the room from just inside the glass.
 * It is mounted only while the room is active and casts a traceable soft
 * shadow on the high profile; balanced and low keep the light without the extra
 * shadow pass. The child room has its own tailored WindowSun.
 */
export function WindowDaylight({ frame }: { frame: Frame }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const { into, zc } = frame;
  const high = frame.shadowMapSize >= 2048;
  return (
    <group>
      <primitive object={target} position={[into(1.6), 0.9, zc]} />
      <spotLight
        position={[into(7.72), 2.42, zc]}
        target={target}
        angle={1.08}
        penumbra={0.98}
        intensity={high ? 18 : 14}
        distance={17}
        decay={1.45}
        color="#fff3dc"
        castShadow={frame.shadows && high}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
    </group>
  );
}

/**
 * Architectural dressing shared by every room: crown moulding with a light
 * cove, outer-wall baseboards, corner pilasters and painted ambient occlusion
 * bands where walls meet floor and ceiling. It uses the shared finishes and
 * keeps every room's own palette and furniture untouched.
 */
function RoomArchitecture({ room, frame }: { room: RoomDefinition; frame: Frame }) {
  const { zc, side } = frame;
  const inward = (-side * Math.PI) / 2;
  const crown = plasterSurface('#e2d9c8');
  const wood =
    room.id === 'individual-therapy' || room.id === 'couples-family' || room.id === 'addiction'
      ? veneerWall()
      : oakWood();
  const cove = litSurface(frame.light, 0.3);
  const baseShade = wallBaseShade();
  const topShade = ceilingEdgeShade();
  const xMid = frame.into(4);
  const xOuter = frame.into(7.86);
  const xCorridor = frame.into(0.12);
  const crownY = 3.23;

  return (
    <group>
      {/* Crown moulding on every wall and a continuous cove line beneath it. */}
      {[-1, 1].map((direction) => (
        <group key={`crown-z-${direction}`}>
          <mesh
            material={crown}
            position={[xMid, crownY, zc + direction * 4.07]}
            receiveShadow
          >
            <boxGeometry args={[7.82, 0.13, 0.1]} />
          </mesh>
          <mesh
            material={cove}
            position={[xMid, crownY - 0.085, zc + direction * 4.12]}
          >
            <boxGeometry args={[7.78, 0.022, 0.025]} />
          </mesh>
          <mesh material={wood} position={[xMid, crownY - 0.15, zc + direction * 4.11]}>
            <boxGeometry args={[7.84, 0.03, 0.045]} />
          </mesh>
        </group>
      ))}
      <mesh material={crown} position={[frame.into(7.82), crownY, zc]} receiveShadow>
        <boxGeometry args={[0.1, 0.13, 8.3]} />
      </mesh>
      <mesh material={cove} position={[xOuter, crownY - 0.085, zc]}>
        <boxGeometry args={[0.025, 0.022, 8.2]} />
      </mesh>
      <mesh material={crown} position={[xCorridor, crownY, zc]} receiveShadow>
        <boxGeometry args={[0.1, 0.13, 8.3]} />
      </mesh>
      <mesh material={cove} position={[frame.into(0.08), crownY - 0.085, zc]}>
        <boxGeometry args={[0.025, 0.022, 8.2]} />
      </mesh>

      {/* Outer-wall baseboard in the room's timber. */}
      <mesh material={wood} position={[frame.into(7.85), 0.055, zc]} receiveShadow castShadow>
        <boxGeometry args={[0.045, 0.11, 8.32]} />
      </mesh>
      <mesh material={cove} position={[frame.into(7.82), 0.116, zc]}>
        <boxGeometry args={[0.02, 0.012, 8.3]} />
      </mesh>

      {/* Slim corner pilasters on the corridor wall corners ground the room's
          vertical edges without crossing the feature walls or the artworks. */}
      {[-1, 1].map((zSide) => {
        const x = xCorridor + (side < 0 ? -0.18 : 0.18);
        return (
          <group key={`pilaster-${zSide}`}>
            <mesh material={wood} position={[x, 1.66, zc + zSide * 3.78]} castShadow receiveShadow>
              <boxGeometry args={[0.1, 3.1, 0.1]} />
            </mesh>
            <mesh material={crown} position={[x, 3.16, zc + zSide * 3.78]}>
              <boxGeometry args={[0.14, 0.08, 0.14]} />
            </mesh>
            <mesh material={crown} position={[x, 0.12, zc + zSide * 3.78]}>
              <boxGeometry args={[0.14, 0.16, 0.14]} />
            </mesh>
          </group>
        );
      })}

      {/* Painted ambient occlusion: wall bases and ceiling junctions. */}
      {[-1, 1].map((direction) => (
        <group key={`ao-z-${direction}`}>
          <mesh
            material={baseShade}
            position={[xMid, 0.25, zc + direction * 4.105]}
            rotation={[0, direction > 0 ? Math.PI : 0, 0]}
          >
            <planeGeometry args={[7.72, 0.5]} />
          </mesh>
          <mesh
            material={topShade}
            position={[xMid, 3.13, zc + direction * 4.105]}
            rotation={[0, direction > 0 ? Math.PI : 0, 0]}
          >
            <planeGeometry args={[7.7, 0.26]} />
          </mesh>
        </group>
      ))}
      {[
        { width: 2.35, z: zc - 3.075 },
        { width: 2.35, z: zc + 3.075 },
        { width: 3.78, z: zc },
      ].map((panel, index) => (
        <group key={`ao-outer-${index}`}>
          <mesh
            material={baseShade}
            position={[xOuter, 0.24, panel.z]}
            rotation={[0, inward, 0]}
          >
            <planeGeometry args={[panel.width, 0.48]} />
          </mesh>
          <mesh
            material={topShade}
            position={[xOuter, 3.13, panel.z]}
            rotation={[0, inward, 0]}
          >
            <planeGeometry args={[panel.width, 0.26]} />
          </mesh>
        </group>
      ))}
      {/* Soft corner occlusion on the four vertical wall junctions: a small
          translucent bevel that grounds every corner the way a baked AO map
          would, at the cost of four tiny planes per room. */}
      {[0, 1].map((wallIndex) => {
        const wallX = wallIndex === 0 ? xCorridor : xOuter;
        const inwardNormal = wallIndex === 0 ? side : -side;
        const rotationY = inwardNormal > 0 ? Math.PI / 2 : -Math.PI / 2;
        return [-1, 1].map((cornerSign) => (
          <mesh
            key={`ao-corner-${wallIndex}-${cornerSign}`}
            material={cornerShade()}
            position={[wallX, 1.66, zc + cornerSign * (4.08 - 0.275)]}
            rotation={[0, rotationY, 0]}
            scale={[cornerSign * inwardNormal < 0 ? -1 : 1, 1, 1]}
          >
            <planeGeometry args={[0.55, 3.15]} />
          </mesh>
        ));
      })}
    </group>
  );
}

/* ------------------------------------------------------------------- rooms */

function RecoveryRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingCorridor = (-side * Math.PI) / 2;
  const inward = facingCorridor;
  const centre: Pair = [into(4.7), zc - 0.6];
  return (
    <group>
      <StaticBatch key={detail} chunkSize={4}>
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
        <FloorRug at={centre} size={[3.4, 3.2]} color="#4a5346" />
        <VisitorChair
          at={[VISITOR_SEATS.addiction.x, VISITOR_SEATS.addiction.z]}
          facing={VISITOR_SEATS.addiction.facing}
          fabric={VISITOR_SEATS.addiction.fabric}
        />
        <Armchair at={[centre[0] + 1.25, centre[1]]} facing={-Math.PI / 2} fabric="#5f6f60" />
        <RoundTable at={[centre[0], centre[1]]} radius={0.34} height={0.5} />
        <Console at={[into(7.3), zc + 3.5]} facing={inward} width={1.7} />
        <ObjectGroup at={[into(7.3), zc + 3.5]} y={0.82} accent="#b9c0ac" />
        <FloorLamp at={[into(4.2), zc - 2.6]} color={frame.light} />
        <Planter at={[into(2.3), zc - 3.2]} scale={1.15} leaf="#7f9782" />
        <SideTable at={[into(6.3), zc + 2.4]} />
        <ShelfUnit at={[into(2.7), zc + 4.06]} facing={Math.PI} width={1.6} height={1.95} detail={detail} />
        <FloorMirror at={[into(7.05), zc + 4.02]} facing={Math.PI} width={0.86} height={1.95} />
        <BookRow at={[into(7.3), zc + 3.02]} y={0.82} facing={inward} count={5} width={0.42} />
        <PendantLamp at={[centre[0], centre[1]]} y={2.45} radius={0.28} color="#ffe8c2" />
        <Artwork at={[into(7.84), zc - 3.3]} facing={inward} size={[0.95, 0.68]} accent={frame.accent} y={2.12} />
        <FloorLantern at={[into(7.15), zc - 3.48]} height={1.3} color="#f7e8c8" />
        <Plant at={[into(7.4), zc + 3.15]} scale={1.0} leaf="#7f9782" detail={detail} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <Bowl at={[centre[0], centre[1]]} y={0.53} color="#e4dcc8" />
          <TableLamp at={[into(6.3), zc + 2.4]} y={0.5} color={frame.light} />
          <Sculpture at={[into(7.3), zc + 4.0]} y={0.82} tone="ceramic" scale={0.9} />
          <BookRow at={[into(6.3), zc + 2.4]} y={0.5} facing={inward} count={2} width={0.22} />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[centre[0] + 1.3, centre[1]]} facing={-Math.PI / 2} seat={0.46} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={centre} angle={0.7} intensity={8} distance={8} />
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
      <StaticBatch key={detail} chunkSize={4}>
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
        <Artwork at={[into(6.2), zc + 4.1]} facing={Math.PI} size={[1.6, 1.0]} accent={frame.accent} y={2.0} />
        <Artwork at={[into(4.2), zc + 4.1]} facing={Math.PI} size={[0.72, 0.56]} accent="#c9b79c" y={1.85} />
        <Artwork at={[into(8.1), zc + 4.1]} facing={Math.PI} size={[0.72, 0.56]} accent="#b9a486" y={1.85} />

        <Ceiling frame={frame} color="#e8e0d0" slot={{ x: into(4.8), z: zc - 0.4, width: 3.4, depth: 0.16 }} />

        {/* A three-seat sofa, two armchairs, a central table and a rug. */}
        <FloorRug at={centre} size={[4.4, 3.4]} color="#4c473d" />
        <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6553" seats={3} />
        <CoffeeTable at={[centre[0], centre[1] + 0.35]} width={1.7} depth={0.95} />
        <Armchair at={[centre[0] - 2.0, centre[1] + 1.5]} facing={Math.PI / 2.5} fabric="#716a58" />
        <VisitorChair
          at={[VISITOR_SEATS['couples-family'].x, VISITOR_SEATS['couples-family'].z]}
          facing={VISITOR_SEATS['couples-family'].facing}
          fabric={VISITOR_SEATS['couples-family'].fabric}
        />
        <Console at={[into(7.3), zc - 3.2]} facing={inward} width={1.9} />
        <Artwork at={[into(7.86), zc - 3.2]} facing={inward} size={[1.25, 0.86]} accent="#c9b79c" y={2.16} />
        <FloorLamp at={[into(6.6), zc + 2.6]} color={frame.light} />
        <Plant at={[into(2.4), zc + 3.6]} scale={1.0} leaf="#7f9782" detail={detail} />
        <SideTable at={[into(2.3), zc + 1.4]} />
        <FloorMirror at={[into(7.84), zc + 3.45]} facing={inward} width={0.9} height={2.0} />
        <PendantLamp at={[centre[0], centre[1] + 0.35]} y={2.4} radius={0.3} color="#ffe7c2" />
        <BookRow at={[into(7.3), zc - 3.72]} y={0.82} facing={inward} count={5} width={0.42} />
        <BotanicalVase at={[centre[0], centre[1] + 0.35]} y={0.46} accent="#d9b39a" scale={1.1} />
        <Plant at={[into(7.35), zc - 2.4]} scale={1.0} leaf="#7f9782" detail={detail} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <ObjectGroup at={[into(7.3), zc - 3.2]} y={0.82} accent="#c2b49a" />
          <Sculpture at={[into(7.3), zc - 2.68]} y={0.82} tone="ceramic" scale={0.9} />
          <Glassware at={[centre[0], centre[1] + 0.35]} y={0.46} />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[centre[0] - 2.05, centre[1] + 1.5]} facing={Math.PI / 2.5} seat={0.46} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={centre} angle={0.8} intensity={9} distance={10} />
      )}
    </group>
  );
}

/** The reference room: a psychologist at a real desk, and the person opposite. */
function IndividualRoom({ frame }: { frame: Frame }) {
  const { into, zc, detail } = frame;
  const facingCorridor = (-frame.side * Math.PI) / 2;
  const desk: Pair = [into(6.3), zc - 0.2];
  return (
    <group>
      <StaticBatch key={detail} chunkSize={4}>
        <Floor frame={frame} material={oakFloor()} tile={2.4} />

        {/* Walnut veneer, honed stone, a large work and the professional library. */}
        <OuterFlanks frame={frame} material={veneerWall()} reveal={frame.light} />
        <Partition frame={frame} material={travertineSurface()} />
        <Partition frame={frame} material={plasterSurface('#d5cbb8')} near />
        <SlatWall frame={frame} at={[into(2.5), zc - 4.12]} facing={0} width={2.6} height={2.8} color="#b08a5e" />
        <WallGlow frame={frame} at={[into(2.4), zc + 4.14]} facing={Math.PI} width={3.2} />
        <Artwork at={[into(6.8), zc - 4.08]} facing={0} size={[1.7, 1.1]} accent={frame.accent} y={2.1} />
        <Console at={[into(6.8), zc - 3.92]} facing={0} width={1.9} />
        <WallClock at={[into(5.1), zc - 4.12]} y={2.38} facing={0} />

        <Ceiling frame={frame} color="#ece4d4" slot={{ x: into(6.2), z: zc - 0.2, width: 0.14, depth: 3.0 }} />

        {/* The desk, its top in marble, and the seats on the visitor's side. */}
        <FloorRug at={[into(4.8), zc - 0.2]} size={[3.8, 3.4]} color="#3f3b32" />
        <Desk at={desk} facing={facingCorridor} width={2.3} depth={0.95} top={marbleSurface()} />
        <TaskChair at={[into(7.1), zc - 0.2]} facing={facingCorridor} fabric="#3f4a44" />
        <VisitorChair
          at={[VISITOR_SEATS['individual-therapy'].x, VISITOR_SEATS['individual-therapy'].z]}
          facing={VISITOR_SEATS['individual-therapy'].facing}
          fabric={VISITOR_SEATS['individual-therapy'].fabric}
        />
        <TableLamp at={[into(7.3), zc - 2.0]} y={0.78} color={frame.light} />

        {/* The library on the near partition, and a tall plant by the window. */}
        <ShelfUnit at={[into(4.4), zc + 4.06]} facing={Math.PI} width={2.2} height={2.2} detail={detail} />
        <Plant at={[into(2.5), zc + 3.5]} scale={1.05} leaf="#7f9782" detail={detail} />
        <SideTable at={[into(5.3), zc + 3.0]} />
        <FloorMirror at={[into(7.55), zc + 4.05]} facing={Math.PI} width={0.86} height={1.95} />
        <BookRow at={[into(5.98), zc - 3.9]} y={0.82} facing={0} count={5} width={0.42} />
        <Artwork at={[into(7.84), zc - 3.3]} facing={facingCorridor} size={[0.95, 0.7]} accent={frame.accent} y={2.15} />
        <FloorLantern at={[into(7.35), zc - 3.08]} height={1.32} color="#f7e8c8" />
        <BotanicalVase at={[into(6.35), zc - 3.9]} y={0.82} accent="#b9c9b5" scale={0.95} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <DeskObjects at={[into(6.3), zc - 0.2]} y={0.78} facing={facingCorridor} />
          <ObjectGroup at={[into(6.8), zc - 3.92]} y={0.82} accent="#c2b39a" />
          <Bowl at={[into(6.45), zc - 3.9]} y={0.84} color="#e6dcc6" />
          <ObjectGroup at={[into(5.3), zc + 3.0]} y={0.5} accent="#c2b39a" />
          <Bowl at={[into(5.75), zc + 3.0]} y={0.52} color="#e6dcc6" />
          <Sculpture at={[into(7.55), zc - 3.9]} y={0.82} tone="bronze" scale={0.82} />
        </StaticBatch>
      </DetailLod>

      {/* The psychologist behind the desk. */}
      {frame.occupied && (
        <Avatar human="therapist" at={[into(7.15), zc - 0.2]} facing={facingCorridor} seat={0.5} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={desk} angle={0.62} intensity={11} distance={9} />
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
      <StaticBatch key={detail} chunkSize={4}>
        <Floor frame={frame} material={stoneFloor()} tile={1.4} />

        {/* Microcement, a stone focal wall, and almost nothing in front of it. */}
        <OuterFlanks frame={frame} material={microcementSurface('#9d9a86')} />
        <Partition frame={frame} material={travertineSurface()} reveal={frame.light} />
        <Partition frame={frame} material={microcementSurface('#a8a48f')} near />
        <SlatWall frame={frame} at={[into(6.9), zc + 4.12]} facing={Math.PI} width={2.6} height={2.8} color="#c9bda0" />
        <Niche frame={frame} at={[into(2.6), zc - 4.1]} facing={0} />

        <Ceiling frame={frame} color="#e3ddcc" slot={{ x: into(4.5), z: zc, width: 3.6, depth: 0.1 }} />

        {/* Cushions on a woven field, and a low stone table with one bowl. */}
        <FloorRug at={[centre[0], zc - 0.2]} size={[4.0, 3.5]} color="#57554a" />
        <Cushion at={[centre[0] - 1.35, zc - 1.2]} facing={1.2} color="#8f9276" />
        <Cushion at={[centre[0] - 1.35, zc + 1.0]} facing={-1.2} color="#a39a80" />
        <Cushion at={[centre[0] + 0.75, zc - 1.75]} facing={0.35} color="#8b9a82" />
        <StoneTable at={[centre[0], zc - 0.1]} radius={0.34} height={0.3} color="#cfc4ad" />
        <VisitorChair
          at={[VISITOR_SEATS['sex-therapy'].x, VISITOR_SEATS['sex-therapy'].z]}
          facing={VISITOR_SEATS['sex-therapy'].facing}
          fabric={VISITOR_SEATS['sex-therapy'].fabric}
        />
        <SandGarden at={[into(7.0), zc + 1.45]} radius={0.46} />
        <LanternCluster at={[into(5.8), zc - 2.1]} color="#f4e4c2" />
        <FloorLantern at={[into(7.4), zc - 2.95]} height={1.3} color="#f6e7c8" />
        <Artwork at={[into(7.84), zc - 3.45]} facing={facingCorridor} size={[0.78, 1.05]} accent={frame.accent} y={2.12} />
        <Plant at={[into(7.2), zc + 3.2]} scale={1.0} leaf="#88a07f" detail={detail} />
        <Planter at={[into(2.5), zc + 3.4]} scale={1.0} leaf="#7f9782" />
        <FloorLamp at={[into(6.8), zc - 3.3]} color={frame.light} />
        <Artwork at={[into(7.86), zc - 3.05]} facing={facingCorridor} size={[1.15, 0.82]} accent={frame.accent} y={2.18} />

        {/* A paper pendant low over the centre, and Noor seated on the floor. */}
        <PendantLamp at={[centre[0], zc - 0.1]} y={2.3} radius={0.34} color="#f4e7cd" />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <Bowl at={[centre[0] + 0.75, zc - 1.75]} y={0.14} color="#d9cdb4" />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[centre[0] - 1.35, zc + 1.0]} facing={Math.PI / 2} seat={0.18} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={centre} angle={0.66} intensity={6} distance={8} color="#f6ecd6" />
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
      <StaticBatch key={detail} chunkSize={4}>
        <Floor frame={frame} material={oakFloor()} tile={2.4} />

        {/* Acoustic felt panels, timber, and one wide work on the near wall. */}
        <OuterFlanks frame={frame} material={feltPanel('#7c8073')} reveal={frame.light} />
        <Partition frame={frame} material={plasterSurface('#d2c8b6')} />
        <Partition frame={frame} material={plasterSurface('#cec4b2')} near />
        <SlatWall frame={frame} at={[into(6.6), zc - 4.12]} facing={0} width={3.6} height={2.7} color="#b08a5e" />
        <Artwork at={[into(0.9), zc + 3.4]} facing={inward} size={[1.1, 0.8]} accent={frame.accent} y={2.1} />
        <Artwork at={[into(4.4), zc + 4.09]} facing={Math.PI} size={[0.8, 0.62]} accent="#bfa9d6" y={2.05} />

        {/* A plaster ceiling with a lit ring above the circle, and no table inside. */}
        <Ceiling frame={frame} color="#e9e1d1" ring={{ x: centre[0], z: centre[1], inner: 1.5, outer: 1.72 }} />

        <FloorRug at={centre} size={[5.1, 5.1]} color="#43433a" />
        {Array.from({ length: seats }, (_, index) => {
          const angle = (index / seats) * Math.PI * 2;
          const x = centre[0] + Math.cos(angle) * 2.0;
          const z = centre[1] + Math.sin(angle) * 2.0;
          if (index === 4) {
            return (
              <VisitorChair
                key="circle-visitor-chair"
                at={[VISITOR_SEATS['anxiety-stress'].x, VISITOR_SEATS['anxiety-stress'].z]}
                facing={VISITOR_SEATS['anxiety-stress'].facing}
                fabric={VISITOR_SEATS['anxiety-stress'].fabric}
              />
            );
          }
          return <Chair key={`circle-chair-${index}`} at={[x, z]} facing={Math.atan2(centre[0] - x, centre[1] - z)} fabric="#5b5f52" />;
        })}
        <Console at={[into(7.3), zc + 3.7]} facing={inward} width={1.8} />
        <Artwork at={[into(7.86), zc + 3.7]} facing={inward} size={[1.3, 0.9]} accent={frame.accent} y={2.12} />
        <Plant at={[into(2.4), zc + 3.9]} scale={0.9} leaf="#7f9782" detail={detail} />
        <Plant at={[into(2.4), zc - 3.9]} scale={0.9} leaf="#88a07f" detail={detail} />
        <FloorMirror at={[into(3.2), zc + 4.06]} facing={Math.PI} width={0.9} height={1.95} />
        <BookRow at={[into(7.3), zc + 2.98]} y={0.82} facing={inward} count={5} width={0.4} />
        <Artwork at={[into(7.84), zc - 3.3]} facing={inward} size={[1.0, 0.75]} accent={frame.accent} y={2.12} />
        <Plant at={[into(7.3), zc - 3.55]} scale={1.05} leaf="#7f9782" detail={detail} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <Glassware at={[into(7.3), zc + 4.18]} y={0.82} />
          <Sculpture at={[into(7.3), zc + 3.58]} y={0.82} tone="ceramic" scale={0.85} />
        </StaticBatch>
      </DetailLod>

      {/* The therapist at the head of the circle; the visitor's chair is empty. */}
      {frame.occupied && (
        <Avatar
          key="circle-therapist"
          human="therapist"
          at={[VISITOR_SEATS['anxiety-stress'].noorX, VISITOR_SEATS['anxiety-stress'].noorZ]}
          facing={VISITOR_SEATS['anxiety-stress'].noorFacing}
          seat={VISITOR_SEATS['anxiety-stress'].noorSeat}
          animate={frame.active}
        />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={centre} angle={0.9} intensity={12} distance={11} />
      )}
    </group>
  );
}

function AssessmentRoom({ frame }: { frame: Frame }) {
  const { into, zc, detail } = frame;
  const facingCorridor = (-frame.side * Math.PI) / 2;
  const inward = facingCorridor;
  const desk: Pair = [into(6.4), zc - 0.4];
  return (
    <group>
      <StaticBatch key={detail} chunkSize={4}>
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
        <FloorRug at={[into(4.9), zc - 0.4]} size={[4.4, 4.4]} color="#3c4142" />
        <Desk at={desk} facing={facingCorridor} width={2.4} depth={0.95} top={marbleSurface()} />
        <TaskChair at={[into(7.2), zc - 0.4]} facing={facingCorridor} fabric="#39424a" />
        <VisitorChair
          at={[VISITOR_SEATS['clinical-psychology'].x, VISITOR_SEATS['clinical-psychology'].z]}
          facing={VISITOR_SEATS['clinical-psychology'].facing}
          fabric={VISITOR_SEATS['clinical-psychology'].fabric}
        />

        {/* A monitor on the desk, angled to the psychologist and set to the side so
            it does not hide her from the doorway. */}
        <group position={[desk[0], 0.78, desk[1]]} rotation={[0, facingCorridor, 0]}>
          <group position={[0.62, 0, 0]}>
            <mesh material={darkWoodFor()} position={[0, 0.012, 0]} castShadow>
              <boxGeometry args={[0.34, 0.024, 0.22]} />
            </mesh>
            <mesh material={darkWoodFor()} position={[0, 0.15, -0.02]} castShadow>
              <boxGeometry args={[0.05, 0.28, 0.06]} />
            </mesh>
            <mesh material={litSurface('#e8f4f2', 0.9)} position={[0, 0.36, -0.04]} castShadow>
              <boxGeometry args={[0.8, 0.48, 0.035]} />
            </mesh>
            <mesh material={litSurface('#9ad3c8', 0.6)} position={[0, 0.36, -0.058]}>
              <planeGeometry args={[0.74, 0.42]} />
            </mesh>
          </group>
        </group>

        {/* Materials kept in order, and the professional library. */}
        <DisplayShelf at={[into(7.3), zc + 3.2]} facing={inward} width={1.7} height={2.1} />
        <ShelfUnit at={[into(4.4), zc + 4.06]} facing={Math.PI} width={1.9} height={2.1} detail={detail} />
        <Plant at={[into(2.5), zc + 3.6]} scale={0.85} leaf="#7f9782" detail={detail} />
        <Stool at={[into(3.6), zc + 2.4]} fabric="#8a8878" height={0.44} />
        <WallClock at={[into(4.35), zc - 4.12]} y={2.42} facing={0} />
        <Artwork at={[into(6.2), zc + 4.1]} facing={Math.PI} size={[0.7, 0.54]} accent="#9ab7c4" y={2.05} />
        <Sculpture at={[into(7.2), zc - 2.8]} y={0.02} tone="ceramic" scale={1.05} />
        <Artwork at={[into(7.84), zc - 3.3]} facing={inward} size={[0.95, 0.7]} accent={frame.accent} y={2.12} />
        <Plant at={[into(7.35), zc - 3.55]} scale={1.0} leaf="#7f9782" detail={detail} />
        <BotanicalVase at={[desk[0], desk[1] + 0.72]} y={0.78} accent="#c9b79c" scale={0.85} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <DeskObjects at={[desk[0], desk[1]]} y={0.78} facing={facingCorridor} />
          <BookRow at={[into(7.16), zc + 3.65]} y={0.54} facing={inward} count={4} width={0.34} />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[into(7.25), zc - 0.4]} facing={facingCorridor} seat={0.5} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={desk} angle={0.62} intensity={11} distance={9} />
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
      <StaticBatch key={detail} chunkSize={4}>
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
        <FloorRug at={centre} size={[3.8, 3.2]} color="#4f4a3f" />
        <Sofa at={[centre[0], zc - 3.0]} facing={0} fabric="#6b6a5c" seats={2} />
        <VisitorChair
          at={[VISITOR_SEATS['trauma-grief'].x, VISITOR_SEATS['trauma-grief'].z]}
          facing={VISITOR_SEATS['trauma-grief'].facing}
          fabric={VISITOR_SEATS['trauma-grief'].fabric}
        />
        <Armchair at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} fabric="#6f6c5e" />
        <CoffeeTable at={[centre[0], centre[1] + 0.3]} width={1.4} depth={0.8} />
        <Cushion at={[centre[0] + 2.7, centre[1] + 2.4]} facing={0.4} color="#a49a84" />
        <Cushion at={[centre[0] - 1.2, centre[1] + 2.2]} facing={-0.3} color="#8f927e" />
        <FloorLamp at={[into(6.6), zc + 3.0]} color={frame.light} />
        <Plant at={[into(2.4), zc - 3.4]} scale={1.0} leaf="#88a07f" detail={detail} />
        <Console at={[into(7.3), zc + 3.6]} facing={inward} width={1.6} />
        <Artwork at={[into(7.86), zc + 3.6]} facing={inward} size={[1.2, 0.85]} accent={frame.accent} y={2.1} />
        <ShelfUnit at={[into(2.6), zc + 4.06]} facing={Math.PI} width={1.6} height={1.9} detail={detail} />
        <SideTable at={[into(6.2), zc + 2.3]} />
        <BookRow at={[into(7.3), zc + 3.95]} y={0.82} facing={inward} count={4} width={0.38} />
        <Artwork at={[into(7.84), zc - 3.3]} facing={inward} size={[1.0, 0.72]} accent={frame.accent} y={2.12} />
        <Plant at={[into(7.3), zc - 3.55]} scale={1.05} leaf="#88a07f" detail={detail} />
        <FloorLantern at={[into(7.15), zc + 2.85]} height={1.25} color="#f4e6c9" />
        <BotanicalVase at={[centre[0], centre[1] + 0.3]} y={0.45} accent="#c9b79c" scale={0.95} />
      </StaticBatch>

      <DetailLod maxDistance={9}>
        <StaticBatch key={`fine-${detail}`}>
          <Bowl at={[centre[0], centre[1] + 0.3]} y={0.47} color="#e8dfc9" />
          <ObjectGroup at={[into(7.3), zc + 3.6]} y={0.82} accent="#c8bda4" />
          <TableLamp at={[into(6.2), zc + 2.3]} y={0.5} color={frame.light} />
          <Sculpture at={[into(7.3), zc + 3.2]} y={0.82} tone="ceramic" scale={0.85} />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[centre[0] + 1.7, centre[1] + 1.4]} facing={-Math.PI / 2.2} seat={0.46} animate={frame.active} />
      )}
      {frame.active && (
        <RoomSpot frame={frame} at={centre} angle={0.75} intensity={7} distance={9} />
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
          no wall lands on the boards as a raw unfinished edge. The shared
          architecture adds crown, baseboards, pilasters and ambient occlusion. */}
      <StaticBatch key={`${room.id}-arch`} chunkSize={4}>
        <Skirting frame={frame} />
        <RoomArchitecture room={room} frame={frame} />
      </StaticBatch>
      <RoomBody room={room} frame={frame} />
      {frame.active && room.id !== 'child-adolescent' && <WindowDaylight frame={frame} />}
    </>
  );
}

function RoomBody({ room, frame }: { room: RoomDefinition; frame: Frame }) {
  // The child and adolescent room is built in its own module: four working
  // zones, its own furniture and its own people.
  if (room.id === 'child-adolescent') return <ChildAdolescentRoom frame={frame} />;
  switch (room.id) {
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
