import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cushionSlab, roundedSlab } from './geometry';
import { fabricFor, leatherFor } from './finishes';

/*
 * The people of the clinic, for the clients and group members of the seven rooms
 * that do not use the rigged avatar in ./characters.
 *
 * These are modelled 3D figures, not billboards and not flat cut-outs: a head
 * with a brow, a nose, eyes, ears and hair, a neck, a torso in a jacket, arms
 * with sleeves and hands with fingers, hips, legs and shoes. Each one is posed
 * for the furniture it sits on — behind a desk with both hands on it, in a
 * consultation chair, on the floor, or round the group circle — and each one
 * breathes, looks up slowly and shifts a hand, so the room reads as occupied.
 *
 * They are hand-built rather than rigged GLB characters. The one psychologist,
 * Noor, is the shared rigged premium GLB in ./characters
 * (ravanplus-noor-lite.glb / ravanplus-noor-hd.glb, with the previous CC0
 * Grab3D model as fallback), seated in every room; these figures are the
 * clients and group members around her, so a room still holds several people
 * without repeating the psychologist.
 */

export type Pose = 'desk' | 'chair' | 'group' | 'floor' | 'standing';

export type HairStyle = 'bob' | 'crop' | 'pony' | 'bun' | 'long';

export interface Figure {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  inner?: string;
  bottom: string;
  shoes: string;
  /** Children are built at the same proportions, at a smaller scale. */
  child?: boolean;
}

const REDUCED =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

const HIP = 0.48;
const THIGH = 0.42;
const CALF = 0.42;
const UPPER_ARM = 0.29;
const FOREARM = 0.26;

interface PoseSpec {
  hip: number;
  thigh: number;
  knee: number;
  lean: number;
  arm: number;
  elbow: number;
  spread: number;
}

/** What each pose does to the same body, so one figure serves every room. */
const POSES: Record<Pose, PoseSpec> = {
  // Behind a desk: the hips on the seat, both forearms resting on the top.
  desk: { hip: 0.55, thigh: 1.5, knee: 1.46, lean: 0.1, arm: 0.99, elbow: 0.58, spread: 0.03 },
  // In a consultation chair, hands on the thighs, back against the seat.
  chair: { hip: 0.52, thigh: 1.52, knee: 1.5, lean: 0.02, arm: 0.5, elbow: 0.62, spread: 0.02 },
  // In the circle: upright, hands on the knees, turned a little inwards.
  group: { hip: 0.52, thigh: 1.54, knee: 1.5, lean: 0.04, arm: 0.44, elbow: 0.68, spread: 0.05 },
  // On the floor: cross-legged, hands on the knees, spine long.
  floor: { hip: 0.2, thigh: 1.5, knee: 2.1, lean: 0.03, arm: 0.42, elbow: 1.05, spread: 0.28 },
  // Standing, listening, with the weight on both feet.
  standing: { hip: 0.9, thigh: 0.03, knee: 0.03, lean: 0, arm: 0.12, elbow: 0.18, spread: 0.02 },
};

const skinMaterials = new Map<string, THREE.Material>();
const hairMaterials = new Map<string, THREE.Material>();

/** A soft skin, warm to the light, with a faint sheen and no plastic glare. */
function skinFor(hex: string): THREE.Material {
  const cached = skinMaterials.get(hex);
  if (cached) return cached;
  const material = new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: 0.62,
    metalness: 0,
    sheen: 0.25,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffd9c0'), 0.4),
    clearcoat: 0.08,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.35,
  });
  skinMaterials.set(hex, material);
  return material;
}

function hairFor(hex: string): THREE.Material {
  const cached = hairMaterials.get(hex);
  if (cached) return cached;
  const material = new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.22,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.7,
  });
  hairMaterials.set(hex, material);
  return material;
}

function Slab({
  width,
  height,
  depth,
  radius = 0.04,
  material,
  position,
  rotation,
}: {
  width: number;
  height: number;
  depth: number;
  radius?: number;
  material: THREE.Material;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const geometry = useMemo(() => roundedSlab(width, height, depth, radius, 0.01), [width, height, depth, radius]);
  return <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />;
}

function Soft({
  width,
  height,
  depth,
  material,
  position,
  rotation,
}: {
  width: number;
  height: number;
  depth: number;
  material: THREE.Material;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const geometry = useMemo(() => cushionSlab(width, height, depth), [width, height, depth]);
  return <mesh geometry={geometry} material={material} position={position} rotation={rotation} castShadow receiveShadow />;
}

/** A small round solid, for joints and for the head. */
function Ball({
  radius,
  material,
  position,
  scale,
  rotation,
}: {
  radius: number;
  material: THREE.Material;
  position?: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh material={material} position={position} scale={scale} rotation={rotation} castShadow receiveShadow>
      <sphereGeometry args={[radius, 20, 16]} />
    </mesh>
  );
}

/** A thin solid, for a neck, a sleeve, a finger, a trouser leg or a shoe. */
function Limb({
  radius,
  length,
  material,
  position,
  rotation,
  taper = 0.86,
}: {
  radius: number;
  length: number;
  material: THREE.Material;
  position?: [number, number, number];
  rotation?: [number, number, number];
  taper?: number;
}) {
  return (
    <mesh material={material} position={position} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[radius * taper, radius, length, 12]} />
    </mesh>
  );
}

/** The head: a skull, a jaw, a brow, a nose, eyes, ears and hair. */
function Head({
  figure,
  detail,
  headRef,
}: {
  figure: Figure;
  detail: number;
  headRef: React.RefObject<THREE.Group | null>;
}) {
  const skin = skinFor(figure.skin);
  const hair = hairFor(figure.hair);
  /*
   * A face is not a luxury: at 0.55 these features were dropped on every phone,
   * because the balanced profile passes 0.5, and the figures read as featureless
   * mannequins there. The smallest forms cost three small meshes, so they stay on
   * every profile; only the fingers wait for the high one.
   */
  const detailOn = detail > 0.4;

  return (
    <group ref={headRef}>
      {/* The cranium and the jaw, a slightly narrower second form. */}
      <Ball radius={0.104} material={skin} position={[0, 0.014, 0]} scale={[0.94, 1.12, 1]} />
      <Ball radius={0.083} material={skin} position={[0, -0.036, 0.016]} scale={[0.92, 0.8, 0.98]} />
      {/* Ears. */}
      {[-1, 1].map((side) => (
        <Ball key={`ear-${side}`} radius={0.026} material={skin} position={[side * 0.097, 0.008, -0.002]} scale={[0.5, 1, 0.8]} />
      ))}

      {detailOn && (
        <group>
          {/* The brow and the nose: the two forms that make a face read. */}
          <Ball radius={0.058} material={skin} position={[0, 0.036, 0.07]} scale={[1.5, 0.42, 0.7]} />
          <Slab width={0.028} height={0.056} depth={0.042} material={skin} position={[0, -0.004, 0.088]} radius={0.012} rotation={[0.18, 0, 0]} />
          {/* Eyes, set into the sockets, with an iris and a pupil. */}
          {[-1, 1].map((side) => (
            <group key={`eye-${side}`} position={[side * 0.038, 0.018, 0.078]}>
              <Ball radius={0.017} material={eyeWhite} scale={[1, 0.86, 0.6]} />
              <Ball radius={0.0092} material={irisFor(figure.hair)} position={[0, 0, 0.009]} scale={[1, 1, 0.6]} />
              <Ball radius={0.0042} material={pupil} position={[0, 0, 0.013]} scale={[1, 1, 0.7]} />
              <Slab width={0.036} height={0.008} depth={0.012} material={skin} position={[0, 0.019, 0.008]} radius={0.004} rotation={[0.3, 0, 0]} />
            </group>
          ))}
          {/* Lips, and a hint of a closed mouth. */}
          <Slab width={0.042} height={0.012} depth={0.014} material={lipsFor(figure.skin)} position={[0, -0.05, 0.077]} radius={0.006} />
        </group>
      )}

      {/*
        Hair: a cap that sits on the skull and stops at the hairline, so the
        brow, the eyes and the jaw are seen as a face and not as a helmet.
      */}
      <Ball radius={0.104} material={hair} position={[0, 0.052, -0.012]} scale={[1.02, 0.88, 1.04]} rotation={[0.08, 0, 0]} />
      {/* A little more volume at the crown and the back of the head. */}
      <Ball radius={0.062} material={hair} position={[0, 0.088, -0.056]} scale={[1.2, 0.7, 0.9]} />
      {figure.hairStyle === 'bob' && (
        <group>
          {[-1, 1].map((side) => (
            <Slab key={`bob-${side}`} width={0.052} height={0.2} depth={0.1} material={hair} position={[side * 0.086, -0.052, 0.008]} radius={0.026} rotation={[0, 0, side * 0.06]} />
          ))}
          <Slab width={0.17} height={0.16} depth={0.09} material={hair} position={[0, -0.048, -0.062]} radius={0.03} />
        </group>
      )}
      {figure.hairStyle === 'long' && (
        <group>
          {[-1, 1].map((side) => (
            <Slab key={`long-${side}`} width={0.06} height={0.34} depth={0.12} material={hair} position={[side * 0.084, -0.12, -0.006]} radius={0.03} rotation={[0, 0, side * 0.04]} />
          ))}
          <Slab width={0.18} height={0.3} depth={0.1} material={hair} position={[0, -0.11, -0.066]} radius={0.03} />
        </group>
      )}
      {figure.hairStyle === 'pony' && (
        <group>
          <Ball radius={0.058} material={hair} position={[0, -0.03, -0.142]} scale={[0.8, 1.5, 0.7]} rotation={[0.5, 0, 0]} />
          <Limb radius={0.014} length={0.16} material={hair} position={[0, -0.14, -0.15]} rotation={[0.5, 0, 0]} />
        </group>
      )}
      {figure.hairStyle === 'bun' && <Ball radius={0.058} material={hair} position={[0, 0.01, -0.11]} scale={[1, 1, 0.9]} />}
      {figure.hairStyle === 'crop' && (
        <Slab width={0.2} height={0.05} depth={0.19} material={hair} position={[0, 0.104, -0.014]} radius={0.03} />
      )}
    </group>
  );
}

const eyeWhite = new THREE.MeshStandardMaterial({ color: '#f4efe8', roughness: 0.28, metalness: 0 });
const pupil = new THREE.MeshStandardMaterial({ color: '#211d1a', roughness: 0.22, metalness: 0 });
const irisMaterials = new Map<string, THREE.Material>();
const lipsMaterials = new Map<string, THREE.Material>();

function irisFor(hair: string): THREE.Material {
  const cached = irisMaterials.get(hair);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hair).lerp(new THREE.Color('#7a5a3a'), 0.6),
    roughness: 0.24,
    metalness: 0.05,
  });
  irisMaterials.set(hair, material);
  return material;
}

function lipsFor(skin: string): THREE.Material {
  const cached = lipsMaterials.get(skin);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin).lerp(new THREE.Color('#8d4a44'), 0.55),
    roughness: 0.5,
    metalness: 0,
  });
  lipsMaterials.set(skin, material);
  return material;
}

/** One hand: a palm, a thumb and four fingers, relaxed. */
function Hand({
  figure,
  detail,
  handRef,
  side,
}: {
  figure: Figure;
  detail: number;
  handRef: React.RefObject<THREE.Group | null>;
  side: -1 | 1;
}) {
  const skin = skinFor(figure.skin);
  return (
    <group ref={handRef} rotation={[0.1, 0, side * 0.12]}>
      <Soft width={0.052} height={0.03} depth={0.075} material={skin} />
      {detail > 0.7 && (
        <group position={[0, -0.004, 0.05]}>
          {[0, 1, 2, 3].map((finger) => (
            <Limb
              key={`finger-${finger}`}
              radius={0.0072}
              length={0.045 + (finger === 1 ? 0.006 : 0)}
              material={skin}
              position={[(finger - 1.5) * 0.011, 0, 0.022]}
              rotation={[1.35, 0, (finger - 1.5) * 0.08]}
              taper={1}
            />
          ))}
          <Limb radius={0.0085} length={0.036} material={skin} position={[side * 0.026, -0.002, 0.012]} rotation={[1.2, 0, side * 0.7]} taper={1} />
        </group>
      )}
    </group>
  );
}

export function Person({
  at,
  facing = 0,
  pose = 'chair',
  figure,
  detail = 1,
  animate = true,
}: {
  at: [number, number];
  facing?: number;
  pose?: Pose;
  figure: Figure;
  detail?: number;
  animate?: boolean;
}) {
  const spec = POSES[pose];
  const chest = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const leftHand = useRef<THREE.Group>(null);
  const rightHand = useRef<THREE.Group>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const phase = at[0] * 0.7 + at[1] * 1.3;
  const skin = skinFor(figure.skin);
  const top = fabricFor(figure.top);
  const inner = fabricFor(figure.inner ?? figure.top);
  const bottom = fabricFor(figure.bottom);
  const shoes = leatherFor(figure.shoes);

  useFrame((state) => {
    if (!animate || REDUCED || !ready) return;
    const time = state.clock.elapsedTime + phase;
    if (chest.current) {
      const breath = Math.sin(time * 1.15);
      chest.current.scale.set(1 + breath * 0.006, 1 + breath * 0.009, 1 + breath * 0.006);
    }
    if (head.current) {
      head.current.rotation.y = Math.sin(time * 0.29) * 0.085;
      head.current.rotation.x = Math.sin(time * 0.21 + 1.4) * 0.03;
    }
    const shift = Math.sin(time * 0.37) * 0.05;
    if (leftHand.current) leftHand.current.rotation.z = 0.12 + shift;
    if (rightHand.current) rightHand.current.rotation.z = -0.12 + shift * 0.7;
  });

  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, facing, 0]} scale={(figure.child ? 0.72 : 1) as number}>
      <group position={[0, spec.hip, 0]}>
        {/* The hips, and the pelvis the body is carried from. */}
        <Soft width={0.3} height={0.17} depth={0.22} material={bottom} position={[0, 0.01, 0]} />

        <group ref={chest}>
          {/* The body: a waist, a chest and sloping shoulders, so the jacket
              tapers like a person instead of reading as one upright box. */}
          <Soft width={0.31} height={0.13} depth={0.195} material={top} position={[0, 0.115, 0]} rotation={[spec.lean, 0, 0]} />
          {/* The torso in a jacket, the shirt beneath it and the collar. */}
          <Soft width={0.33} height={0.36} depth={0.2} material={inner} position={[0, 0.26, 0]} rotation={[spec.lean, 0, 0]} />
          <Soft width={0.36} height={0.34} depth={0.225} material={top} position={[0, 0.25, -0.004]} rotation={[spec.lean, 0, 0]} />
          {/* The shirt collar, open at the throat, and the jacket's own collar. */}
          {detail > 0.55 &&
            [-1, 1].map((side) => (
              <Slab
                key={`collar-${side}`}
                width={0.05}
                height={0.1}
                depth={0.02}
                material={inner}
                position={[side * 0.038, 0.44, 0.088]}
                radius={0.01}
                rotation={[spec.lean + 0.16, side * 0.2, side * 0.42]}
              />
            ))}
          {/* Lapels: two narrow panels angled off the jacket. */}
          {detail > 0.55 &&
            [-1, 1].map((side) => (
              <Slab
                key={`lapel-${side}`}
                width={0.062}
                height={0.2}
                depth={0.016}
                material={top}
                position={[side * 0.056, 0.31, 0.113]}
                radius={0.012}
                rotation={[spec.lean - 0.1, side * 0.18, side * 0.1]}
              />
            ))}
          {/* Shoulders, then the neck. */}
          {[-1, 1].map((side) => (
            <Ball key={`shoulder-${side}`} radius={0.071} material={top} position={[side * 0.148, 0.398, 0]} scale={[1, 0.82, 1]} />
          ))}
          <Limb radius={0.04} length={0.075} material={skin} position={[0, 0.475, 0.004]} taper={0.9} />
          <group position={[0, 0.56, 0.004]} rotation={[spec.lean * 0.5, 0, 0]}>
            <Head figure={figure} detail={detail} headRef={head} />
          </group>

          {/* The arms: an upper arm in a sleeve, a forearm, and the hand. */}
          {([-1, 1] as const).map((side) => (
            <group key={`arm-${side}`} position={[side * (0.17 + spec.spread * 0.1), 0.4, 0]} rotation={[-spec.arm, 0, side * spec.spread]}>
              <Limb radius={0.045} length={UPPER_ARM} material={top} position={[0, -UPPER_ARM / 2, 0]} />
              <group position={[0, -UPPER_ARM, 0]} rotation={[-spec.elbow, 0, 0]}>
                <Limb radius={0.038} length={FOREARM} material={inner} position={[0, -FOREARM / 2, 0]} />
                {/* The cuff of the sleeve, turned back at the wrist. */}
                <Limb radius={0.041} length={0.035} material={top} position={[0, -FOREARM + 0.018, 0]} taper={1} />
                <group position={[0, -FOREARM - 0.012, 0.008]}>
                  <Hand figure={figure} detail={detail} handRef={side < 0 ? leftHand : rightHand} side={side} />
                </group>
              </group>
            </group>
          ))}
        </group>

        {/* The legs: a thigh, a calf and a shoe, at the pose's own angles. */}
        {[-1, 1].map((side) => (
          <group key={`leg-${side}`} position={[side * 0.085, 0.01, 0]} rotation={[-spec.thigh, 0, side * (pose === 'floor' ? 0.9 : 0.03)]}>
            <Limb radius={0.072} length={THIGH} material={bottom} position={[0, -THIGH / 2, 0]} taper={0.82} />
            <group position={[0, -THIGH, 0]} rotation={[spec.knee, 0, 0]}>
              <Limb radius={0.058} length={CALF} material={bottom} position={[0, -CALF / 2, 0]} taper={0.78} />
              <group position={[0, -CALF, 0]} rotation={[Math.PI / 2 - spec.knee - 0.02, 0, 0]}>
                <Soft width={0.086} height={0.055} depth={0.235} material={shoes} position={[0, -0.024, 0.055]} />
                <Limb radius={0.026} length={0.05} material={shoes} position={[0, -0.04, -0.045]} rotation={[0.3, 0, 0]} />
              </group>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------- the people */

/** A psychotherapist in a soft charcoal jacket, hair tied back. */
export const THERAPIST: Figure = {
  skin: '#c69274',
  hair: '#2d241d',
  hairStyle: 'bun',
  top: '#3c4642',
  inner: '#dcd6c8',
  bottom: '#333b37',
  shoes: '#22261f',
};

/** A psychologist in a deep navy jacket, short hair, at the assessment desk. */
export const ASSESSOR: Figure = {
  skin: '#b88a68',
  hair: '#241d18',
  hairStyle: 'crop',
  top: '#39434c',
  inner: '#e2dbcc',
  bottom: '#2f363b',
  shoes: '#1d211f',
};

/** A client in a warm stone knit. */
export const CLIENT_WOMAN: Figure = {
  skin: '#d3a583',
  hair: '#4a3527',
  hairStyle: 'long',
  top: '#8d8069',
  bottom: '#4a4842',
  shoes: '#3a352c',
};

/** A client in an olive shirt. */
export const CLIENT_MAN: Figure = {
  skin: '#bd8d6b',
  hair: '#33271f',
  hairStyle: 'crop',
  top: '#6d7460',
  bottom: '#3d4038',
  shoes: '#2c2c26',
};

/** A father in a soft grey knit, for the family room. */
export const FATHER: Figure = {
  skin: '#b98b69',
  hair: '#2a221c',
  hairStyle: 'crop',
  top: '#767a6c',
  bottom: '#43443c',
  shoes: '#2b2a24',
};

/** A mother in a muted sage blouse. */
export const MOTHER: Figure = {
  skin: '#d0a482',
  hair: '#3d2c21',
  hairStyle: 'bob',
  top: '#7f8b78',
  bottom: '#4b4a44',
  shoes: '#3a342c',
};

/** A child in a soft mustard jumper. */
export const CHILD: Figure = {
  skin: '#d9ae8b',
  hair: '#4a3423',
  hairStyle: 'bob',
  top: '#c2a468',
  bottom: '#5d5b50',
  shoes: '#4a4038',
  child: true,
};

/** A second child, in a dusty rose jumper. */
export const CHILD_SISTER: Figure = {
  skin: '#cf9f7c',
  hair: '#3a2a1f',
  hairStyle: 'pony',
  top: '#b58a80',
  bottom: '#565650',
  shoes: '#463b33',
  child: true,
};

/** A group member in a warm grey. */
export const GROUP_MEMBER: Figure = {
  skin: '#c89a76',
  hair: '#33281f',
  hairStyle: 'bob',
  top: '#7a7f72',
  bottom: '#414440',
  shoes: '#2c2f29',
};

/** A second group member, in a stone linen shirt. */
export const GROUP_MEMBER_TWO: Figure = {
  skin: '#b68662',
  hair: '#2c231c',
  hairStyle: 'crop',
  top: '#8a8676',
  bottom: '#3c403c',
  shoes: '#2a2d27',
};

/** A visitor in recovery: a quiet sage jacket. */
export const RECOVERY_VISITOR: Figure = {
  skin: '#c3936f',
  hair: '#31261e',
  hairStyle: 'crop',
  top: '#6f7b68',
  bottom: '#3a3f38',
  shoes: '#2b2b25',
};
