import { useMemo } from 'react';
import * as THREE from 'three';
import { Avatar } from './characters';
import {
  Armchair,
  Artwork,
  Bowl,
  Chair,
  CoffeeTable,
  Contact,
  Cushion,
  CushionPiece,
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
  Sofa,
  Solid,
  Stool,
  TableLamp,
  TaskChair,
  ToyShelf,
  Turned,
} from './furniture';
import {
  Ceiling,
  Downlights,
  Floor,
  OuterFlanks,
  Partition,
  SlatWall,
  TimberCeiling,
  WallGlow,
  type Frame,
} from './interiors';
import {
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
 * Four working areas in one room, laid out as a real clinic would lay them out:
 * the play therapy corner and the child assessment desk on the corridor side,
 * the adolescent lounge and the psychologist's own workspace on the window side,
 * with the walking path from the door left clear between them.
 *
 *   A  play therapy      into 1.8–5.0,  z zc+0.1 … zc+3.1
 *   B  child assessment  into 2.1–4.6,  z zc-1.2 … zc-3.8
 *   C  adolescent lounge into 4.7–7.8,  z zc-0.8 … zc-4.1
 *   D  psychologist desk into 5.4–7.6,  z zc+1.6 … zc+3.6
 *
 * Nothing here is a placeholder box standing in for a piece of furniture: every
 * object is built from rounded, bevelled solids on real legs, at real sizes, and
 * the three people are the rigged avatar from ./characters, seated on the actual
 * seat heights of the furniture they are sitting on.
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
  const floorY = 0.42;
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.5, 1]} strength={0.8} />
      {/* A low plinth, so the house stands clear of the floor. */}
      <Solid width={width + 0.1} height={0.07} depth={depth + 0.1} material={timber} position={[0, floorY - 0.035, 0]} radius={0.02} bevel={0.008} />
      {/* Back, two floors, two side walls and the centre partition. */}
      <Sheet width={width} height={0.86} material={wall} position={[0, floorY + 0.43, -depth / 2 + 0.02]} />
      {[-width / 2, width / 2].map((x) => (
        <Solid key={`doll-side-${x}`} width={0.04} height={0.86} depth={depth} material={timber} position={[x, floorY + 0.43, 0]} radius={0.012} bevel={0.006} />
      ))}
      <Solid width={width} height={0.04} depth={depth} material={timber} position={[0, floorY, 0]} radius={0.012} bevel={0.006} />
      <Solid width={width} height={0.035} depth={depth} material={timber} position={[0, floorY + 0.44, 0]} radius={0.012} bevel={0.006} />
      <Solid width={0.035} height={0.86} depth={depth} material={timber} position={[0, floorY + 0.43, 0]} radius={0.01} bevel={0.005} />
      {/* The roof: two pitched panels meeting at a ridge. */}
      {[-1, 1].map((side) => (
        <Solid
          key={`roof-${side}`}
          width={width / 2 + 0.1}
          height={0.035}
          depth={depth + 0.14}
          material={darkWood()}
          position={[side * width / 4, floorY + 0.94, 0]}
          rotation={[0, 0, side * 0.5]}
          radius={0.01}
          bevel={0.005}
        />
      ))}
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
    { x: -0.42, turn: 0.3, width: 0.6 },
    { x: 0.3, turn: -0.24, width: 0.5 },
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

export function ChildAdolescentRoom({ frame }: { frame: Frame }) {
  const { into, zc, side, detail } = frame;
  const facingOuter = (side * Math.PI) / 2;
  const facingCorridor = (-side * Math.PI) / 2;

  // A. Play therapy: the rug, the dollhouse, the blocks and the child.
  const play: Pair = [into(3.3), zc + 1.6];
  // B. Child assessment: the low desk and the drawing easel.
  const assess: Pair = [into(3.1), zc - 2.5];
  // C. Adolescent lounge: the sofa, two armchairs and the low table.
  const lounge: Pair = [into(6.2), zc - 2.4];
  // D. The psychologist's own desk, under the window light.
  const desk: Pair = [into(6.5), zc + 2.1];

  const veneer = veneerWall();
  const stone = marbleSurface();

  return (
    <group>
      <Floor frame={frame} material={oakWood()} tile={2.4} />

      {/* Layered walls: warm plaster, oak panelling, one walnut slat face. */}
      <OuterFlanks frame={frame} material={plasterSurface('#e0d6c2')} reveal={frame.light} />
      <Partition frame={frame} material={plasterSurface('#d3c9b5')} reveal={frame.light} />
      <Partition frame={frame} material={plasterSurface('#ded4c0')} near />
      <SlatWall frame={frame} at={[into(2.1), zc - 4.12]} facing={0} width={2.4} height={2.7} color="#c9a86a" />
      <WallPanels frame={frame} at={[into(6.4), zc - 4.1]} facing={0} width={3.0} height={2.5} y={1.45} />
      <WallGlow frame={frame} at={[into(1.5), zc - 4.14]} facing={0} width={2.0} y={2.2} />

      {/* A timber ceiling over the play half, plaster with a light slot over the
          desk half: two ceiling treatments, one room. */}
      <TimberCeiling frame={frame} />
      <Ceiling frame={frame} color="#eee6d6" y={3.34} slot={{ x: desk[0], z: desk[1], width: 0.16, depth: 3.2 }} />
      <Downlights frame={frame} y={3.3} strength={0.28} xs={[2.4, 4.6, 6.9]} zs={[-2.6, 0.4, 2.8]} spread={1.2} />

      {/* The child's own gallery: three drawings on the near partition. */}
      {[-0.9, 0, 0.9].map((offset, index) => (
        <Artwork
          key={`gallery-${index}`}
          at={[into(4.9) + offset, zc + 4.08]}
          facing={Math.PI}
          size={[0.62, 0.46]}
          accent={['#e8b4c8', '#a9c3d8', '#c9d39a'][index]}
          y={1.72}
        />
      ))}
      <Artwork at={[into(4.0), zc + 4.08]} facing={Math.PI} size={[1.3, 0.86]} accent={frame.accent} y={2.24} />

      {/* ---- A. Play therapy ---------------------------------------------- */}
      <PlayRug at={play} size={[3.1, 2.9]} />
      <Dollhouse at={[into(2.4), zc + 2.7]} facing={facingOuter} />
      <BlockStack at={[play[0] + 0.55, play[1] - 0.5]} />
      <ToyShelf at={[into(1.9), zc + 0.5]} facing={facingCorridor} width={1.5} detail={detail} />
      <Cushion at={[play[0] - 0.75, play[1] + 0.55]} facing={0.5} color="#8fa4a0" />
      <Cushion at={[play[0] + 0.1, play[1] + 0.9]} facing={-0.3} color="#c2a468" />
      <RoundTable at={[play[0] - 0.1, play[1] - 0.85]} radius={0.42} height={0.4} />
      <PendantLamp at={[play[0], play[1] + 0.1]} y={2.55} radius={0.3} color={frame.light} />

      {/* ---- B. Child assessment ------------------------------------------ */}
      <Desk at={assess} facing={facingOuter} width={1.7} depth={0.72} height={0.58} top={stone} />
      <Chair at={[into(4.15), zc - 2.5]} facing={facingCorridor} fabric="#a9bfa4" scale={0.76} />
      <Chair at={[into(2.05), zc - 2.5]} facing={facingOuter} fabric="#c9a3a0" scale={0.76} />
      <Easel at={[into(2.0), zc - 3.7]} facing={facingOuter} />
      {/* Drawing paper, a pencil pot and a cognitive puzzle left on the desk. */}
      <Sheet width={0.42} height={0.32} material={PAPER} position={[assess[0] - 0.35, 0.585, assess[1] + 0.04]} rotation={[-Math.PI / 2, 0, 0.12]} />
      <Sheet width={0.34} height={0.28} material={PAPER} position={[assess[0] + 0.1, 0.585, assess[1] - 0.06]} rotation={[-Math.PI / 2, 0, -0.2]} />
      {['#c98a9a', '#7f9ab8', '#c9b96a'].map((colour, index) => (
        <mesh
          key={`pot-pencil-${index}`}
          material={ceramicFor(colour)}
          position={[assess[0] + 0.55 + index * 0.02, 0.66, assess[1] + 0.12]}
          rotation={[0.1, 0, 0.16 - index * 0.1]}
          castShadow
        >
          <cylinderGeometry args={[0.007, 0.007, 0.15, 8]} />
        </mesh>
      ))}
      <mesh material={ceramicFor('#e6dcc6')} position={[assess[0] + 0.55, 0.61, assess[1] + 0.12]} castShadow>
        <cylinderGeometry args={[0.05, 0.045, 0.09, 16]} />
      </mesh>
      <ShelfUnit at={[into(1.6), zc - 4.06]} facing={Math.PI} width={1.7} height={1.9} detail={detail} />

      {/* ---- C. Adolescent lounge ----------------------------------------- */}
      <FloorRug at={lounge} size={[3.6, 3.2]} color="#4b4f48" />
      <Sofa at={[lounge[0], zc - 3.8]} facing={0} fabric="#5f6b62" seats={3} />
      <CoffeeTable at={[lounge[0], zc - 2.35]} width={1.3} depth={0.78} />
      <Armchair at={[into(5.0), zc - 2.4]} facing={facingOuter} fabric="#6d7a6e" />
      <Armchair at={[into(7.4), zc - 2.4]} facing={facingCorridor} fabric="#6d7a6e" />
      <ObjectGroup at={[lounge[0], zc - 2.35]} y={0.46} accent="#c2b39a" />
      <Bowl at={[lounge[0] - 0.2, zc - 2.35]} y={0.48} color="#e6dcc6" />
      <TableLamp at={[into(7.4), zc - 3.5]} y={0.5} color={frame.light} />
      <SideTable at={[into(7.4), zc - 3.5]} />
      <Plant at={[into(4.7), zc - 3.7]} scale={1.0} leaf="#7f9782" detail={detail} />
      <Planter at={[into(4.7), zc - 0.6]} scale={0.9} leaf="#88a07f" />

      {/* ---- D. Psychologist's workspace ---------------------------------- */}
      <Desk at={desk} facing={Math.PI} width={1.9} depth={0.82} height={0.75} top={veneer} />
      <TaskChair at={[into(7.3), zc + 2.1]} facing={Math.PI} fabric="#3f4a44" />
      <Workstation at={desk} facing={Math.PI} />
      <TableLamp at={[desk[0] + 0.72, zc + 2.6]} y={0.78} color={frame.light} />
      <ShelfUnit at={[into(4.6), zc + 4.06]} facing={Math.PI} width={2.2} height={2.2} detail={detail} />
      <Stool at={[into(5.3), zc + 2.9]} fabric="#9a8a6c" height={0.44} />
      <Plant at={[into(7.5), zc + 3.6]} scale={1.05} leaf="#7f9782" detail={detail} />

      {/*
        Three different people, not one figure three times: the psychologist at
        the desk with her back to the window, a child on the play rug and an
        adolescent on the lounge sofa, each seated at that furniture's own height.
      */}
      {frame.occupied && (
        <>
          <Avatar
            at={[into(7.25), zc + 2.1]}
            facing={Math.PI}
            height={1.68}
            seat={0.46}
            animate={frame.active}
            variant={{ outfit: '#e8e2d6', skin: '#e2c0a4', hair: '#3a2a1e' }}
          />
          <Avatar
            at={[play[0] - 0.75, play[1] + 0.55]}
            facing={facingCorridor}
            height={1.16}
            seat={0.26}
            variant={{ outfit: '#d9b96a', skin: '#f0d2b4', hair: '#5d4028' }}
          />
          <Avatar
            at={[lounge[0] - 0.6, zc - 3.8]}
            facing={0}
            height={1.7}
            seat={0.46}
            turnTowards={0.25}
            variant={{ outfit: '#8e9aa8', skin: '#c99a76', hair: '#221812' }}
          />
        </>
      )}

      {/* The room's own light, strongest where someone is working. */}
      {frame.active && (
        <>
          <spotLight position={[desk[0], 2.95, desk[1]]} angle={0.66} penumbra={0.9} intensity={10} distance={9} color="#fff0d8" castShadow={false} />
          <spotLight position={[play[0], 2.8, play[1]]} angle={0.8} penumbra={0.92} intensity={8} distance={8} color={frame.light} castShadow={false} />
          <spotLight position={[lounge[0], 2.9, lounge[1]]} angle={0.8} penumbra={0.92} intensity={7} distance={9} color={frame.light} castShadow={false} />
        </>
      )}
      <mesh material={wallWash(frame.light, 0.16)} position={[into(7.86), 1.9, zc]} rotation={[0, facingCorridor, 0]}>
        <planeGeometry args={[3.6, 2.6]} />
      </mesh>
    </group>
  );
}
