import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { LocaleCode } from '../../types/mindsync';
import { QualityProfile } from '../quality';
import { ROOMS, RoomDefinition } from './roomsData';

type View = { kind: 'lobby' } | { kind: 'corridor'; slot: number } | { kind: 'room'; id: string };

const SLOT_Z = [-9, -3, 3, 9];

function layoutOf(id: string): { side: number; z: number } {
  const index = ROOMS.findIndex((room) => room.id === id);
  const safe = index < 0 ? 0 : index;
  return { side: safe < 4 ? -1 : 1, z: SLOT_Z[safe % 4] };
}

/** The clinic shell: lobby, central corridor and the eight rooms on both sides. */
function ClinicShell() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[22, 44]} />
        <meshStandardMaterial color="#111a16" roughness={0.35} metalness={0.45} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 3.1, 0]}>
        <planeGeometry args={[22, 44]} />
        <meshStandardMaterial color="#cbbfa6" roughness={0.9} />
      </mesh>
      {[-3.1, 3.1].map((x) => (
        <mesh key={x} position={[x, 1.55, 0]} receiveShadow>
          <boxGeometry args={[0.24, 3.1, 40]} />
          <meshStandardMaterial color="#20302a" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.55, 19]} receiveShadow>
        <boxGeometry args={[22, 3.1, 0.26]} />
        <meshStandardMaterial color="#20302a" roughness={0.8} />
      </mesh>
      {[-2.2, 0, 2.2].map((x) => (
        <group key={x} position={[x, 0, 15.6]}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[1.4, 0.7, 0.7]} />
            <meshStandardMaterial color="#3b4a3f" roughness={0.75} />
          </mesh>
          <mesh position={[0, 1.4, 0]}>
            <sphereGeometry args={[0.26, 20, 20]} />
            <meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Furniture({ room }: { room: RoomDefinition }) {
  const accent = room.accentHex;
  const wood = <meshStandardMaterial color="#4a3a2a" roughness={0.85} />;
  switch (room.furniture) {
    case 'pair-chairs':
      return (
        <group>
          {[-0.85, 0.85].map((z) => (
            <mesh key={z} position={[0, 0.44, z]}>
              <boxGeometry args={[0.85, 0.85, 0.85]} />
              <meshStandardMaterial color="#2f413a" roughness={0.8} />
            </mesh>
          ))}
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.42, 0.34, 0.58, 20]} />
            {wood}
          </mesh>
        </group>
      );
    case 'circle-chairs':
      return (
        <group>
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const angle = (index / 6) * Math.PI * 2;
            return (
              <mesh key={index} position={[Math.cos(angle) * 1.5, 0.44, Math.sin(angle) * 1.5]}>
                <boxGeometry args={[0.62, 0.85, 0.62]} />
                <meshStandardMaterial color="#2f413a" roughness={0.8} />
              </mesh>
            );
          })}
        </group>
      );
    case 'cushion':
      return (
        <group>
          {[[-1.1, -0.7], [0.2, -1.1], [1.2, 0.2]].map(([x, z]) => (
            <mesh key={`${x}-${z}`} position={[x, 0.14, z]}>
              <cylinderGeometry args={[0.55, 0.58, 0.22, 28]} />
              <meshStandardMaterial color={accent} roughness={0.95} />
            </mesh>
          ))}
          {[[-0.6, 1.2]].map(([x, z]) => (
            <group key={`${x}-${z}`} position={[x, 0, z]}>
              <mesh position={[0, 0.5, 0]}>
                <cylinderGeometry args={[0.12, 0.16, 1, 12]} />
                {wood}
              </mesh>
              <mesh position={[0, 1.35, 0]}>
                <sphereGeometry args={[0.55, 18, 18]} />
                <meshStandardMaterial color="#5f8f62" roughness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      );
    case 'assessment-desk':
      return (
        <group>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[2.2, 0.9, 0.9]} />
            {wood}
          </mesh>
          <mesh position={[0, 1.3, -0.6]}>
            <planeGeometry args={[1.5, 0.85]} />
            <meshStandardMaterial color="#8fd0c8" emissive="#2f6f66" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0, 0.44, 1]}>
            <boxGeometry args={[0.6, 0.85, 0.6]} />
            <meshStandardMaterial color="#2f413a" roughness={0.8} />
          </mesh>
        </group>
      );
    case 'shelves':
      return (
        <group>
          {[-0.9, 0.9].map((x) => (
            <mesh key={x} position={[x, 1.1, -0.4]}>
              <boxGeometry args={[0.45, 2.2, 1.6]} />
              {wood}
            </mesh>
          ))}
          <mesh position={[0, 0.45, 0.6]}>
            <boxGeometry args={[0.9, 0.9, 0.9]} />
            <meshStandardMaterial color="#2f413a" roughness={0.8} />
          </mesh>
        </group>
      );
    case 'reception':
      return (
        <group>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[2.4, 1.1, 0.75]} />
            {wood}
          </mesh>
          {[-1, 1].map((z) => (
            <mesh key={z} position={[0, 0.44, z]}>
              <boxGeometry args={[0.7, 0.85, 0.7]} />
              <meshStandardMaterial color="#2f413a" roughness={0.8} />
            </mesh>
          ))}
        </group>
      );
    case 'assistant':
      return (
        <mesh position={[0, 1.4, 0]}>
          <sphereGeometry args={[0.6, 32, 32]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.1} roughness={0.2} />
        </mesh>
      );
    default:
      return (
        <group>
          {[-1, 1].map((z) => (
            <mesh key={z} position={[0, 0.45, z]}>
              <boxGeometry args={[1.6, 0.9, 0.9]} />
              <meshStandardMaterial color="#2f413a" roughness={0.8} />
            </mesh>
          ))}
        </group>
      );
  }
}

/** One room: floor, back wall, a doorway and a glass window onto the corridor. */
function Room({ room, active, side, z, onEnter }: {
  room: RoomDefinition;
  active: boolean;
  side: number;
  z: number;
  onEnter: () => void;
}) {
  const front = side * 3.1;
  return (
    <group position={[side * 6.2, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.2, 5.4]} />
        <meshStandardMaterial color="#16211c" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[-side * 3.1, 1.55, 0]} receiveShadow>
        <boxGeometry args={[0.24, 3.1, 5.4]} />
        <meshStandardMaterial color={room.accentHex} roughness={0.85} transparent opacity={0.35} />
      </mesh>
      {[-2.2, 2.2].map((zz) => (
        <mesh key={zz} position={[side * 2.1, 1.55, zz]} receiveShadow>
          <boxGeometry args={[1.9, 3.1, 0.2]} />
          <meshStandardMaterial color="#20302a" roughness={0.85} />
        </mesh>
      ))}
      {/* Glass window: the corridor sees straight into the room. */}
      <mesh position={[side * 2.86, 1.6, 0]} rotation={[0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
        <planeGeometry args={[2.6, 2.1]} />
        <meshPhysicalMaterial
          color="#cfe6ff"
          transparent
          opacity={0.18}
          roughness={0.05}
          metalness={0.1}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        position={[side * 2.84, 0.55, 0]}
        rotation={[0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onEnter();
        }}
      >
        <planeGeometry args={[1, 2.1]} />
        <meshStandardMaterial
          color={room.accentHex}
          emissive={room.accentHex}
          emissiveIntensity={active ? 1 : 0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      <pointLight position={[0, 2.5, 0]} intensity={active ? 26 : 12} distance={9} color={room.accentHex} />
      <group rotation={[0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]} position={[0, 0, -0.4]}>
        <Furniture room={room} />
      </group>
      <mesh position={[side * 2.8, 1.2, 2.4]} raycast={() => null}>
        <planeGeometry args={[0.8, 0.4]} />
        <meshStandardMaterial color={room.accentHex} emissive={room.accentHex} emissiveIntensity={0.8} />
      </mesh>
      <mesh position={[front * 0, 2.1, 2.9]} visible={false} />
    </group>
  );
}

function ClinicCamera({ view }: { view: View }) {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.4, 0));

  useFrame((_, delta) => {
    let position = new THREE.Vector3(0, 2.4, 16);
    let target = new THREE.Vector3(0, 1.4, 0);
    if (view.kind === 'corridor') {
      position = new THREE.Vector3(0, 1.7, SLOT_Z[view.slot] + 2.6);
      target = new THREE.Vector3(0, 1.5, SLOT_Z[view.slot] - 4);
    } else if (view.kind === 'room') {
      const { side, z } = layoutOf(view.id);
      position = new THREE.Vector3(side * 4.6, 1.7, z + 1.3);
      target = new THREE.Vector3(side * 7.6, 1.15, z - 0.4);
    }
    camera.position.x = THREE.MathUtils.damp(camera.position.x, position.x, 3.4, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, position.y, 3.4, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, position.z, 3.4, delta);
    look.current.lerp(target, 1 - Math.exp(-3.4 * delta));
    camera.lookAt(look.current);
  });

  return null;
}

export default function RoomsScene({ lang, profile, activeRoomId, onSelect, onFailure }: {
  lang: LocaleCode;
  profile: Exclude<QualityProfile, 'accessible'>;
  activeRoomId: string | null;
  onSelect: (id: string | null) => void;
  onFailure?: () => void;
}) {
  const [slot, setSlot] = useState(0);
  const activeRoom = activeRoomId ? ROOMS.find((room) => room.id === activeRoomId) ?? null : null;
  const view: View = activeRoom
    ? { kind: 'room', id: activeRoom.id }
    : { kind: 'corridor', slot };
  const title = activeRoom ? (lang === 'fa' ? activeRoom.nameFa : activeRoom.nameEn) : '';
  const purpose = activeRoom ? (lang === 'fa' ? activeRoom.purposeFa : activeRoom.purposeEn) : '';

  return (
    <div className="space-y-3" data-testid="clinic-scene">
      <div className="relative h-[58vh] min-h-[360px] w-full overflow-hidden rounded-[28px] border border-white/10">
        <Canvas
          shadows
          dpr={profile === 'high' ? 1.6 : 1.1}
          camera={{ position: [0, 2.4, 16], fov: 50, near: 0.1, far: 80 }}
          gl={{ antialias: true, powerPreference: profile === 'high' ? 'high-performance' : 'default' }}
          onPointerMissed={() => onSelect(null)}
          onCreated={({ gl }) => {
            // A phone can lose the WebGL context under memory pressure; tell the
            // page instead of leaving a black canvas behind.
            gl.domElement.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              onFailure?.();
            });
          }}
        >
          <color attach="background" args={['#08110f']} />
          <fog attach="fog" args={['#08110f', 30, 60]} />
          <ambientLight intensity={0.75} color="#f4ead8" />
          <directionalLight position={[6, 12, 8]} intensity={1.15} color="#fff1d8" castShadow />
          <ClinicShell />
          {ROOMS.map((room) => {
            const { side, z } = layoutOf(room.id);
            return (
              <Room
                key={room.id}
                room={room}
                side={side}
                z={z}
                active={room.id === activeRoomId}
                onEnter={() => onSelect(room.id)}
              />
            );
          })}
          <ClinicCamera view={view} />
        </Canvas>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#07100f]/80 px-3 py-2 backdrop-blur-xl">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setSlot((prev) => (prev + 3) % 4);
              }}
              data-testid="corridor-prev"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-3 text-sm text-slate-100"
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
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-3 text-sm text-slate-100"
            >
              {lang === 'fa' ? 'بعدی' : 'Next'}
            </button>
          </div>
          <p className="pointer-events-auto text-xs text-[var(--text-muted-warm)]">
            {activeRoom
              ? `${title} · ${purpose}`
              : lang === 'fa'
                ? `راهرو · ایستگاه ${slot + 1} از ۴`
                : `Corridor · stop ${slot + 1} of 4`}
          </p>
          {activeRoom && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              data-testid="rooms-back"
              className="pointer-events-auto inline-flex min-h-[44px] items-center rounded-xl border border-white/20 px-3 text-sm text-slate-100"
            >
              {lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the corridor'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
