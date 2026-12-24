import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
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
 * floor lamp, plant, artwork and rug — assembled from the shared clinic
 * finishes so it costs no extra download and no new textures.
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

const leafMaterials = new Map<string, THREE.MeshStandardMaterial>();

function leafGreen(hex: string): THREE.MeshStandardMaterial {
  const cached = leafMaterials.get(hex);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.8,
    metalness: 0,
    envMapIntensity: 0.35,
  });
  leafMaterials.set(hex, material);
  return material;
}

const simpleMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Cheap standard materials for the small prop details on mobile. */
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

function Plant({ at }: { at: [number, number] }) {
  const pot = stageCeramic('#d8cfbc');
  const stems = darkBronze();
  const leafMesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.095, 6, 4),
      leafGreen('#456f50'),
      14,
    );
    const dummy = new THREE.Object3D();
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * Math.PI * 2 + index * 0.63;
      const height = 1.02 + (index % 5) * 0.17;
      const reach = (0.1 + (index % 4) * 0.06) * 1.4;
      dummy.position.set(Math.cos(angle) * reach, height, Math.sin(angle) * reach);
      dummy.rotation.set(Math.sin(angle) * 0.55, angle, Math.cos(angle) * 0.5 + 0.35);
      dummy.scale.set(0.28 + (index % 2) * 0.06, 1.15 + (index % 3) * 0.22, 0.06);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  }, []);
  useEffect(() => () => leafMesh.geometry.dispose(), [leafMesh]);
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.22, 0]} castShadow material={pot}>
        <cylinderGeometry args={[0.16, 0.12, 0.44, 16]} />
      </mesh>
      <mesh position={[0, 0.44, 0]} material={stageCeramic('#3c332a')}>
        <cylinderGeometry args={[0.15, 0.15, 0.02, 16]} />
      </mesh>
      {[0, 1, 2].map((index) => {
        const angle = index * 2.1;
        return (
          <mesh
            key={`stem-${index}`}
            position={[Math.cos(angle) * 0.05, 0.98, Math.sin(angle) * 0.05]}
            rotation={[Math.sin(angle) * 0.16, 0, Math.cos(angle) * 0.16]}
            material={stems}
          >
            <cylinderGeometry args={[0.009, 0.014, 1.05, 6]} />
          </mesh>
        );
      })}
      <primitive object={leafMesh} />
      <ContactShadow at={[0, 0]} size={[0.95, 0.9]} />
    </group>
  );
}

/** A slim floor lamp with a lit linen shade, at the quiet corner of the room. */
function FloorLamp({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.02, 0]} castShadow material={darkBronze()}>
        <cylinderGeometry args={[0.19, 0.22, 0.04, 24]} />
      </mesh>
      <mesh position={[0, 0.82, 0]} material={darkBronze()}>
        <cylinderGeometry args={[0.015, 0.02, 1.56, 10]} />
      </mesh>
      <mesh position={[0, 1.63, 0]} material={litSurface('#f4dfb8', 0.95)}>
        <cylinderGeometry args={[0.15, 0.22, 0.28, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 1.63, 0]} rotation={[Math.PI, 0, 0]} material={litSurface('#f4dfb8', 0.55)}>
        <cylinderGeometry args={[0.15, 0.22, 0.28, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 1.77, 0]} material={bronzeSurface()}>
        <cylinderGeometry args={[0.155, 0.155, 0.012, 24]} />
      </mesh>
      <ContactShadow at={[0, 0]} size={[0.9, 0.9]} />
    </group>
  );
}

function TableLamp({ at, y = 1.07 }: { at: [number, number]; y?: number }) {
  return (
    <group position={[at[0], y, at[1]]}>
      <mesh position={[0, 0.015, 0]} material={darkBronze()}>
        <cylinderGeometry args={[0.085, 0.105, 0.03, 20]} />
      </mesh>
      <mesh position={[0, 0.19, 0]} material={darkBronze()}>
        <cylinderGeometry args={[0.011, 0.015, 0.34, 10]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} material={litSurface('#f6e2ba', 0.95)}>
        <cylinderGeometry args={[0.12, 0.18, 0.23, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} rotation={[Math.PI, 0, 0]} material={litSurface('#f6e2ba', 0.6)}>
        <cylinderGeometry args={[0.12, 0.18, 0.23, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 0.57, 0]} material={bronzeSurface()}>
        <cylinderGeometry args={[0.12, 0.12, 0.012, 20]} />
      </mesh>
    </group>
  );
}

/** Dry branches in a ceramic vase on the console: organic, never a green ball. */
function ConsoleVase({ at, accentHex }: { at: [number, number]; accentHex: string }) {
  return (
    <group position={[at[0], 1.07, at[1]]}>
      <mesh position={[0, 0.13, 0]} castShadow material={stageCeramic(accentHex)}>
        <cylinderGeometry args={[0.065, 0.095, 0.26, 20]} />
      </mesh>
      {[-0.16, 0, 0.14].map((turn, index) => (
        <mesh
          key={`twig-${index}`}
          position={[turn * 0.18, 0.42, 0]}
          rotation={[0.18 * (index - 1), 0, turn]}
          material={darkBronze()}
        >
          <cylinderGeometry args={[0.004, 0.006, 0.42, 6]} />
        </mesh>
      ))}
      {[-0.08, 0.05, 0.1].map((offset, index) => (
        <mesh
          key={`bud-${index}`}
          position={[offset, 0.6 + index * 0.04, 0.01]}
          rotation={[0.2, 0, offset * 2]}
          scale={[0.35, 1.2, 0.25]}
          material={leafGreen('#8b8763')}
        >
          <sphereGeometry args={[0.06, 6, 5]} />
        </mesh>
      ))}
    </group>
  );
}

/** A floating walnut shelf with books and trailing greenery, under the window. */
function WallShelf({ at, accentHex }: { at: [number, number]; accentHex: string }) {
  const atY = at[1];
  const books: Array<{ x: number; w: number; h: number; color: string; lean: number }> = [
    { x: -0.32, w: 0.045, h: 0.23, color: '#6b6454', lean: 0.05 },
    { x: -0.26, w: 0.04, h: 0.2, color: '#8a7a60', lean: 0 },
    { x: -0.2, w: 0.052, h: 0.24, color: '#56614f', lean: -0.04 },
  ];
  return (
    <group position={[at[0], atY, -2.22]}>
      <mesh position={[0, 0, 0]} castShadow receiveShadow material={walnutSurface()}>
        <boxGeometry args={[0.9, 0.035, 0.2]} />
      </mesh>
      {[-0.36, 0.36].map((x) => (
        <mesh key={`bracket-${x}`} position={[x, -0.07, 0]} material={bronzeSurface()}>
          <boxGeometry args={[0.014, 0.11, 0.16]} />
        </mesh>
      ))}
      {books.map((book, index) => (
        <mesh
          key={`book-${index}`}
          position={[book.x, 0.018 + book.h / 2, 0]}
          rotation={[0, 0, book.lean]}
          castShadow
          material={stageFabric(book.color)}
        >
          <boxGeometry args={[book.w, book.h, 0.15]} />
        </mesh>
      ))}
      <mesh position={[0.04, 0.11, 0.01]} castShadow material={stageCeramic(accentHex)}>
        <cylinderGeometry args={[0.045, 0.065, 0.18, 16]} />
      </mesh>
      <mesh position={[0.22, 0.06, 0.04]} castShadow material={stageCeramic('#d9cfbc')}>
        <cylinderGeometry args={[0.07, 0.055, 0.1, 16]} />
      </mesh>
      {[0, 1, 2, 3].map((index) => (
        <mesh
          key={`trail-${index}`}
          position={[0.2 + (index % 2) * 0.07, -0.04 - index * 0.08, 0.12 + (index % 2) * 0.03]}
          rotation={[0.3, 0, (index % 2 ? 0.5 : -0.4)]}
          scale={[0.35, 1.0, 0.14]}
          material={leafGreen(index % 2 ? '#456f50' : '#365c42')}
        >
          <sphereGeometry args={[0.085, 6, 5]} />
        </mesh>
      ))}
    </group>
  );
}

export function ClinicStage({ accentHex }: { accentHex: string }) {
  const wall = plasterSurface('#c4b7a3');
  const sideWall = microcementSurface('#999384');
  const wainscot = microcementSurface('#8f897b');
  const wood = darkWood();
  const walnut = walnutSurface();
  const bronze = bronzeSurface();
  const oak = stageFloor();
  const marble = stageStone();
  const rug = rugFor('#494b40');

  const floorGeometry = useStageGeometry(() => metricPlane(8, 7, 2.4, 0, -0.4));
  const backWallGeometry = useStageGeometry(() => tiledPlane(7.6, 2.35, 1.2));
  const sideWallGeometry = useStageGeometry(() => tiledPlane(5.6, 3.4, 1.2));
  const ceilingGeometry = useStageGeometry(() => tiledPlane(8, 6, 1.5));
  const rugGeometry = useStageGeometry(() => metricPlane(3.6, 2.6, 1.25, 0, -0.65));
  const wainscotGeometry = useStageGeometry(() => tiledPlane(7.6, 1.05, 1.4));
  const grounded = softShadow();
  const slatMesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.058, 2.6, 0.055), walnutSurface(), 8);
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < 8; index += 1) {
      matrix.makeTranslation(-0.455 + index * 0.13, 1.42, 0.03);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  }, []);
  useEffect(() => () => slatMesh.geometry.dispose(), [slatMesh]);

  return (
    <group>
      {/* The room shell. */}
      <mesh geometry={floorGeometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.4]} receiveShadow material={oak} />
      <mesh geometry={backWallGeometry} position={[0, 2.2, -2.35]} receiveShadow material={wall} />
      <mesh geometry={wainscotGeometry} position={[0, 0.525, -2.33]} receiveShadow material={wainscot} />
      <mesh geometry={sideWallGeometry} position={[-2.5, 1.7, -0.35]} rotation={[0, Math.PI / 2, 0]} receiveShadow material={sideWall} />
      <mesh geometry={sideWallGeometry} position={[2.5, 1.7, -0.35]} rotation={[0, -Math.PI / 2, 0]} receiveShadow material={sideWall} />
      <mesh geometry={ceilingGeometry} position={[0, 3.38, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={plasterSurface('#e7e0d2')} />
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
          <planeGeometry args={[1.55, 1.3]} />
        </mesh>
      )}

      {/* The window on the left of the back wall, looking onto daylight. */}
      <group position={[-0.98, 1.95, -2.31]}>
        <mesh position={[0, 0, -0.07]} material={skyView()}>
          <planeGeometry args={[0.86, 1.35]} />
        </mesh>
        {[-0.47, 0.47].map((x) => (
          <mesh key={`window-jamb-${x}`} position={[x, 0, 0]} castShadow material={wood}>
            <boxGeometry args={[0.075, 1.5, 0.16]} />
          </mesh>
        ))}
        {[-0.72, 0.72].map((y) => (
          <mesh key={`window-rail-${y}`} position={[0, y, 0]} castShadow material={wood}>
            <boxGeometry args={[1.02, 0.075, 0.16]} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.02]} material={wood}>
          <boxGeometry args={[0.045, 1.36, 0.06]} />
        </mesh>
        <mesh position={[0, 0.06, 0.02]} material={wood}>
          <boxGeometry args={[0.86, 0.04, 0.06]} />
        </mesh>
        <mesh position={[0, -0.77, 0.12]} castShadow material={marble}>
          <boxGeometry args={[1.16, 0.055, 0.26]} />
        </mesh>
      </group>
      <mesh position={[-0.98, 2.77, -2.2]} material={bronze}>
        <boxGeometry args={[1.32, 0.03, 0.03]} />
      </mesh>
      {[-1.37, -0.59].map((x) => (
        <mesh key={`curtain-${x}`} position={[x, 1.95, -2.18]} material={linen()}>
          <boxGeometry args={[0.17, 1.66, 0.03]} />
        </mesh>
      ))}
      <WallShelf at={[-0.96, 1.03]} accentHex={accentHex} />

      {/* Walnut slat feature and the wall's quiet brass reveal. */}
      <group position={[1.3, 0, -2.3]}>
        <mesh position={[0, 1.42, -0.02]} material={microBack()} receiveShadow>
          <boxGeometry args={[1.12, 2.64, 0.05]} />
        </mesh>
        <primitive object={slatMesh} />
      </group>
      <mesh position={[0.64, 1.6, -2.3]} material={litSurface('#ffe1b2', 0.8)}>
        <boxGeometry args={[0.016, 1.52, 0.02]} />
      </mesh>

      {/* A framed work and the console under it. */}
      <group position={[1.29, 2.06, -2.2]}>
        <mesh material={artFor('#8d9982')}>
          <planeGeometry args={[0.62, 0.78]} />
        </mesh>
        {[
          [0, 0.43, 0.68, 0.035],
          [0, -0.43, 0.68, 0.035],
          [-0.32, 0, 0.035, 0.82],
          [0.32, 0, 0.035, 0.82],
        ].map(([x, y, w, h], index) => (
          <mesh key={`frame-${index}`} position={[x, y, 0.012]} material={bronze}>
            <boxGeometry args={[w, h, 0.03]} />
          </mesh>
        ))}
      </group>
      <group position={[1.38, 0, -2.04]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow material={walnut}>
          <boxGeometry args={[1.3, 0.5, 0.4]} />
        </mesh>
        <mesh position={[0, 1.05, 0]} castShadow receiveShadow material={marble}>
          <boxGeometry args={[1.36, 0.045, 0.45]} />
        </mesh>
        <mesh position={[0, 0.52, 0]} material={walnut}>
          <boxGeometry args={[1.1, 0.06, 0.36]} />
        </mesh>
        {[-0.56, 0.56].map((x) => (
          <mesh key={`console-leg-${x}`} position={[x, 0.25, 0]} material={bronze}>
            <boxGeometry args={[0.04, 0.5, 0.36]} />
          </mesh>
        ))}
        <mesh position={[-0.44, 1.17, 0]} castShadow material={stageCeramic('#e3d9c5')}>
          <cylinderGeometry args={[0.09, 0.11, 0.045, 20]} />
        </mesh>
        <mesh position={[-0.44, 1.205, 0]} castShadow material={stageCeramic('#ccb894')}>
          <cylinderGeometry args={[0.06, 0.055, 0.06, 16]} />
        </mesh>
        <mesh position={[-0.14, 1.16, 0.02]} castShadow material={stageFabric('#6c7460')}>
          <boxGeometry args={[0.26, 0.1, 0.2]} />
        </mesh>
        <mesh position={[-0.14, 1.23, 0.02]} material={stageFabric('#8a7a60')}>
          <boxGeometry args={[0.22, 0.05, 0.17]} />
        </mesh>
      </group>
      <ConsoleVase at={[1.42, -1.93]} accentHex={accentHex} />
      <TableLamp at={[0.98, -1.98]} y={1.07} />
      <mesh position={[0.98, 1.075, -1.98]} rotation={[-Math.PI / 2, 0, 0]} material={wallWash('#ffdfae', 0.28)}>
        <circleGeometry args={[0.44, 28]} />
      </mesh>
      <ContactShadow at={[1.4, -1.98]} size={[1.65, 0.8]} />

      <FloorLamp at={[-1.08, -1.45]} />
      <Plant at={[-1.92, -1.35]} />

      {/* A slim pendant line over the room, mostly for the wide full-body view. */}
      <mesh position={[0.2, 2.9, -0.7]} material={litSurface('#ffe8c2', 0.75)}>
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
      color: '#332c24',
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.3,
    });
  }
  return microBackMaterial;
}
