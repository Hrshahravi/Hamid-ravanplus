import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cushionSlab, curtainGeometry, legGeometry, leafGeometry, roundedDisc, roundedSlab, shadeGeometry } from './geometry';
import {
  artFor,
  bronzeSurface,
  ceramicFor,
  darkBronze,
  darkWood,
  fabricFor,
  feltPanel,
  floorGlow,
  glassSurface,
  leatherFor,
  litSurface,
  marbleSurface,
  metricPlane,
  oakWood,
  rugFor,
  sheerCurtain,
  softShadow,
  tiledPlane,
  veneerWall,
  wallWash,
} from './finishes';

/*
 * The furniture of the clinic. Every piece is built from real geometry — a slab
 * with a rounded edge and a bevel, a turned leg, a chamfered top, a rolled arm —
 * and from the shared premium finishes, so a chair looks like a chair and not
 * like four coloured boxes. Nothing here creates a material per render: the
 * finishes module caches them, and the geometry comes from the shared cache.
 */

export type Pair = [number, number];
export type Vec3 = [number, number, number];

/* ------------------------------------------------------------------- pieces */

export function Solid({
  width,
  height,
  depth,
  radius = 0.04,
  bevel = 0.012,
  material,
  position = [0, 0, 0],
  rotation,
}: {
  width: number;
  height: number;
  depth: number;
  radius?: number;
  bevel?: number;
  material: THREE.Material;
  position?: Vec3;
  rotation?: Vec3;
}) {
  const geometry = useMemo(
    () => roundedSlab(width, height, depth, radius, bevel),
    [width, height, depth, radius, bevel],
  );
  return (
    <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />
  );
}

export function CushionPiece({
  width,
  height,
  depth,
  material,
  position = [0, 0, 0],
  rotation,
}: {
  width: number;
  height: number;
  depth: number;
  material: THREE.Material;
  position?: Vec3;
  rotation?: Vec3;
}) {
  const geometry = useMemo(() => cushionSlab(width, height, depth), [width, height, depth]);
  return (
    <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />
  );
}

/** A drum shade: thin, slightly flared and open at the bottom, as shades are. */
function Shade({
  radius,
  height,
  material,
  position,
}: {
  radius: number;
  height: number;
  material: THREE.Material;
  position?: Vec3;
}) {
  const geometry = useMemo(() => shadeGeometry(radius, height), [radius, height]);
  return <mesh geometry={geometry} material={material} position={position} castShadow />;
}

export function Turned({
  radius,
  height,
  material,
  position = [0, 0, 0],
  rotation,
}: {
  radius: number;
  height: number;
  material: THREE.Material;
  position?: Vec3;
  rotation?: Vec3;
}) {
  const geometry = useMemo(() => legGeometry(radius, height), [radius, height]);
  return (
    <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />
  );
}

export function Disc({
  radius,
  height,
  material,
  position = [0, 0, 0],
  rotation,
}: {
  radius: number;
  height: number;
  material: THREE.Material;
  position?: Vec3;
  rotation?: Vec3;
}) {
  const geometry = useMemo(() => roundedDisc(radius, height), [radius, height]);
  return (
    <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />
  );
}

/** A soft pool of contact shadow, so nothing floats above the floor. */
export function Contact({ at, size, strength = 1 }: { at: Pair; size: Pair; strength?: number }) {
  const material = softShadow();
  if (!material) return null;
  return (
    <mesh
      position={[at[0], 0.032, at[1]]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[size[0] / 2, size[1] / 2, 1]}
      material={material}
      visible={strength > 0}
    />
  );
}

/** Paint on a wall: a flat plane standing square to the wall it belongs to. */
export function Sheet({
  width,
  height,
  material,
  position,
  rotation,
}: {
  width: number;
  height: number;
  material: THREE.Material;
  position: Vec3;
  rotation: Vec3;
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} position={position} rotation={rotation} />;
}

/* ------------------------------------------------------------------ seating */

export function Armchair({
  at,
  facing = 0,
  fabric = '#61705f',
  frame,
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
  frame?: THREE.Material;
}) {
  const upholstery = fabricFor(fabric);
  const timber = frame ?? darkWood();
  const brass = darkBronze();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.7, 1.7]} />
      {/* A slim oak rail on four turned legs, under a deep upholstered body. */}
      <Solid width={0.92} height={0.07} depth={0.9} material={timber} position={[0, 0.3, 0]} />
      {[[-0.37, -0.36], [0.37, -0.36], [-0.37, 0.36], [0.37, 0.36]].map(([x, z]) => (
        <group key={`armchair-leg-${x}-${z}`}>
          <Turned radius={0.023} height={0.28} material={timber} position={[x, 0.14, z]} />
          <Disc radius={0.026} height={0.012} material={brass} position={[x, 0.008, z]} />
        </group>
      ))}
      <CushionPiece width={0.82} height={0.15} depth={0.82} material={upholstery} position={[0, 0.43, 0.02]} />
      <CushionPiece width={0.8} height={0.52} depth={0.19} material={upholstery} position={[0, 0.7, -0.33]} rotation={[-0.16, 0, 0]} />
      {/* The rolled arms, with the seam of a real upholstered armchair. */}
      {[-0.44, 0.44].map((x) => (
        <group key={`armchair-arm-${x}`}>
          <Solid width={0.13} height={0.22} depth={0.86} material={upholstery} position={[x, 0.56, 0]} />
          <mesh
            material={upholstery}
            position={[x, 0.7, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          >
            <capsuleGeometry args={[0.065, 0.72, 4, 12]} />
          </mesh>
        </group>
      ))}
      <CushionPiece width={0.42} height={0.32} depth={0.14} material={fabricFor('#8d8b7f')} position={[0, 0.66, -0.22]} rotation={[-0.3, 0, 0.12]} />
    </group>
  );
}

/**
 * The visitor's consultation chair: a deep, comfortable armchair with a high
 * curved back, a lumbar cushion and rounded rolled arms, placed in every room
 * facing the psychologist. Its seat is at 0.46 m, the same seat height the
 * sitting camera pose is calibrated to.
 */
export function VisitorChair({
  at,
  facing = 0,
  fabric = '#61705f',
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
}) {
  const upholstery = fabricFor(fabric);
  const timber = darkWood();
  const brass = darkBronze();
  const pipe = fabricFor('#8d8b7f');
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.9, 1.9]} />
      {/* A dark walnut rail on four turned legs with brass ferrules. */}
      <Solid width={0.96} height={0.075} depth={0.94} material={timber} position={[0, 0.3, 0]} />
      {[
        [-0.38, -0.37],
        [0.38, -0.37],
        [-0.38, 0.37],
        [0.38, 0.37],
      ].map(([x, z]) => (
        <group key={`visitor-leg-${x}-${z}`}>
          <Turned radius={0.025} height={0.28} material={timber} position={[x, 0.14, z]} />
          <Disc radius={0.028} height={0.014} material={brass} position={[x, 0.008, z]} />
        </group>
      ))}
      {/* Deep seat cushion and the upholstered seat deck beneath it. */}
      <Solid width={0.88} height={0.1} depth={0.86} material={upholstery} position={[0, 0.34, 0.01]} />
      <CushionPiece width={0.84} height={0.16} depth={0.84} material={upholstery} position={[0, 0.4, 0.02]} />
      {/* A tall, gently reclined back and a soft lumbar cushion. */}
      <CushionPiece
        width={0.84}
        height={0.64}
        depth={0.2}
        material={upholstery}
        position={[0, 0.79, -0.34]}
        rotation={[-0.15, 0, 0]}
      />
      <CushionPiece
        width={0.56}
        height={0.3}
        depth={0.14}
        material={pipe}
        position={[0, 0.66, -0.21]}
        rotation={[-0.22, 0, 0.04]}
      />
      {/* Rolled arms with a sewn seam, slightly wider apart for comfort. */}
      {[-0.45, 0.45].map((x) => (
        <group key={`visitor-arm-${x}`}>
          <Solid width={0.14} height={0.25} depth={0.9} material={upholstery} position={[x, 0.56, 0]} />
          <mesh
            material={upholstery}
            position={[x, 0.71, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          >
            <capsuleGeometry args={[0.072, 0.74, 4, 12]} />
          </mesh>
          <Solid width={0.15} height={0.035} depth={0.92} material={timber} position={[x, 0.425, 0]} />
        </group>
      ))}
    </group>
  );
}

export function Sofa({
  at,
  facing = 0,
  fabric = '#5f6b5c',
  seats = 3,
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
  seats?: number;
}) {
  const upholstery = fabricFor(fabric);
  const timber = darkWood();
  const width = seats * 0.72 + 0.24;
  const seatX = Array.from({ length: seats }, (_, index) => (index - (seats - 1) / 2) * 0.72);
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 1.1, 2.1]} />
      <Solid width={width} height={0.13} depth={0.95} material={timber} position={[0, 0.26, 0]} />
      {[-width / 2 + 0.12, width / 2 - 0.12].map((x) => (
        <group key={`sofa-leg-${x}`}>
          {[-0.36, 0.36].map((z) => (
            <Turned key={`${x}-${z}`} radius={0.026} height={0.24} material={timber} position={[x, 0.12, z]} />
          ))}
        </group>
      ))}
      <Solid width={width - 0.02} height={0.16} depth={0.86} material={upholstery} position={[0, 0.38, 0.02]} />
      {seatX.map((x) => (
        <CushionPiece key={`sofa-seat-${x}`} width={0.69} height={0.16} depth={0.8} material={upholstery} position={[x, 0.46, 0.03]} />
      ))}
      {seatX.map((x) => (
        <CushionPiece
          key={`sofa-back-${x}`}
          width={0.69}
          height={0.46}
          depth={0.19}
          material={upholstery}
          position={[x, 0.72, -0.34]}
          rotation={[-0.14, 0, 0]}
        />
      ))}
      {[-width / 2 + 0.02, width / 2 - 0.02].map((x) => (
        <group key={`sofa-arm-${x}`}>
          <Solid width={0.18} height={0.3} depth={0.94} material={upholstery} position={[x, 0.52, 0]} />
          <mesh material={upholstery} position={[x, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.075, 0.82, 4, 12]} />
          </mesh>
        </group>
      ))}
      <CushionPiece width={0.44} height={0.34} depth={0.15} material={fabricFor('#a49a86')} position={[-width / 4, 0.7, -0.24]} rotation={[-0.28, 0, 0.14]} />
      <CushionPiece width={0.44} height={0.34} depth={0.15} material={fabricFor('#7d8b7a')} position={[width / 4, 0.7, -0.24]} rotation={[-0.28, 0, -0.12]} />
    </group>
  );
}

/** A consultation chair: an oak frame, a shaped back and four turned legs. */
export function Chair({
  at,
  facing = 0,
  fabric = '#54655a',
  scale = 1,
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
  scale?: number;
}) {
  const upholstery = fabricFor(fabric);
  const timber = oakWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]} scale={scale}>
      <Contact at={[0, 0]} size={[1.1, 1.1]} />
      <Solid width={0.48} height={0.06} depth={0.47} material={timber} position={[0, 0.43, 0]} />
      <CushionPiece width={0.45} height={0.06} depth={0.44} material={upholstery} position={[0, 0.48, 0]} />
      {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z]) => (
        <Turned key={`chair-leg-${x}-${z}`} radius={0.017} height={0.42} material={timber} position={[x, 0.21, z]} />
      ))}
      <CushionPiece width={0.45} height={0.5} depth={0.08} material={upholstery} position={[0, 0.73, -0.2]} rotation={[-0.1, 0, 0]} />
      {[-0.2, 0.2].map((x) => (
        <Solid key={`chair-post-${x}`} width={0.035} height={0.56} depth={0.05} material={timber} position={[x, 0.72, -0.225]} rotation={[-0.1, 0, 0]} radius={0.012} bevel={0.006} />
      ))}
    </group>
  );
}

export function Stool({
  at,
  facing = 0,
  fabric = '#9a8a6c',
  height = 0.44,
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
  height?: number;
}) {
  const upholstery = fabricFor(fabric);
  const timber = darkWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1, 1]} />
      <Disc radius={0.22} height={0.1} material={upholstery} position={[0, height - 0.05, 0]} />
      {[0, 1, 2, 3].map((index) => {
        const angle = (index / 4) * Math.PI * 2 + Math.PI / 4;
        return (
          <Turned
            key={`stool-leg-${index}`}
            radius={0.016}
            height={height - 0.08}
            material={timber}
            position={[Math.cos(angle) * 0.15, (height - 0.08) / 2, Math.sin(angle) * 0.15]}
          />
        );
      })}
    </group>
  );
}

/** The working lounge chair at a desk: five-star base, lumbar back, castors. */
export function TaskChair({
  at,
  facing = 0,
  fabric = '#3f4a44',
}: {
  at: Pair;
  facing?: number;
  fabric?: string;
}) {
  const upholstery = leatherFor(fabric);
  const metal = bronzeSurface();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[1.3, 1.3]} />
      {[0, 1, 2, 3, 4].map((index) => {
        const angle = (index / 5) * Math.PI * 2;
        return (
          <group key={`star-${index}`} rotation={[0, angle, 0]}>
            <Solid width={0.05} height={0.035} depth={0.3} material={metal} position={[0, 0.06, 0.15]} radius={0.02} bevel={0.008} />
            <mesh material={darkBronze()} position={[0, 0.018, 0.29]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.026, 0.026, 0.02, 12]} />
            </mesh>
          </group>
        );
      })}
      <mesh material={metal} position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.036, 0.5, 14]} />
      </mesh>
      <CushionPiece width={0.5} height={0.12} depth={0.48} material={upholstery} position={[0, 0.58, 0]} />
      <CushionPiece width={0.48} height={0.58} depth={0.12} material={upholstery} position={[0, 0.92, -0.22]} rotation={[0.12, 0, 0]} />
      {[-0.27, 0.27].map((x) => (
        <group key={`task-arm-${x}`}>
          <Solid width={0.07} height={0.04} depth={0.34} material={metal} position={[x, 0.72, 0]} radius={0.02} bevel={0.008} />
          <Solid width={0.04} height={0.14} depth={0.05} material={metal} position={[x, 0.64, 0.08]} radius={0.015} bevel={0.006} />
        </group>
      ))}
    </group>
  );
}

/* -------------------------------------------------------------------- tables */

export function RoundTable({
  at,
  radius = 0.58,
  height = 0.5,
  top,
}: {
  at: Pair;
  radius?: number;
  height?: number;
  top?: THREE.Material;
}) {
  const surface = top ?? oakWood();
  const metal = bronzeSurface();
  return (
    <group position={[at[0], 0, at[1]]}>
      <Contact at={[0, 0]} size={[radius * 3, radius * 3]} />
      <Disc radius={radius} height={0.06} material={surface} position={[0, height, 0]} />
      <Disc radius={radius - 0.05} height={0.02} material={darkWood()} position={[0, height + 0.035, 0]} />
      <Disc radius={0.12} height={0.03} material={metal} position={[0, height - 0.06, 0]} />
      <Turned radius={0.055} height={height - 0.08} material={metal} position={[0, (height - 0.08) / 2, 0]} />
      <Disc radius={radius * 0.62} height={0.03} material={metal} position={[0, 0.02, 0]} />
    </group>
  );
}

export function CoffeeTable({
  at,
  facing = 0,
  width = 1.6,
  depth = 0.9,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  depth?: number;
}) {
  const timber = darkWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.8, depth + 0.7]} />
      <Solid width={width} height={0.06} depth={depth} material={marbleSurface()} position={[0, 0.42, 0]} radius={0.05} bevel={0.014} />
      <Solid width={width - 0.2} height={0.05} depth={depth - 0.16} material={timber} position={[0, 0.36, 0]} radius={0.03} />
      <Solid width={width * 0.82} height={0.035} depth={depth * 0.7} material={timber} position={[0, 0.16, 0]} radius={0.02} />
      {[
        [-width / 2 + 0.08, -depth / 2 + 0.08],
        [width / 2 - 0.08, -depth / 2 + 0.08],
        [-width / 2 + 0.08, depth / 2 - 0.08],
        [width / 2 - 0.08, depth / 2 - 0.08],
      ].map(([x, z]) => (
        <Turned key={`coffee-leg-${x}-${z}`} radius={0.02} height={0.36} material={timber} position={[x, 0.18, z]} />
      ))}
    </group>
  );
}

export function SideTable({ at, height = 0.5 }: { at: Pair; height?: number }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Contact at={[0, 0]} size={[1.2, 1.2]} />
      <Disc radius={0.27} height={0.045} material={oakWood()} position={[0, height, 0]} />
      <Turned radius={0.04} height={height - 0.05} material={darkBronze()} position={[0, (height - 0.05) / 2, 0]} />
      <Disc radius={0.19} height={0.025} material={darkBronze()} position={[0, 0.018, 0]} />
    </group>
  );
}

export function Desk({
  at,
  facing = 0,
  width = 2.2,
  depth = 0.92,
  height = 0.75,
  top,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  depth?: number;
  height?: number;
  top?: THREE.Material;
}) {
  const surface = top ?? oakWood();
  const timber = darkWood();
  const brass = bronzeSurface();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.9, depth + 0.9]} />
      {/* The top, its shadow-gap reveal and the apron beneath it. */}
      <Solid width={width} height={0.055} depth={depth} material={surface} position={[0, height, 0]} radius={0.05} bevel={0.014} />
      <Solid width={width - 0.06} height={0.04} depth={depth - 0.06} material={timber} position={[0, height - 0.045, 0]} radius={0.03} />
      {/* Two side returns, with a brass reveal line at the front edge. */}
      {[-width / 2 + 0.035, width / 2 - 0.035].map((x) => (
        <Solid key={`desk-return-${x}`} width={0.07} height={height - 0.08} depth={depth - 0.04} material={timber} position={[x, (height - 0.08) / 2, 0]} radius={0.02} bevel={0.008} />
      ))}
      <Solid width={width - 0.12} height={0.03} depth={depth - 0.24} material={timber} position={[0, height - 0.11, 0.02]} radius={0.015} />
      <Solid width={width * 0.55} height={0.2} depth={0.04} material={timber} position={[0, height - 0.2, depth / 2 - 0.02]} radius={0.02} />
      {[-0.34, 0.34].map((x) => (
        <Solid key={`desk-drawer-${x}`} width={width * 0.28} height={0.16} depth={0.03} material={timber} position={[x * width * 0.5, height - 0.16, depth / 2 - 0.01]} radius={0.02} bevel={0.008} />
      ))}
      {[-0.6, -0.44].map((x) => (
        <Solid key={`desk-pull-${x}`} width={0.12} height={0.016} depth={0.022} material={brass} position={[x * width * 0.32, height - 0.16, depth / 2 + 0.01]} radius={0.007} bevel={0.004} />
      ))}
    </group>
  );
}

export function Console({
  at,
  facing = 0,
  width = 1.8,
  height = 0.78,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  height?: number;
}) {
  const timber = darkWood();
  const surface = marbleSurface();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.7, 1.2]} />
      <Solid width={width} height={0.05} depth={0.42} material={surface} position={[0, height, 0]} radius={0.04} bevel={0.012} />
      <Solid width={width - 0.06} height={height - 0.26} depth={0.36} material={timber} position={[0, (height - 0.26) / 2 + 0.2, 0]} radius={0.03} />
      <Solid width={width - 0.14} height={0.02} depth={0.3} material={timber} position={[0, 0.21, 0.03]} radius={0.01} />
      {[-width / 2 + 0.05, width / 2 - 0.05].map((x) => (
        <Turned key={`console-leg-${x}`} radius={0.02} height={0.2} material={darkBronze()} position={[x, 0.1, 0]} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ storage */

export function ShelfUnit({
  at,
  facing = 0,
  width = 2,
  height = 2.1,
  detail = 1,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  height?: number;
  detail?: number;
}) {
  const timber = darkWood();
  const surface = oakWood();
  const shelves = Math.max(3, Math.round(height / 0.46));
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.5, 1]} strength={0.8} />
      {/* Sides, a veneered back panel and the shelf boards with a real edge. */}
      {[-width / 2, width / 2].map((x) => (
        <Solid key={`shelf-side-${x}`} width={0.06} height={height} depth={0.38} material={timber} position={[x, height / 2, 0]} radius={0.02} bevel={0.008} />
      ))}
      <Sheet
        width={width - 0.1}
        height={height - 0.06}
        material={veneerWall()}
        position={[0, height / 2, -0.185]}
        rotation={[0, 0, 0]}
      />
      {Array.from({ length: shelves }, (_, index) => {
        const y = 0.12 + (index * (height - 0.2)) / shelves;
        return (
          <group key={`shelf-${index}`}>
            <Solid width={width - 0.12} height={0.045} depth={0.38} material={surface} position={[0, y, 0]} radius={0.02} bevel={0.008} />
            {detail > 0.4 && index % 2 === 0 && (
              <Books at={[-width / 2 + 0.2, 0.02]} y={y + 0.03} width={width * 0.5} count={Math.round(6 + detail * 6)} />
            )}
          </group>
        );
      })}
      {detail > 0.6 && (
        <group position={[width / 2 - 0.34, 1.28, 0]}>
          <mesh material={ceramicFor('#d8cbb4')} position={[0, 0.11, 0]} castShadow>
            <latheGeometry args={[[new THREE.Vector2(0, 0), new THREE.Vector2(0.09, 0.02), new THREE.Vector2(0.11, 0.12), new THREE.Vector2(0.07, 0.22), new THREE.Vector2(0.05, 0.23)], 24]} />
          </mesh>
          <mesh material={ceramicFor('#8f9b8b')} position={[-0.2, 0.06, 0]} castShadow>
            <sphereGeometry args={[0.07, 16, 12]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Books, instanced: one draw call for a whole shelf of them. */
export function Books({
  at,
  y,
  width,
  count,
}: {
  at: Pair;
  y: number;
  width: number;
  count: number;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => roundedSlab(1, 1, 1, 0.06, 0.02), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.02 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const total = Math.max(1, Math.round(count));

  useLayoutEffect(() => {
    const instance = mesh.current;
    if (!instance) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const palette = ['#8c6f56', '#5f7466', '#7b6a56', '#4f5f6c', '#8a7c60', '#6c5a62', '#9a8b72'];
    for (let index = 0; index < total; index += 1) {
      const seed = (index * 37) % 101;
      const bookHeight = 0.17 + (seed % 7) * 0.014;
      const bookDepth = 0.15 + (seed % 5) * 0.012;
      const x = -width / 2 + 0.03 + index * (width / total);
      matrix.makeScale(0.026, bookHeight, bookDepth);
      matrix.setPosition(x, y + bookHeight / 2, 0.02);
      instance.setMatrixAt(index, matrix);
      color.set(palette[seed % palette.length]);
      instance.setColorAt(index, color);
    }
    instance.instanceMatrix.needsUpdate = true;
    if (instance.instanceColor) instance.instanceColor.needsUpdate = true;
  }, [total, width, y]);

  return (
    <group position={[at[0], 0, at[1]]}>
      <instancedMesh ref={mesh} args={[geometry, material, total]} castShadow receiveShadow />
    </group>
  );
}

/* -------------------------------------------------------------- soft goods */

export function Cushion({
  at,
  facing = 0,
  color = '#9a927f',
  scale = 1,
}: {
  at: Pair;
  facing?: number;
  color?: string;
  scale?: number;
}) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]} scale={scale}>
      <Contact at={[0, 0]} size={[1.1, 1.1]} strength={0.7} />
      <CushionPiece width={0.86} height={0.22} depth={0.86} material={fabricFor(color)} position={[0, 0.11, 0]} />
      <CushionPiece width={0.42} height={0.26} depth={0.12} material={fabricFor(color)} position={[0, 0.24, -0.24]} rotation={[-0.5, 0, 0]} />
    </group>
  );
}

export function FloorRug({
  at,
  size,
  color = '#4a4a42',
}: {
  at: Pair;
  size: Pair;
  color?: string;
}) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Solid width={size[0] + 0.05} height={0.014} depth={size[1] + 0.05} radius={0.05} bevel={0.005} material={fabricFor('#c9bda6')} position={[0, 0.018, 0]} />
      <Solid width={size[0]} height={0.022} depth={size[1]} radius={0.06} bevel={0.006} material={rugFor(color)} position={[0, 0.03, 0]} />
    </group>
  );
}

/** A sheer drape beside a window: folded, translucent and gathered at the heading. */
export function PleatedCurtain({
  at,
  facing = 0,
  width = 0.95,
  height = 2.45,
  y = 1.38,
  folds = 6,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  height?: number;
  y?: number;
  folds?: number;
}) {
  const geometry = useMemo(() => curtainGeometry(width, height, folds), [width, height, folds]);
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh geometry={geometry} material={sheerCurtain()} position={[0, y, 0]} receiveShadow />
    </group>
  );
}

/** A woven mat, at floor seating: for the calm and the group rooms. */
export function Mat({ at, facing = 0, color = '#6f7a5e', size = 1 }: { at: Pair; facing?: number; color?: string; size?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]} scale={size}>
      <Sheet width={0.86} height={2} material={rugFor(color)} position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------- plants */

export function Plant({
  at,
  scale = 1,
  leaf = '#6f8f6c',
  detail = 1,
  bare = false,
}: {
  at: Pair;
  scale?: number;
  leaf?: string;
  detail?: number;
  /** True when the plant is already standing in a planter of its own. */
  bare?: boolean;
}) {
  const leaves = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => leafGeometry(), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, metalness: 0 }), []);
  useEffect(() => () => material.dispose(), [material]);
  const count = detail > 0.6 ? 64 : 30;

  useLayoutEffect(() => {
    const instance = leaves.current;
    if (!instance) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const size = new THREE.Vector3();
    const color = new THREE.Color();
    const base = new THREE.Color(leaf);
    for (let index = 0; index < count; index += 1) {
      const seed = (index * 53) % 97;
      const angle = (seed / 97) * Math.PI * 3.4;
      const radius = 0.12 + (seed % 11) * 0.026;
      const height = 0.62 + ((seed * 7) % 29) * 0.021;
      position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      quaternion.setFromEuler(new THREE.Euler(seed * 0.7, angle * 1.6, seed * 0.4));
      size.set(0.055 + (seed % 5) * 0.008, 0.012, 0.13 + (seed % 4) * 0.024);
      matrix.compose(position, quaternion, size);
      instance.setMatrixAt(index, matrix);
      color.copy(base).offsetHSL((seed % 13) * 0.004, (seed % 7) * 0.01, (seed % 9) * 0.01);
      instance.setColorAt(index, color);
    }
    instance.instanceMatrix.needsUpdate = true;
    if (instance.instanceColor) instance.instanceColor.needsUpdate = true;
  }, [count, leaf]);

  return (
    <group position={[at[0], 0, at[1]]} scale={scale}>
      <Contact at={[0, 0]} size={[1.5, 1.5]} strength={0.8} />
      <mesh material={ceramicFor('#b8ad96')} position={[0, 0.26, 0]} castShadow receiveShadow visible={!bare}>
        <cylinderGeometry args={[0.25, 0.19, 0.52, 28, 1, true]} />
      </mesh>
      <mesh material={ceramicFor('#b8ad96')} position={[0, 0.01, 0]} receiveShadow visible={!bare}>
        <cylinderGeometry args={[0.19, 0.17, 0.04, 28]} />
      </mesh>
      <mesh material={ceramicFor('#3a3730')} position={[0, 0.5, 0]} visible={!bare}>
        <cylinderGeometry args={[0.235, 0.235, 0.02, 28]} />
      </mesh>
      {[0, 1, 2].map((index) => {
        const angle = index * 2.1;
        return (
          <mesh
            key={`stem-${index}`}
            material={darkWood()}
            position={[Math.cos(angle) * 0.05, 0.78 + index * 0.06, Math.sin(angle) * 0.05]}
            rotation={[Math.cos(angle) * 0.22, 0, Math.sin(angle) * 0.22]}
            castShadow
          >
            <cylinderGeometry args={[0.012, 0.018, 0.62, 8]} />
          </mesh>
        );
      })}
      <instancedMesh ref={leaves} args={[geometry, material, count]} castShadow receiveShadow />
    </group>
  );
}

/** A tall planter: the biophilic rhythm of the corridor and the lobby. */
export function Planter({ at, scale = 1, leaf = '#7f9782' }: { at: Pair; scale?: number; leaf?: string }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={scale}>
      <Contact at={[0, 0]} size={[1.9, 1.9]} />
      <mesh material={ceramicFor('#b7aa92')} position={[0, 0.28, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.36, 0.3, 0.56, 30, 1, true]} />
      </mesh>
      <mesh material={bronzeSurface()} position={[0, 0.565, 0]} castShadow>
        <torusGeometry args={[0.355, 0.014, 8, 30]} />
      </mesh>
      <Plant at={[0, 0]} scale={0.86} leaf={leaf} bare />
    </group>
  );
}

/* -------------------------------------------------------------------- light */

export function FloorLamp({ at, color = '#ffe3b6' }: { at: Pair; color?: string }) {
  const metal = darkBronze();
  return (
    <group position={[at[0], 0, at[1]]}>
      <Contact at={[0, 0]} size={[1.4, 1.4]} strength={0.7} />
      <Disc radius={0.19} height={0.04} material={metal} position={[0, 0.02, 0]} />
      <mesh material={metal} position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.016, 1.42, 10]} />
      </mesh>
      <Sheet
        width={1.9}
        height={1.9}
        material={floorGlow(color, 0.22)}
        position={[0, 0.034, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <Shade radius={0.22} height={0.3} material={shadeMaterial(color)} position={[0, 1.58, 0]} />
      <mesh material={litSurface(color, 1)} position={[0, 1.56, 0]} rotation={[Math.PI, 0, 0]}>
        <circleGeometry args={[0.21, 28]} />
      </mesh>
      <mesh material={litSurface(color, 1)} position={[0, 1.47, 0]}>
        <sphereGeometry args={[0.06, 12, 10]} />
      </mesh>
    </group>
  );
}

export function TableLamp({
  at,
  y = 0.78,
  color = '#ffe6c0',
}: {
  at: Pair;
  y?: number;
  color?: string;
}) {
  return (
    <group position={[at[0], y, at[1]]}>
      <Disc radius={0.1} height={0.02} material={darkBronze()} position={[0, 0.012, 0]} />
      <mesh material={darkBronze()} position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.014, 0.38, 10]} />
      </mesh>
      <Shade radius={0.15} height={0.2} material={shadeMaterial(color)} position={[0, 0.44, 0]} />
      <mesh material={litSurface(color, 1)} position={[0, 0.42, 0]} rotation={[Math.PI, 0, 0]}>
        <circleGeometry args={[0.14, 24]} />
      </mesh>
      <Sheet width={0.8} height={0.8} material={floorGlow(color, 0.16)} position={[0, -y + 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** A pendant: a fine cable, a drum shade and the light it throws beneath it. */
export function PendantLamp({
  at,
  y = 3.05,
  radius = 0.28,
  color = '#ffe4b8',
  glow = true,
}: {
  at: Pair;
  y?: number;
  radius?: number;
  color?: string;
  glow?: boolean;
}) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh material={darkBronze()} position={[0, y + 0.16, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.34, 6]} />
      </mesh>
      <Shade radius={radius} height={0.2} material={shadeMaterial(color)} position={[0, y - 0.005, 0]} />
      <mesh material={litSurface(color, 1)} position={[0, y - 0.09, 0]} rotation={[Math.PI, 0, 0]}>
        <circleGeometry args={[radius * 0.92, 30]} />
      </mesh>
      {glow && (
        <Sheet
          width={radius * 8}
          height={radius * 8}
          material={floorGlow(color, 0.3)}
          position={[0, 0.036, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      )}
    </group>
  );
}

/** A wall light above a picture, a niche or a stone face. */
export function WallSconce({
  at,
  facing = 0,
  y = 2.2,
  color = '#ffe6c0',
  length = 1.2,
}: {
  at: Pair;
  facing?: number;
  y?: number;
  color?: string;
  length?: number;
}) {
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <Solid width={length} height={0.05} depth={0.1} material={bronzeSurface()} position={[0, 0, 0.05]} radius={0.02} bevel={0.006} />
      <Solid width={length - 0.08} height={0.02} depth={0.02} material={litSurface(color, 1)} position={[0, -0.035, 0.1]} radius={0.008} bevel={0.003} />
      <Sheet width={length * 1.5} height={1.5} material={wallWash(color, 0.24)} position={[0, -0.82, 0.02]} rotation={[0, 0, 0]} />
    </group>
  );
}

const shadeMaterials = new Map<string, THREE.Material>();

function shadeMaterial(color: string): THREE.Material {
  const cached = shadeMaterials.get(color);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: '#efe6d4',
    roughness: 0.7,
    metalness: 0.05,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
  });
  shadeMaterials.set(color, material);
  return material;
}

/* ----------------------------------------------------------------- objects */

/** A large framed work on a wall, with its own picture light above it. */
export function Artwork({
  at,
  facing = 0,
  size,
  accent,
  y = 2,
}: {
  at: Pair;
  facing?: number;
  size: Pair;
  accent: string;
  y?: number;
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(size[0], size[1]), [size[0], size[1]]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <Solid width={size[0] + 0.1} height={size[1] + 0.1} depth={0.045} material={darkWood()} position={[0, 0, 0.03]} radius={0.02} bevel={0.008} />
      <mesh geometry={geometry} material={artFor(accent)} position={[0, 0, 0.058]} />
      <mesh geometry={geometry} material={glassSurface()} position={[0, 0, 0.062]} scale={0.999} />
      <Solid width={size[0] * 0.8} height={0.02} depth={0.06} material={litSurface('#ffe9c8', 1)} position={[0, size[1] / 2 + 0.12, 0.07]} radius={0.008} bevel={0.004} />
    </group>
  );
}

/** A display shelf with a lit reveal: for the assessment materials. */
export function DisplayShelf({
  at,
  facing = 0,
  width = 1.6,
  height = 1.9,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  height?: number;
}) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.4, 1]} strength={0.7} />
      <Sheet width={width} height={height} material={feltPanel('#2f3833')} position={[0, 1.28, -0.01]} rotation={[0, 0, 0]} />
      {[0.52, 1.06, 1.6].map((y) => (
        <group key={`display-shelf-${y}`}>
          <Solid width={width} height={0.04} depth={0.3} material={oakWood()} position={[0, y, 0.14]} radius={0.02} bevel={0.008} />
          <Solid width={width - 0.04} height={0.014} depth={0.02} material={litSurface('#ffe9c8', 1)} position={[0, y + 0.028, 0.3]} radius={0.006} bevel={0.003} />
        </group>
      ))}
    </group>
  );
}

/** A sculpture or an object on a surface, so a room is never sterile. */
export function ObjectGroup({ at, y = 0.8, accent = '#c9bda6' }: { at: Pair; y?: number; accent?: string }) {
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh material={ceramicFor(accent)} position={[-0.14, 0.13, 0]} castShadow>
        <latheGeometry args={[[new THREE.Vector2(0, 0), new THREE.Vector2(0.08, 0.02), new THREE.Vector2(0.1, 0.12), new THREE.Vector2(0.06, 0.26), new THREE.Vector2(0.04, 0.27)], 24]} />
      </mesh>
      <mesh material={ceramicFor('#8f9b8b')} position={[0.12, 0.06, 0.04]} castShadow>
        <sphereGeometry args={[0.065, 16, 12]} />
      </mesh>
      <Solid width={0.24} height={0.02} depth={0.17} material={darkWood()} position={[0.16, 0.015, 0.02]} radius={0.01} bevel={0.004} />
      <mesh material={oakWood()} position={[0.16, 0.035, 0.02]} rotation={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.04, 12]} />
      </mesh>
    </group>
  );
}

/** A shallow bowl on a table, with one stone in it. */
export function Bowl({ at, y = 0.82, color = '#e6dcc6' }: { at: Pair; y?: number; color?: string }) {
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh material={ceramicFor(color)} position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.09, 0.07, 24, 1, true]} />
      </mesh>
      <mesh material={ceramicFor(color)} position={[0, 0.002, 0]}>
        <cylinderGeometry args={[0.09, 0.08, 0.012, 24]} />
      </mesh>
      <mesh material={ceramicFor('#8b9285')} position={[0.02, 0.045, 0.01]} castShadow>
        <sphereGeometry args={[0.036, 12, 10]} />
      </mesh>
    </group>
  );
}

/** Papers, a notebook and a pen: the desk of someone who is working. */
export function DeskObjects({ at, y = 0.78, facing = 0 }: { at: Pair; y?: number; facing?: number }) {
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <Solid width={0.3} height={0.012} depth={0.22} material={fabricFor('#efe9dc')} position={[-0.28, 0.008, 0.04]} rotation={[0, 0.18, 0]} radius={0.008} bevel={0.003} />
      <Solid width={0.3} height={0.012} depth={0.22} material={fabricFor('#e6dfd0')} position={[-0.3, 0.019, 0.02]} rotation={[0, -0.12, 0]} radius={0.008} bevel={0.003} />
      <Solid width={0.16} height={0.03} depth={0.22} material={leatherFor('#4a3f36')} position={[0.06, 0.017, 0.02]} radius={0.012} bevel={0.005} />
      <mesh material={bronzeSurface()} position={[0.3, 0.012, 0.06]} rotation={[0, 0.3, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.006, 0.006, 0.16, 8]} />
      </mesh>
      <mesh material={ceramicFor('#cbbfa6')} position={[0.42, 0.055, -0.06]} castShadow>
        <cylinderGeometry args={[0.04, 0.036, 0.11, 18]} />
      </mesh>
    </group>
  );
}

/** A low stone basin or tray with water: for the calm room's centre. */
export function StoneTable({
  at,
  radius = 0.34,
  height = 0.3,
  color = '#cfc4ad',
}: {
  at: Pair;
  radius?: number;
  height?: number;
  color?: string;
}) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Contact at={[0, 0]} size={[radius * 3.4, radius * 3.4]} strength={0.8} />
      <mesh material={ceramicFor(color)} position={[0, height / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius * 0.86, height, 30]} />
      </mesh>
      <Disc radius={radius + 0.02} height={0.04} material={marbleSurface()} position={[0, height + 0.015, 0]} />
      <Bowl at={[0, 0]} y={height + 0.04} color="#e9dfc9" />
    </group>
  );
}

/** A shelf of toys and picture books, low enough for a child to reach. */
export function ToyShelf({
  at,
  facing = 0,
  width = 1.8,
  detail = 1,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  detail?: number;
}) {
  const timber = oakWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.4, 1]} strength={0.7} />
      {[-width / 2, width / 2].map((x) => (
        <Solid key={`toy-side-${x}`} width={0.05} height={0.82} depth={0.36} material={timber} position={[x, 0.41, 0]} radius={0.02} bevel={0.008} />
      ))}
      <Solid width={width} height={0.05} depth={0.36} material={timber} position={[0, 0.82, 0]} radius={0.02} bevel={0.008} />
      <Solid width={width - 0.08} height={0.04} depth={0.34} material={timber} position={[0, 0.36, 0]} radius={0.02} bevel={0.008} />
      <Solid width={width - 0.1} height={0.03} depth={0.34} material={timber} position={[0, 0.06, 0]} radius={0.02} bevel={0.008} />
      {detail > 0.5 &&
        [-width / 2 + 0.26, -width / 2 + 0.56, -width / 2 + 0.86].map((x, index) => (
          <mesh key={`bin-${index}`} material={fabricFor(['#d9c08a', '#a9bfa4', '#c2a9a0'][index])} position={[x, 0.24, 0.02]} castShadow>
            <cylinderGeometry args={[0.13, 0.11, 0.24, 16]} />
          </mesh>
        ))}
      {detail > 0.5 && (
        <group position={[width / 2 - 0.3, 0.62, 0]}>
          {[0, 1, 2].map((index) => (
            <mesh key={`toy-${index}`} material={ceramicFor(['#c9a86a', '#8fa4a0', '#b08a7a'][index])} position={[index * 0.02 - 0.06, index * 0.06, 0]} castShadow>
              <sphereGeometry args={[0.055 - index * 0.008, 14, 10]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** A low bench, cantilevered from the wall: for a corridor or a reading nook. */
export function Bench({ at, facing = 0, width = 1.8 }: { at: Pair; facing?: number; width?: number }) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.5, 1]} strength={0.7} />
      <Solid width={width} height={0.08} depth={0.42} material={oakWood()} position={[0, 0.42, 0]} radius={0.03} bevel={0.01} />
      <CushionPiece width={width - 0.12} height={0.07} depth={0.36} material={fabricFor('#7e8471')} position={[0, 0.49, 0]} />
      <Solid width={width - 0.3} height={0.04} depth={0.3} material={darkWood()} position={[0, 0.24, 0]} radius={0.02} />
    </group>
  );
}

/** Glassware on a table: a carafe and two tumblers, for a lived-in room. */
export function Glassware({ at, y = 0.45 }: { at: Pair; y?: number }) {
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh material={glassSurface()} position={[0, 0.11, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.05, 0.22, 18, 1, true]} />
      </mesh>
      {[-0.12, 0.12].map((x) => (
        <mesh key={`tumbler-${x}`} material={glassSurface()} position={[x, 0.05, 0.08]} castShadow>
          <cylinderGeometry args={[0.032, 0.028, 0.1, 16, 1, true]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A quiet floor finish: a real surface, tiled to scale, that a room stands on.
 * Given `origin`, the tile is measured in metres from the building's own axes,
 * so a room's floor still lines up with the boards in the corridor outside it.
 */
export function FloorSurface({
  size,
  position,
  rotation = [-Math.PI / 2, 0, 0],
  tile = 2.4,
  material,
  origin,
  alongZ = false,
}: {
  size: Pair;
  position: Vec3;
  rotation?: Vec3;
  tile?: number;
  material: THREE.Material;
  origin?: Pair;
  alongZ?: boolean;
}) {
  const geometry = useMemo(
    () =>
      origin
        ? metricPlane(size[0], size[1], tile, origin[0], origin[1], alongZ)
        : tiledPlane(size[0], size[1], tile),
    // Primitive deps only: the arrays are re-made every render by the caller.
    [size[0], size[1], tile, origin?.[0], origin?.[1], alongZ],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} position={position} rotation={rotation} receiveShadow />;
}

/* ------------------------------------------------------------ rich room pieces */

/** A quiet bronze wall clock, stopped at ten past ten, for rooms that measure time. */
export function WallClock({ at, y = 2.3, facing = 0 }: { at: Pair; y?: number; facing?: number }) {
  const rim = darkBronze();
  const face = ceramicFor('#f4efe2');
  const hand = darkWood();
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <Disc radius={0.26} height={0.05} material={rim} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.02]} />
      <Disc radius={0.225} height={0.03} material={face} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.048]} />
      {[0, 1, 2, 3].map((index) => {
        const angle = (index / 4) * Math.PI * 2;
        return (
          <Solid
            key={`tick-${index}`}
            width={0.014}
            height={0.04}
            depth={0.012}
            material={rim}
            position={[Math.sin(angle) * 0.18, Math.cos(angle) * 0.18, 0.068]}
            rotation={[0, 0, -angle]}
            radius={0.004}
            bevel={0.002}
          />
        );
      })}
      <Solid width={0.022} height={0.13} depth={0.012} material={hand} position={[-0.045, 0.045, 0.072]} rotation={[0, 0, 0.68]} radius={0.006} bevel={0.002} />
      <Solid width={0.016} height={0.18} depth={0.012} material={hand} position={[0.055, 0.055, 0.076]} rotation={[0, 0, -0.55]} radius={0.005} bevel={0.002} />
      <mesh material={bronzeSurface()} position={[0, 0, 0.084]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.02, 16]} />
      </mesh>
    </group>
  );
}

/** A tall leaning floor mirror in a walnut frame: opens a room and catches daylight. */
export function FloorMirror({
  at,
  facing = 0,
  width = 0.9,
  height = 2.0,
}: {
  at: Pair;
  facing?: number;
  width?: number;
  height?: number;
}) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <Contact at={[0, 0]} size={[width + 0.5, 0.9]} strength={0.65} />
      <group rotation={[-0.045, 0, 0]}>
        <Solid width={width + 0.14} height={height + 0.14} depth={0.07} material={darkWood()} position={[0, height / 2 + 0.05, 0.02]} radius={0.04} bevel={0.012} />
        <Solid width={width + 0.03} height={height + 0.03} depth={0.03} material={bronzeSurface()} position={[0, height / 2 + 0.05, 0.062]} radius={0.015} bevel={0.004} />
        <mesh material={glassSurface()} position={[0, height / 2 + 0.05, 0.08]}>
          <planeGeometry args={[width, height]} />
        </mesh>
        <mesh material={litSurface('#fff6e4', 0.18)} position={[width * 0.3, height * 0.68, 0.084]}>
          <planeGeometry args={[width * 0.28, height * 0.5]} />
        </mesh>
      </group>
    </group>
  );
}

/** A short row of books and journals, as real shelves and consoles always have. */
export function BookRow({
  at,
  y = 0.8,
  facing = 0,
  count = 5,
  width = 0.52,
}: {
  at: Pair;
  y?: number;
  facing?: number;
  count?: number;
  width?: number;
}) {
  const palette = ['#6f5c4a', '#3d5661', '#7c6b53', '#4f6156', '#6a5364', '#8a7656', '#47525a'];
  const books = Array.from({ length: count }, (_, index) => {
    const step = width / Math.max(1, count);
    const thickness = Math.min(0.062, step * 0.72);
    const tall = 0.19 + ((index * 37) % 9) * 0.012;
    return {
      x: -width / 2 + step * (index + 0.5),
      thickness,
      tall,
      lean: ((index * 17) % 5) * 0.018 - 0.036,
      color: palette[(index * 3) % palette.length],
    };
  });
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      {books.map((book, index) => (
        <Solid
          key={`book-${index}`}
          width={book.thickness}
          height={book.tall}
          depth={0.15 + (index % 3) * 0.012}
          material={fabricFor(book.color)}
          position={[book.x, book.tall / 2, 0]}
          rotation={[0, 0, book.lean]}
          radius={0.008}
          bevel={0.004}
        />
      ))}
    </group>
  );
}

/** An abstract bronze sculpture on a stone plinth: a focal point for quiet rooms. */
export function Sculpture({
  at,
  y = 0.8,
  tone = 'bronze',
  scale = 1,
}: {
  at: Pair;
  y?: number;
  tone?: 'bronze' | 'ceramic' | 'dark';
  scale?: number;
}) {
  const material =
    tone === 'bronze'
      ? bronzeSurface()
      : tone === 'dark'
        ? darkBronze()
        : ceramicFor('#cfc3ab');
  return (
    <group position={[at[0], y, at[1]]} scale={scale}>
      <Disc radius={0.09} height={0.035} material={marbleSurface()} position={[0, 0.018, 0]} />
      <mesh material={material} position={[0, 0.18, 0]} rotation={[0.45, 0.3, 0.55]} castShadow>
        <torusGeometry args={[0.105, 0.025, 14, 36]} />
      </mesh>
      <mesh material={material} position={[0.035, 0.25, 0.02]} rotation={[1.1, 0.7, 0.2]} castShadow>
        <torusGeometry args={[0.07, 0.018, 12, 32]} />
      </mesh>
      <mesh material={material} position={[0, 0.37, 0]} castShadow>
        <sphereGeometry args={[0.036, 16, 12]} />
      </mesh>
    </group>
  );
}

/** A tabletop zen garden: raked pale sand, three stones and a small wooden rake. */
export function SandGarden({
  at,
  y = 0,
  radius = 0.5,
}: {
  at: Pair;
  y?: number;
  radius?: number;
}) {
  return (
    <group position={[at[0], y, at[1]]}>
      <Contact at={[0, 0]} size={[radius * 3, radius * 3]} strength={0.75} />
      <Disc radius={radius} height={0.09} material={darkWood()} position={[0, 0.045, 0]} />
      <Disc radius={radius - 0.045} height={0.03} material={marbleSurface()} position={[0, 0.1, 0]} />
      <Disc radius={radius - 0.085} height={0.012} material={ceramicFor('#e7d8b9')} position={[0, 0.118, 0]} />
      {[-0.26, -0.15, -0.04, 0.07, 0.18].map((offset, index) => (
        <Solid
          key={`rake-${index}`}
          width={radius * 1.45}
          height={0.01}
          depth={0.014}
          material={ceramicFor('#d4c3a2')}
          position={[0, 0.126, offset]}
          rotation={[0, 0.22 + index * 0.08, 0]}
          radius={0.005}
          bevel={0.002}
        />
      ))}
      {[
        [-0.15, 0.14, 0.08],
        [0.16, -0.08, 0.06],
        [0.02, 0.22, 0.045],
      ].map(([x, z, r], index) => (
        <mesh key={`stone-${index}`} material={ceramicFor(index === 1 ? '#6f746e' : '#8b8a82')} position={[x, 0.155 + r * 0.4, z]} rotation={[0.3, index, 0.2]} castShadow>
          <sphereGeometry args={[r, 14, 10]} />
        </mesh>
      ))}
      <Solid width={0.22} height={0.014} depth={0.03} material={oakWood()} position={[0.2, 0.19, 0.2]} rotation={[0, -0.5, 0]} radius={0.006} bevel={0.002} />
      <Turned radius={0.009} height={0.24} material={oakWood()} position={[0.29, 0.21, 0.26]} rotation={[1.2, 0, 0.5]} />
    </group>
  );
}

/** A cluster of warm paper lanterns at different heights for the calm room. */
export function LanternCluster({
  at,
  y = 2.95,
  color = '#f6e7c8',
}: {
  at: Pair;
  y?: number;
  color?: string;
}) {
  const lanterns = [
    { dx: -0.3, dz: 0.14, drop: 0.72, r: 0.17 },
    { dx: 0.02, dz: -0.16, drop: 1.05, r: 0.2 },
    { dx: 0.31, dz: 0.1, drop: 0.6, r: 0.14 },
  ];
  return (
    <group position={[at[0], y, at[1]]}>
      {lanterns.map((lantern, index) => (
        <group key={`lantern-${index}`} position={[lantern.dx, 0, lantern.dz]}>
          <mesh material={darkBronze()} position={[0, -lantern.drop / 2, 0]}>
            <cylinderGeometry args={[0.006, 0.006, lantern.drop, 8]} />
          </mesh>
          <mesh material={litSurface(color, 0.78)} position={[0, -lantern.drop, 0]} scale={[1, 0.86, 1]} castShadow>
            <sphereGeometry args={[lantern.r, 20, 16]} />
          </mesh>
          <Disc radius={lantern.r * 0.34} height={0.025} material={darkBronze()} position={[0, -lantern.drop + lantern.r * 0.82, 0]} />
          <Disc radius={lantern.r * 0.34} height={0.02} material={darkBronze()} position={[0, -lantern.drop - lantern.r * 0.82, 0]} />
        </group>
      ))}
    </group>
  );
}

/** A soft hanging cloud mobile above the child room's play rug. */
export function CloudMobile({ at, y = 3.02 }: { at: Pair; y?: number }) {
  const clouds = [
    { dx: -0.55, dz: 0.1, drop: 0.58, scale: 1 },
    { dx: 0.1, dz: -0.24, drop: 0.84, scale: 1.25 },
    { dx: 0.62, dz: 0.18, drop: 0.48, scale: 0.85 },
  ];
  const paper = fabricFor('#f4efe3');
  return (
    <group position={[at[0], y, at[1]]}>
      {clouds.map((cloud, index) => (
        <group key={`cloud-${index}`} position={[cloud.dx, 0, cloud.dz]} scale={cloud.scale}>
          <mesh material={darkBronze()} position={[0, -cloud.drop / 2, 0]}>
            <cylinderGeometry args={[0.004, 0.004, cloud.drop, 6]} />
          </mesh>
          <group position={[0, -cloud.drop, 0]}>
            {[
              [-0.12, 0, 0, 0.13],
              [0.02, 0.03, 0, 0.16],
              [0.15, 0, 0.01, 0.11],
              [-0.03, -0.03, 0.05, 0.1],
              [0.08, -0.02, -0.05, 0.1],
            ].map(([x, cy, z, r], puff) => (
              <mesh key={`puff-${puff}`} material={paper} position={[x, cy, z]} castShadow>
                <sphereGeometry args={[r, 16, 12]} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}

/** A ceramic vase with a small arrangement of branches and leaves. */
export function BotanicalVase({
  at,
  y = 0.82,
  tone = '#d8ccb6',
  accent = '#c9a98a',
  scale = 1,
}: {
  at: Pair;
  y?: number;
  tone?: string;
  accent?: string;
  scale?: number;
}) {
  const stems = [
    { turnX: 0.16, turnZ: 0.2, height: 0.42, leafY: 0.34, leafX: 0.07 },
    { turnX: -0.2, turnZ: -0.12, height: 0.36, leafY: 0.3, leafX: -0.08 },
    { turnX: 0.1, turnZ: -0.24, height: 0.32, leafY: 0.26, leafX: -0.07 },
  ];
  return (
    <group position={[at[0], y, at[1]]} scale={scale}>
      <mesh material={ceramicFor(tone)} position={[0, 0.11, 0]} castShadow>
        <latheGeometry
          args={[
            [
              new THREE.Vector2(0, 0),
              new THREE.Vector2(0.09, 0.005),
              new THREE.Vector2(0.115, 0.09),
              new THREE.Vector2(0.07, 0.2),
              new THREE.Vector2(0.05, 0.24),
              new THREE.Vector2(0.042, 0.25),
            ],
            24,
          ]}
        />
      </mesh>
      {stems.map((stem, index) => (
        <group key={`stem-${index}`} position={[0, 0.22, 0]} rotation={[stem.turnX, index * 0.7, stem.turnZ]}>
          <mesh material={darkWood()} position={[0, stem.height / 2, 0]} castShadow>
            <cylinderGeometry args={[0.004, 0.006, stem.height, 6]} />
          </mesh>
          <mesh material={ceramicFor(index === 0 ? accent : '#8fa98c')} position={[stem.leafX, stem.leafY, 0.015]} castShadow>
            <sphereGeometry args={[0.036, 10, 8]} />
          </mesh>
          <mesh material={ceramicFor(index === 1 ? accent : '#7f9782')} position={[-stem.leafX * 0.7, stem.leafY + 0.06, -0.02]} rotation={[0.4, 0, 0.5]} castShadow>
            <sphereGeometry args={[0.028, 10, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** A tall paper floor lantern with a warm glow: a soft practical light. */
export function FloorLantern({
  at,
  color = '#f6e7c8',
  height = 1.28,
}: {
  at: Pair;
  color?: string;
  height?: number;
}) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Contact at={[0, 0]} size={[0.8, 0.8]} strength={0.75} />
      <Disc radius={0.16} height={0.04} material={darkBronze()} position={[0, 0.02, 0]} />
      <mesh material={darkBronze()} position={[0, height * 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.016, height * 0.9, 10]} />
      </mesh>
      <mesh material={litSurface(color, 0.78)} position={[0, height, 0]} scale={[1, 0.92, 1]} castShadow>
        <sphereGeometry args={[0.18, 20, 14]} />
      </mesh>
      <Disc radius={0.07} height={0.02} material={darkBronze()} position={[0, height + 0.165, 0]} />
      <Disc radius={0.07} height={0.02} material={darkBronze()} position={[0, height - 0.165, 0]} />
    </group>
  );
}

const buntingMaterials = new Map<string, THREE.Material>();

function buntingMaterial(color: string): THREE.Material {
  const cached = buntingMaterials.get(color);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  buntingMaterials.set(color, material);
  return material;
}

/** A festive line of paper bunting across the child room ceiling. */
export function Bunting({ at, y = 3.0, span = 2.8, facing = 0 }: { at: Pair; y?: number; span?: number; facing?: number }) {
  const flags = ['#e8b4c8', '#a9c3d8', '#c9d39a', '#d9b96a', '#c9a3a0', '#a9bfa4'];
  const count = 11;
  return (
    <group position={[at[0], y, at[1]]} rotation={[0, facing, 0]}>
      <mesh material={darkBronze()} position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.005, 0.005, span, 6]} />
      </mesh>
      {Array.from({ length: count }, (_, index) => {
        const t = index / (count - 1) - 0.5;
        const sag = 0.13 * (1 - 4 * t * t);
        const x = t * span;
        return (
          <mesh
            key={`bunting-${index}`}
            material={buntingMaterial(flags[index % flags.length])}
            position={[x, -sag - 0.08, 0]}
            rotation={[0, 0, t * 0.9]}
            castShadow
          >
            <coneGeometry args={[0.055, 0.15, 4, 1, true]} />
          </mesh>
        );
      })}
    </group>
  );
}
