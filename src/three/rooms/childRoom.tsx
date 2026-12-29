import { useMemo } from 'react';
import * as THREE from 'three';
import { Avatar } from './characters';
import {
  Armchair,
  Artwork,
  BookRow,
  Bowl,
  Bunting,
  Chair,
  CloudMobile,
  CoffeeTable,
  Contact,
  Cushion,
  Desk,
  Disc,
  FloorRug,
  ObjectGroup,
  PendantLamp,
  Plant,
  Planter,
  RoundTable,
  ShelfUnit,
  Sheet,
  SideTable,
  Sofa,
  Solid,
  TableLamp,
  TaskChair,
  ToyShelf,
  VisitorChair,
} from './furniture';
import { DetailLod, StaticBatch } from './StaticBatch';
import { VISITOR_SEATS } from './visitorSeats';
import {
  Downlights,
  Floor,
  OuterFlanks,
  Partition,
  RoomSpot,
  SlatWall,
  TimberCeiling,
  WallGlow,
  type Frame,
} from './interiors';
import {
  ceilingPlaster,
  ceramicFor,
  darkBronze,
  darkWood,
  fabricFor,
  glassSurface,
  litSurface,
  marbleSurface,
  oakWood,
  plasterSurface,
  rugFor,
  veneerWall,
  wallWash,
} from './finishes';

/*
 * The child and adolescent psychology room.
 *
 * Four working areas in one room, laid out the way a clinic lays them out, with
 * the walking path from the door to the window left clear:
 *
 *   A  play therapy      into 2.6–4.7,  z zc-0.7 … zc+1.9
 *   B  child assessment  into 1.2–3.6,  z zc-2.5 … zc-0.9
 *   C  adolescent lounge into 5.2–7.8,  z zc-3.9 … zc-2.1
 *   D  psychologist desk into 5.4–7.4,  z zc-0.4 … zc+0.7
 *
 * Nothing here is a placeholder box standing in for a piece of furniture: every
 * object is built from rounded, bevelled solids on real legs, at real sizes, and
 * the three people are the rigged avatar from ./characters, seated at the actual
 * seat height of the furniture they are sitting on.
 */

type Pair = [number, number];

/* ------------------------------------------------------------ room-specific */

const SCREEN = new THREE.MeshStandardMaterial({
  color: '#0f1518',
  roughness: 0.22,
  metalness: 0.1,
  emissive: '#20404a',
  emissiveIntensity: 0.35,
});
const PAPER = new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.92, metalness: 0 });

/** A two-storey dollhouse: an open front, three rooms and a pitched roof. */
function Dollhouse({ at, facing = 0 }: { at: Pair; facing?: number }) {
  const timber = oakWood();
  const wall = veneerWall();
  const width = 0.92;
  const depth = 0.42;
  // The board the house stands on, on the floor, so the house is not floating.
  const floorY = 0.07;
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.5, 1]} strength={0.8} />
      {/* A low plinth on the floor, so the house stands on a base of its own. */}
      <Solid width={width + 0.1} height={0.07} depth={depth + 0.1} material={timber} position={[0, 0.035, 0]} radius={0.02} bevel={0.008} />
      {/* Back, two floors, two side walls and the centre partition. */}
      <Sheet width={width} height={0.86} material={wall} position={[0, floorY + 0.43, -depth / 2 + 0.02]} rotation={[0, 0, 0]} />
      {[-width / 2, width / 2].map((x) => (
        <Solid key={`doll-side-${x}`} width={0.04} height={0.86} depth={depth} material={timber} position={[x, floorY + 0.43, 0]} radius={0.012} bevel={0.006} />
      ))}
      <Solid width={width} height={0.04} depth={depth} material={timber} position={[0, floorY, 0]} radius={0.012} bevel={0.006} />
      <Solid width={width} height={0.035} depth={depth} material={timber} position={[0, floorY + 0.44, 0]} radius={0.012} bevel={0.006} />
      <Solid width={0.035} height={0.86} depth={depth} material={timber} position={[0, floorY + 0.43, 0]} radius={0.01} bevel={0.005} />
      {/* The roof: two pitched panels that meet at a ridge above the walls, each
          one rotated about its own centre so its lower edge sits on the eave. */}
      {[-1, 1].map((side) => {
        const run = width / 2 + 0.06;
        const rise = 0.16;
        const slope = Math.atan2(rise, run);
        return (
          <Solid
            key={`roof-${side}`}
            width={Math.hypot(run, rise)}
            height={0.035}
            depth={depth + 0.16}
            material={darkWood()}
            position={[side * run / 2, floorY + 0.86 + rise / 2, 0]}
            rotation={[0, 0, -side * slope]}
            radius={0.01}
            bevel={0.005}
          />
        );
      })}
      {/* A window in each room, and a little furniture in the ground floor. */}
      {[-width / 4, width / 4].map((x) => (
        <mesh key={`doll-window-${x}`} material={glassSurface()} position={[x, floorY + 0.62, -depth / 2 + 0.03]}>
          <planeGeometry args={[0.16, 0.16]} />
        </mesh>
      ))}
      <Solid width={0.16} height={0.11} depth={0.13} material={fabricFor('#c9a3a0')} position={[-width / 4, floorY + 0.09, 0.02]} radius={0.02} />
      <Solid width={0.14} height={0.14} depth={0.12} material={fabricFor('#a9bfa4')} position={[width / 4, floorY + 0.1, 0.02]} radius={0.02} />
      <Solid width={0.2} height={0.05} depth={0.12} material={darkWood()} position={[width / 4, floorY + 0.53, 0.03]} radius={0.015} />
    </group>
  );
}

/** A tower of building blocks, each one resting on the one below it. */
function BlockStack({ at, scale = 1 }: { at: Pair; scale?: number }) {
  const blocks: { size: number; colour: string; x: number; y: number; z: number; turn: number }[] = [
    { size: 0.11, colour: '#d9b96a', x: 0, y: 0.055, z: 0, turn: 0 },
    { size: 0.1, colour: '#a9c3d8', x: 0.008, y: 0.165, z: 0.004, turn: 0.28 },
    { size: 0.09, colour: '#c9a3a0', x: -0.006, y: 0.265, z: -0.004, turn: 0.62 },
    { size: 0.075, colour: '#a9bfa4', x: 0.004, y: 0.35, z: 0.006, turn: 0.9 },
  ];
  return (
    <group position={[at[0], 0, at[1]]} scale={scale}>
      {blocks.map((block, index) => (
        <Solid
          key={`block-${index}`}
          width={block.size}
          height={block.size}
          depth={block.size}
          material={ceramicFor(block.colour)}
          position={[block.x, block.y, block.z]}
          rotation={[0, block.turn, 0]}
          radius={0.014}
          bevel={0.005}
        />
      ))}
      {/* Two blocks laid out beside the tower, as a child leaves them. */}
      <Solid width={0.09} height={0.09} depth={0.09} material={ceramicFor('#e8b4c8')} position={[0.16, 0.045, 0.08]} rotation={[0, 0.4, 0]} radius={0.012} bevel={0.004} />
      <Solid width={0.08} height={0.08} depth={0.08} material={ceramicFor('#c9d39a')} position={[-0.14, 0.04, 0.1]} rotation={[0, 0.9, 0]} radius={0.012} bevel={0.004} />
    </group>
  );
}

/** A child's drawing easel: an A-frame, a board and a sheet of paper on it. */
function Easel({ at, facing = 0 }: { at: Pair; facing?: number }) {
  const timber = oakWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.2, 1.2]} strength={0.8} />
      {[-1, 1].map((side) => (
        <Solid
          key={`easel-leg-${side}`}
          width={0.05}
          height={1.16}
          depth={0.05}
          material={timber}
          position={[side * 0.26, 0.58, side * 0.06]}
          rotation={[side * 0.1, 0, side * 0.03]}
          radius={0.014}
          bevel={0.006}
        />
      ))}
      {/* The board, tilted back, with the paper clipped to it. */}
      <group position={[0, 0.78, 0.02]} rotation={[-0.16, 0, 0]}>
        <Solid width={0.62} height={0.66} depth={0.03} material={timber} radius={0.02} bevel={0.008} />
        <mesh material={PAPER} position={[0, 0.01, 0.018]}>
          <planeGeometry args={[0.54, 0.58]} />
        </mesh>
        {/* Two strokes of chalk on the paper: something is being drawn. */}
        {[
          { x: -0.1, y: 0.06, w: 0.24, h: 0.02, r: 0.3, c: '#c98a9a' },
          { x: 0.06, y: -0.06, w: 0.2, h: 0.02, r: -0.5, c: '#7f9ab8' },
        ].map((stroke, index) => (
          <mesh key={`stroke-${index}`} position={[stroke.x, stroke.y, 0.02]} rotation={[0, 0, stroke.r]}>
            <planeGeometry args={[stroke.w, stroke.h]} />
            <meshBasicMaterial color={stroke.c} transparent opacity={0.75} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* The tray under the board, with the crayons on it. */}
      <Solid width={0.6} height={0.03} depth={0.1} material={timber} position={[0, 0.44, 0.09]} radius={0.012} />
      {['#c98a9a', '#7f9ab8', '#c9b96a', '#8fa48a'].map((colour, index) => (
        <mesh
          key={`crayon-${index}`}
          material={ceramicFor(colour)}
          position={[-0.16 + index * 0.1, 0.47, 0.09]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.009, 0.009, 0.11, 10]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A play rug: a woven field with a painted path, so the floor of the play corner
 * reads as somewhere to sit down rather than a rectangle of colour.
 */
function PlayRug({ at, size }: { at: Pair; size: Pair }) {
  const rings = [
    { radius: 0.82, colour: '#c8b48a' },
    { radius: 0.6, colour: '#a9bfa4' },
    { radius: 0.36, colour: '#d9c9a4' },
  ];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Solid width={size[0] + 0.06} height={0.016} depth={size[1] + 0.06} radius={0.08} bevel={0.006} material={fabricFor('#cfc4ac')} position={[0, 0.02, 0]} />
      <Solid width={size[0]} height={0.024} depth={size[1]} radius={0.09} bevel={0.007} material={rugFor('#7e8c78')} position={[0, 0.034, 0]} />
      {rings.map((ring, index) => (
        <mesh key={`rug-ring-${index}`} material={rugFor(ring.colour)} position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[ring.radius - 0.1, ring.radius, 40]} />
        </mesh>
      ))}
    </group>
  );
}

/** Decorative wall panelling: vertical boards with a shadow gap between them. */
function WallPanels({
  frame,
  at,
  facing,
  width,
  height,
  y = 1.6,
}: {
  frame: Frame;
  at: Pair;
  facing: number;
  width: number;
  height: number;
  y?: number;
}) {
  const boards = Math.max(4, Math.round(width / 0.3));
  const pitch = width / boards;
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={veneerWall()} position={[0, 0, 0.012]} receiveShadow>
        <planeGeometry args={[width, height]} />
      </mesh>
      {Array.from({ length: boards }, (_, index) => (
        <Solid
          key={`panel-${index}`}
          width={pitch - 0.028}
          height={height - 0.06}
          depth={0.03}
          material={oakWood()}
          position={[-width / 2 + pitch / 2 + index * pitch, 0, 0.032]}
          radius={0.008}
          bevel={0.004}
        />
      ))}
      {/* A champagne reveal along the top, catching the cove light. */}
      <mesh material={litSurface(frame.light, 0.45)} position={[0, height / 2 + 0.02, 0.05]}>
        <planeGeometry args={[width, 0.018]} />
      </mesh>
    </group>
  );
}

/** The psychologist's desk: two monitors, a keyboard and a task lamp on it. */
function Workstation({ at, facing = 0 }: { at: Pair; facing?: number }) {
  const metal = darkBronze();
  const timber = darkWood();
  const screens: { x: number; turn: number; width: number }[] = [
    { x: -0.48, turn: 0.32, width: 0.55 },
    { x: 0.48, turn: -0.28, width: 0.5 },
  ];
  return (
    <group position={[at[0], 0.78, at[1]]} rotation={[0, facing, 0]}>
      {screens.map((screen, index) => (
        <group key={`monitor-${index}`} position={[screen.x, 0, -0.14]} rotation={[0, screen.turn, 0]}>
          {/* The stand: a foot, a stem and the VESA plate. */}
          <Disc radius={0.11} height={0.018} material={metal} position={[0, 0.01, 0]} />
          <Solid width={0.04} height={0.2} depth={0.035} material={metal} position={[0, 0.11, 0]} radius={0.012} />
          {/* The panel, with a bezel and the screen set inside it. */}
          <Solid width={screen.width} height={screen.width * 0.6} depth={0.025} material={timber} position={[0, 0.32, 0]} radius={0.012} bevel={0.005} />
          <mesh material={SCREEN} position={[0, 0.32, 0.016]}>
            <planeGeometry args={[screen.width - 0.045, screen.width * 0.6 - 0.045]} />
          </mesh>
        </group>
      ))}
      {/* The keyboard, angled a little towards the person, and a mouse beside it. */}
      <Solid width={0.42} height={0.018} depth={0.14} material={timber} position={[0, 0.012, 0.2]} radius={0.012} />
      {Array.from({ length: 4 }, (_, row) => (
        <Solid
          key={`key-row-${row}`}
          width={0.38}
          height={0.006}
          depth={0.022}
          material={ceramicFor('#d8d3c6')}
          position={[0, 0.022, 0.155 + row * 0.03]}
          radius={0.004}
        />
      ))}
      <Solid width={0.06} height={0.024} depth={0.1} material={ceramicFor('#cfcabd')} position={[0.3, 0.014, 0.2]} radius={0.02} />
    </group>
  );
}

/* ------------------------------------------------------------------- the room */

/**
 * The daylight that comes through the outer window: one soft shadow-casting spot
 * aimed back into the room from just inside the glass, so the boards in front of
 * the window are actually lit by the window and the furniture casts a real soft
 * shadow away from it. It is a spot rather than a directional because a spot
 * inside the glass is not blocked by the wall, and its target is placed in the
 * scene so it aims at the room and not at the world origin.
 */
function WindowSun({ frame }: { frame: Frame }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const { into, zc } = frame;
  return (
    <group>
      <primitive object={target} position={[into(2.2), 0.85, zc]} />
      <spotLight
        position={[into(7.75), 2.35, zc]}
        target={target}
        angle={1.02}
        penumbra={0.96}
        intensity={frame.active ? 18 : 10}
        distance={17}
        decay={1.4}
        color="#fff3da"
        castShadow={frame.active && frame.shadows && frame.shadowMapSize >= 2048}
        shadow-mapSize={[
          frame.shadowMapSize >= 2048 ? 1024 : 512,
          frame.shadowMapSize >= 2048 ? 1024 : 512,
        ]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
      />
    </group>
  );
}

export function ChildAdolescentRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;

  // A. Play therapy: the rug, the dollhouse, the blocks and the child.
  const play: Pair = [into(3.6), zc + 0.75];
  // B. Child assessment: the low desk, the two chairs and the easel.
  const assess: Pair = [into(4.9), zc - 1.15];
  // C. Adolescent lounge: the sofa, two armchairs and the low table.
  const lounge: Pair = [into(6.6), zc - 3.75];
  // D. The psychologist's own desk, with the workstation on it.
  const desk: Pair = [into(6.2), zc + 0.05];

  const veneer = veneerWall();
  const stone = marbleSurface();

  return (
    <group>
      <StaticBatch key={detail} chunkSize={4}>
        <Floor frame={frame} material={oakWood()} tile={2.4} />

        {/* Layered walls: warm plaster, oak panelling, one walnut slat face. */}
        <OuterFlanks frame={frame} material={plasterSurface('#e0d6c2')} reveal={frame.light} />
        <Partition frame={frame} material={plasterSurface('#d3c9b5')} reveal={frame.light} />
        <Partition frame={frame} material={plasterSurface('#ded4c0')} near />
        <SlatWall frame={frame} at={[into(2.4), zc - 4.12]} facing={0} width={2.4} height={2.7} color="#c9a86a" />
        <WallPanels frame={frame} at={[into(6.2), zc - 4.1]} facing={0} width={3.2} height={2.5} y={1.45} />
        <WallGlow frame={frame} at={[into(4.4), zc - 4.14]} facing={0} width={1.6} y={2.2} />

        {/* The ceiling is one timber soffit, with a lit channel recessed over the
            desk half. A second full plaster ceiling would sit below the battens
            and hide them, so the channel is built here rather than by stacking
            two room-wide ceilings. */}
        <TimberCeiling frame={frame} />
        <group position={[desk[0], 3.29, desk[1]]}>
          <mesh material={ceilingPlaster('#d9d2c2')} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
            <planeGeometry args={[0.28, 2.8]} />
          </mesh>
          <mesh material={litSurface(frame.light, 0.55)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.004, 0]}>
            <planeGeometry args={[0.17, 2.7]} />
          </mesh>
          <mesh material={wallWash(frame.light, 0.1)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.014, 0]}>
            <planeGeometry args={[0.24, 3.4]} />
          </mesh>
        </group>
        <Downlights frame={frame} y={3.3} strength={0.28} xs={[2.2, 4.4, 6.8]} zs={[-2.6, 0.3, 2.4]} spread={1.2} />

        {/* The child's own gallery on the near partition: three drawings and a
            large work above them. */}
        {[-0.9, 0, 0.9].map((offset, index) => (
          <Artwork
            key={`gallery-${index}`}
            at={[into(3.4) + offset, zc + 4.08]}
            facing={Math.PI}
            size={[0.62, 0.46]}
            accent={['#e8b4c8', '#a9c3d8', '#c9d39a'][index]}
            y={1.72}
          />
        ))}
        <Artwork at={[into(3.4), zc + 4.08]} facing={Math.PI} size={[1.4, 0.9]} accent={frame.accent} y={2.34} />
        <Artwork at={[into(7.84), zc - 3.25]} facing={facingCorridor} size={[0.85, 0.65]} accent="#a9c3d8" y={2.0} />
        <Artwork at={[into(7.84), zc + 3.25]} facing={facingCorridor} size={[0.85, 0.65]} accent="#e8b4c8" y={2.0} />

        {/* ---- A. Play therapy ---------------------------------------------- */}
        <PlayRug at={play} size={[2.8, 2.4]} />
        <Dollhouse at={[into(4.5), zc + 1.15]} facing={facingCorridor} />
        <BlockStack at={[into(2.9), zc + 0.05]} />
        <Chair at={[into(3.4), zc + 0.95]} facing={facingOuter} fabric="#8fa4a0" scale={0.7} />
        <Cushion at={[into(2.5), zc + 1.5]} facing={-0.4} color="#c2a468" />
        <RoundTable at={[into(4.3), zc - 0.15]} radius={0.36} height={0.4} />
        <ToyShelf at={[into(3.6), zc - 4.0]} facing={0} width={1.6} detail={detail} />
        <CloudMobile at={[play[0], play[1]]} y={3.0} />
        <Bunting at={[into(5.7), zc - 0.2]} y={2.96} span={3.3} facing={Math.PI / 2} />
        <PendantLamp at={[play[0], play[1]]} y={2.5} radius={0.3} color={frame.light} />

        {/* ---- B. Child assessment ------------------------------------------ */}
        <Desk at={assess} facing={facingCorridor} width={1.6} depth={0.7} height={0.58} top={stone} />
        <Chair at={[into(3.9), zc - 1.15]} facing={facingOuter} fabric="#a9bfa4" scale={0.76} />
        <Chair at={[into(5.9), zc - 1.15]} facing={facingCorridor} fabric="#c9a3a0" scale={0.9} />
        <Easel at={[into(1.4), zc - 0.55]} facing={facingCorridor} />
        <ShelfUnit at={[into(1.4), zc - 4.0]} facing={0} width={1.5} height={1.9} detail={detail} />

        {/* ---- C. Adolescent lounge ----------------------------------------- */}
        <FloorRug at={[into(6.6), zc - 2.55]} size={[3.4, 2.9]} color="#4b4f48" />
        <Sofa at={[into(6.6), zc - 3.75]} facing={0} fabric="#5f6b62" seats={3} />
        <CoffeeTable at={[into(6.6), zc - 2.45]} width={1.2} depth={0.7} />
        <Armchair at={[into(5.5), zc - 1.55]} facing={facingOuter} fabric="#6d7a6e" />
        <Armchair at={[into(7.5), zc - 1.55]} facing={facingCorridor} fabric="#6d7a6e" />
        <SideTable at={[into(7.6), zc - 3.9]} />
        <Plant at={[into(4.9), zc - 3.9]} scale={1.0} leaf="#7f9782" detail={detail} />
        <Planter at={[into(4.9), zc - 2.6]} scale={0.9} leaf="#88a07f" />

        {/* ---- D. Psychologist's workspace ---------------------------------- */}
        <Desk at={desk} facing={facingCorridor} width={1.9} depth={0.8} height={0.75} top={veneer} />
        <TaskChair at={[into(7.2), zc + 0.05]} facing={facingCorridor} fabric="#3f4a44" />
        <Workstation at={desk} facing={facingCorridor} />
        <ShelfUnit at={[into(3.0), zc + 4.06]} facing={Math.PI} width={2.0} height={2.2} detail={detail} />
        <Plant at={[into(7.6), zc + 1.9]} scale={1.05} leaf="#7f9782" detail={detail} />
        <Planter at={[into(1.4), zc + 3.6]} scale={0.85} leaf="#7f9782" />

        {/* The psychologist at her desk, and the visitor's chair opposite her. */}
        <VisitorChair
          at={[VISITOR_SEATS['child-adolescent'].x, VISITOR_SEATS['child-adolescent'].z]}
          facing={VISITOR_SEATS['child-adolescent'].facing}
          fabric={VISITOR_SEATS['child-adolescent'].fabric}
        />
        <mesh material={wallWash(frame.light, 0.16)} position={[into(7.86), 1.9, zc]} rotation={[0, facingCorridor, 0]}>
          <planeGeometry args={[3.6, 2.6]} />
        </mesh>
      </StaticBatch>

      <DetailLod maxDistance={10}>
        <StaticBatch key={`fine-${detail}`}>
          {/* Drawing paper, a pencil pot and a cognitive puzzle left on the desk. */}
          <Sheet width={0.4} height={0.3} material={PAPER} position={[assess[0] - 0.3, 0.585, assess[1] + 0.05]} rotation={[-Math.PI / 2, 0, 0.12]} />
          <Sheet width={0.32} height={0.26} material={PAPER} position={[assess[0] + 0.15, 0.585, assess[1] - 0.05]} rotation={[-Math.PI / 2, 0, -0.2]} />
          {['#c98a9a', '#7f9ab8', '#c9b96a'].map((colour, index) => (
            <mesh
              key={`pot-pencil-${index}`}
              material={ceramicFor(colour)}
              position={[assess[0] + 0.52 + index * 0.02, 0.66, assess[1] + 0.1]}
              rotation={[0.1, 0, 0.16 - index * 0.1]}
              castShadow
            >
              <cylinderGeometry args={[0.007, 0.007, 0.15, 8]} />
            </mesh>
          ))}
          <mesh material={ceramicFor('#e6dcc6')} position={[assess[0] + 0.52, 0.61, assess[1] + 0.1]} castShadow>
            <cylinderGeometry args={[0.05, 0.045, 0.09, 16]} />
          </mesh>
          <ObjectGroup at={[into(6.6), zc - 2.45]} y={0.46} accent="#c2b39a" />
          <Bowl at={[into(6.6) - 0.2, zc - 2.45]} y={0.48} color="#e6dcc6" />
          <TableLamp at={[into(7.6), zc - 3.9]} y={0.5} color={frame.light} />
          <TableLamp at={[desk[0] + 0.1, desk[1] - 0.78]} y={0.78} color={frame.light} />
          <BookRow at={[into(3.6), zc - 4.0]} y={0.85} facing={0} count={5} width={0.9} />
        </StaticBatch>
      </DetailLod>

      {frame.occupied && (
        <Avatar human="therapist" at={[into(7.2), zc + 0.05]} facing={facingCorridor} seat={0.46} animate={frame.active} />
      )}

      {/* The room's own light, strongest where someone is working. */}
      {frame.active && <WindowSun frame={frame} />}
      {frame.active && (
        <>
          <RoomSpot frame={frame} at={desk} angle={0.66} intensity={10} distance={9} color="#fff0d8" shadow={false} />
          <RoomSpot frame={frame} at={play} angle={0.8} intensity={8} distance={8} shadow={false} />
          <RoomSpot frame={frame} at={lounge} angle={0.8} intensity={7} distance={9} shadow={false} />
        </>
      )}
    </group>
  );
}
