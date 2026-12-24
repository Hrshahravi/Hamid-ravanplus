import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  artFor,
  bronzeSurface,
  ceramicFor,
  darkBronze,
  darkWood,
  fabricFor,
  litSurface,
  marbleSurface,
  metricPlane,
  oakFloor,
  plasterSurface,
  rugFor,
  skyView,
  softShadow,
  studioEnvironment,
  tiledPlane,
  travertineSurface,
  wallWash,
} from '../rooms/finishes';

/*
 * The clinic room Noor actually stands in on the companion and consultation
 * pages: the same travertine, walnut, oak, plaster and sage upholstery as the
 * eight clinic rooms, not a beige box. It is a single compact set behind the
 * figure — back wall, window, slat feature, console, armchair, plant and rug —
 * built from the shared clinic finishes so it costs no extra download and no
 * new textures.
 */

function useStageGeometry<T extends THREE.BufferGeometry>(factory: () => T): T {
  const geometry = useMemo(factory, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

let curtainMaterial: THREE.MeshStandardMaterial | null = null;

function linen(): THREE.MeshStandardMaterial {
  if (!curtainMaterial) {
    curtainMaterial = new THREE.MeshStandardMaterial({
      color: '#e9dfcc',
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }
  return curtainMaterial;
}

let leafMaterial: THREE.MeshStandardMaterial | null = null;

function leafGreen(): THREE.MeshStandardMaterial {
  if (!leafMaterial) {
    leafMaterial = new THREE.MeshStandardMaterial({
      color: '#3f6a4c',
      roughness: 0.78,
      metalness: 0,
      envMapIntensity: 0.35,
    });
  }
  return leafMaterial;
}

/** The shared studio reflections for the stage, so skin and brass read as real. */
export function StageEnvironment() {
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const environment = studioEnvironment();
    if (!environment) return;
    scene.environment = environment;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
    };
  }, [scene]);
  return null;
}

/** A soft baked contact shadow that works on every quality profile. */
function ContactShadow({
  at,
  size,
}: {
  at: [number, number];
  size: [number, number];
}) {
  const material = softShadow();
  if (!material) return null;
  return (
    <mesh position={[at[0], 0.02, at[1]]} rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <planeGeometry args={size} />
    </mesh>
  );
}

function Armchair({ at, facing, fabric }: { at: [number, number]; facing: number; fabric: string }) {
  const cloth = fabricFor(fabric);
  const wood = darkWood();
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow material={cloth}>
        <boxGeometry args={[0.74, 0.16, 0.7]} />
      </mesh>
      <mesh position={[0, 0.85, -0.32]} castShadow receiveShadow material={cloth}>
        <boxGeometry args={[0.74, 0.72, 0.16]} />
      </mesh>
      {[-0.42, 0.42].map((x) => (
        <mesh key={`arm-${x}`} position={[x, 0.68, -0.02]} castShadow receiveShadow material={cloth}>
          <boxGeometry args={[0.12, 0.42, 0.7]} />
        </mesh>
      ))}
      {[-0.36, 0.36].map((x) => (
        <mesh key={`front-leg-${x}`} position={[x, 0.16, 0.3]} material={wood}>
          <boxGeometry args={[0.05, 0.32, 0.05]} />
        </mesh>
      ))}
      {[-0.36, 0.36].map((x) => (
        <mesh key={`back-leg-${x}`} position={[x, 0.14, -0.3]} material={wood}>
          <boxGeometry args={[0.05, 0.28, 0.05]} />
        </mesh>
      ))}
      <mesh position={[-0.05, 0.66, 0.08]} rotation={[0.45, 0.1, 0.12]} castShadow material={fabricFor('#7c8574')}>
        <boxGeometry args={[0.44, 0.36, 0.12]} />
      </mesh>
      <ContactShadow at={[0, 0.02]} size={[1.3, 1.15]} />
    </group>
  );
}

function Plant({ at }: { at: [number, number] }) {
  const pot = ceramicFor('#d8cfbc');
  const leaf = leafGreen();
  const stems = darkBronze();
  const leaves = useMemo(
    () =>
      Array.from({ length: 11 }, (_, index) => {
        const angle = (index / 11) * Math.PI * 2 + index * 0.7;
        const height = 0.72 + (index % 4) * 0.16;
        const reach = 0.16 + (index % 3) * 0.08;
        return {
          position: [Math.cos(angle) * reach, height, Math.sin(angle) * reach] as [number, number, number],
          rotation: [Math.sin(angle) * 0.5, angle, Math.cos(angle) * 0.45 + 0.25] as [number, number, number],
          scale: [0.55 + (index % 2) * 0.12, 1.35 + (index % 3) * 0.2, 0.12] as [number, number, number],
        };
      }),
    [],
  );
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.2, 0]} castShadow material={pot}>
        <cylinderGeometry args={[0.17, 0.14, 0.4, 20]} />
      </mesh>
      <mesh position={[0, 0.34, 0]} material={stems}>
        <cylinderGeometry args={[0.15, 0.15, 0.02, 20]} />
      </mesh>
      <mesh position={[0, 0.78, 0]} material={darkWood()}>
        <cylinderGeometry args={[0.018, 0.026, 0.72, 8]} />
      </mesh>
      {leaves.map((item, index) => (
        <mesh
          key={`leaf-${index}`}
          position={[item.position[0], item.position[1] + 0.28, item.position[2]]}
          rotation={item.rotation}
          scale={item.scale}
          castShadow
          material={leaf}
        >
          <sphereGeometry args={[0.12, 8, 6]} />
        </mesh>
      ))}
      <ContactShadow at={[0, 0]} size={[0.9, 0.85]} />
    </group>
  );
}

function TableLamp({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0], 0.88, at[1]]}>
      <mesh position={[0, 0.015, 0]} material={darkBronze()}>
        <cylinderGeometry args={[0.09, 0.11, 0.03, 20]} />
      </mesh>
      <mesh position={[0, 0.2, 0]} material={darkBronze()}>
        <cylinderGeometry args={[0.012, 0.016, 0.36, 10]} />
      </mesh>
      <mesh position={[0, 0.46, 0]} material={litSurface('#f6e2ba', 0.95)}>
        <cylinderGeometry args={[0.13, 0.19, 0.24, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 0.46, 0]} rotation={[Math.PI, 0, 0]} material={litSurface('#f6e2ba', 0.65)}>
        <cylinderGeometry args={[0.13, 0.19, 0.24, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 0.585, 0]} material={bronzeSurface()}>
        <cylinderGeometry args={[0.13, 0.13, 0.012, 20]} />
      </mesh>
    </group>
  );
}

export function ClinicStage({ accentHex }: { accentHex: string }) {
  const wall = plasterSurface('#c9bca7');
  const sideWall = plasterSurface('#bfb29c');
  const travertine = travertineSurface();
  const wood = darkWood();
  const walnut = darkWood();
  const bronze = bronzeSurface();
  const oak = oakFloor();
  const marble = marbleSurface();
  const rug = rugFor('#4c4d41');
  const floorGlow = wallWash('#ffe8c4', 0.2);
  const grounded = softShadow();

  const floorGeometry = useStageGeometry(() => metricPlane(8, 7, 2.4, 0, -0.4));
  const backWallGeometry = useStageGeometry(() => tiledPlane(7.6, 3.4, 1.2));
  const sideWallGeometry = useStageGeometry(() => tiledPlane(5.6, 3.4, 1.2));
  const ceilingGeometry = useStageGeometry(() => tiledPlane(8, 6, 1.5));
  const rugGeometry = useStageGeometry(() => metricPlane(3.9, 2.9, 1.25, 0, -0.65));
  const wainscotGeometry = useStageGeometry(() => tiledPlane(7.6, 1.05, 1.4));

  return (
    <group>
      {/* The room shell. */}
      <mesh geometry={floorGeometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.4]} receiveShadow material={oak} />
      <mesh geometry={backWallGeometry} position={[0, 1.7, -2.35]} receiveShadow material={wall} />
      <mesh geometry={wainscotGeometry} position={[0, 0.525, -2.33]} receiveShadow material={travertine} />
      <mesh geometry={sideWallGeometry} position={[-2.5, 1.7, -0.35]} rotation={[0, Math.PI / 2, 0]} receiveShadow material={sideWall} />
      <mesh geometry={sideWallGeometry} position={[2.5, 1.7, -0.35]} rotation={[0, -Math.PI / 2, 0]} receiveShadow material={sideWall} />
      <mesh geometry={ceilingGeometry} position={[0, 3.38, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={plasterSurface('#ece4d4')} />
      <mesh position={[0, 0.06, -2.3]} material={wood} castShadow>
        <boxGeometry args={[7.6, 0.12, 0.07]} />
      </mesh>
      <mesh position={[0, 1.075, -2.29]} material={wood}>
        <boxGeometry args={[7.6, 0.06, 0.08]} />
      </mesh>
      <mesh position={[0, 1.11, -2.285]} material={bronze}>
        <boxGeometry args={[7.6, 0.018, 0.03]} />
      </mesh>
      <mesh position={[0, 0.012, -0.65]} rotation={[-Math.PI / 2, 0, 0]} geometry={rugGeometry} receiveShadow material={rug} />
      {grounded && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={grounded}>
          <planeGeometry args={[1.5, 1.25]} />
        </mesh>
      )}

      {/* The window on the left of the back wall, looking onto daylight. */}
      <group position={[-1.62, 1.92, -2.31]}>
        <mesh position={[0, 0, -0.06]} material={skyView()}>
          <planeGeometry args={[0.92, 1.62]} />
        </mesh>
        <mesh position={[0, 0, -0.05]} material={wallWash('#fff0d2', 0.38)}>
          <planeGeometry args={[1.1, 1.78]} />
        </mesh>
        {[-0.5, 0.5].map((x) => (
          <mesh key={`window-jamb-${x}`} position={[x, 0, 0]} castShadow material={wood}>
            <boxGeometry args={[0.075, 1.78, 0.16]} />
          </mesh>
        ))}
        {[-0.86, 0.86].map((y) => (
          <mesh key={`window-rail-${y}`} position={[0, y, 0]} castShadow material={wood}>
            <boxGeometry args={[1.08, 0.075, 0.16]} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.02]} material={wood}>
          <boxGeometry args={[0.045, 1.64, 0.06]} />
        </mesh>
        <mesh position={[0, 0.1, 0.02]} material={wood}>
          <boxGeometry args={[0.92, 0.04, 0.06]} />
        </mesh>
        <mesh position={[0, -0.89, 0.12]} castShadow material={marble}>
          <boxGeometry args={[1.24, 0.055, 0.26]} />
        </mesh>
      </group>
      {[-2.16, -1.08].map((x) => (
        <mesh key={`curtain-${x}`} position={[x, 1.92, -2.19]} material={linen()}>
          <boxGeometry args={[0.26, 1.9, 0.03]} />
        </mesh>
      ))}
      <mesh position={[-1.9, 1.65, -2.3]} rotation={[0, 0, 0]} material={floorGlow}>
        <planeGeometry args={[1.9, 2.4]} />
      </mesh>

      {/* Walnut slat feature and the wall's quiet brass reveal. */}
      <group position={[1.62, 0, -2.3]}>
        <mesh position={[0, 1.42, -0.02]} material={microBack()} receiveShadow>
          <boxGeometry args={[1.36, 2.64, 0.05]} />
        </mesh>
        {Array.from({ length: 9 }, (_, index) => (
          <mesh
            key={`slat-${index}`}
            position={[-0.56 + index * 0.14, 1.42, 0.03]}
            castShadow
            material={walnut}
          >
            <boxGeometry args={[0.062, 2.6, 0.055]} />
          </mesh>
        ))}
      </group>
      <mesh position={[0.82, 1.6, -2.3]} material={litSurface('#ffe3b6', 0.85)}>
        <boxGeometry args={[0.018, 1.55, 0.02]} />
      </mesh>

      {/* A framed work on the plaster and the console under it. */}
      <group position={[0.52, 2.02, -2.29]}>
        <mesh material={artFor(accentHex)}>
          <planeGeometry args={[0.58, 0.74]} />
        </mesh>
        {[
          [0, 0.4, 0.64, 0.035],
          [0, -0.4, 0.64, 0.035],
          [-0.3, 0, 0.035, 0.77],
          [0.3, 0, 0.035, 0.77],
        ].map(([x, y, w, h], index) => (
          <mesh key={`frame-${index}`} position={[x, y, 0.012]} material={bronze}>
            <boxGeometry args={[w, h, 0.03]} />
          </mesh>
        ))}
      </group>
      <group position={[1.58, 0, -2.04]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow material={wood}>
          <boxGeometry args={[1.42, 0.5, 0.4]} />
        </mesh>
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow material={marble}>
          <boxGeometry args={[1.48, 0.045, 0.45]} />
        </mesh>
        <mesh position={[0, 0.52, 0]} material={wood}>
          <boxGeometry args={[1.2, 0.06, 0.36]} />
        </mesh>
        {[-0.62, 0.62].map((x) => (
          <mesh key={`console-leg-${x}`} position={[x, 0.25, 0]} material={bronze}>
            <boxGeometry args={[0.04, 0.5, 0.36]} />
          </mesh>
        ))}
        <mesh position={[-0.34, 1.19, 0]} castShadow material={ceramicFor('#e3d9c5')}>
          <cylinderGeometry args={[0.075, 0.1, 0.26, 20]} />
        </mesh>
        <mesh position={[-0.34, 1.36, 0]} material={darkBronze()}>
          <cylinderGeometry args={[0.02, 0.03, 0.18, 8]} />
        </mesh>
        <mesh position={[-0.36, 1.43, 0.01]} rotation={[0.3, 0, 0.25]} material={leafGreen()}>
          <sphereGeometry args={[0.11, 8, 6]} />
        </mesh>
        <mesh position={[0.46, 1.14, 0.02]} castShadow material={fabricFor('#6f7660')}>
          <boxGeometry args={[0.28, 0.12, 0.2]} />
        </mesh>
        <mesh position={[0.46, 1.23, 0.02]} material={fabricFor('#8a7a60')}>
          <boxGeometry args={[0.24, 0.06, 0.17]} />
        </mesh>
      </group>
      <TableLamp at={[1.94, -1.98]} />
      <mesh position={[1.94, 0.89, -1.98]} rotation={[-Math.PI / 2, 0, 0]} material={wallWash('#ffdfae', 0.32)}>
        <circleGeometry args={[0.42, 28]} />
      </mesh>
      <ContactShadow at={[1.58, -1.98]} size={[1.8, 0.8]} />

      <Armchair at={[-1.42, -1.42]} facing={0.55} fabric="#5e6b5d" />
      <Plant at={[-2.16, -1.55]} />

      {/* A slim pendant line over the room, mostly for the wide full-body view. */}
      <mesh position={[0.2, 2.9, -0.7]} material={litSurface('#ffe8c2', 0.8)}>
        <boxGeometry args={[1.4, 0.025, 0.04]} />
      </mesh>
      <mesh position={[0.2, 3.15, -0.7]} material={bronze}>
        <boxGeometry args={[1.4, 0.02, 0.05]} />
      </mesh>
    </group>
  );
}

let microBackMaterial: THREE.MeshStandardMaterial | null = null;

function microBack(): THREE.MeshStandardMaterial {
  if (!microBackMaterial) {
    microBackMaterial = new THREE.MeshStandardMaterial({
      color: '#2f2a23',
      roughness: 0.7,
      metalness: 0.05,
      envMapIntensity: 0.3,
    });
  }
  return microBackMaterial;
}
