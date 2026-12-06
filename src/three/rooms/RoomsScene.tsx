import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { LocaleCode } from '../../types/mindsync';
import { QualityProfile } from '../quality';
import { ROOMS, RoomDefinition, roomPosition } from './roomsData';

interface RoomsSceneProps {
  lang: LocaleCode;
  profile: Exclude<QualityProfile, 'accessible'>;
  activeRoomId: string | null;
  onSelect: (id: string | null) => void;
}

/** A few real primitives per room type, so each room reads as itself. */
function Furniture({ room }: { room: RoomDefinition }) {
  const accent = room.accentHex;
  const material = <meshStandardMaterial color={accent} roughness={0.45} metalness={0.25} />;

  switch (room.furniture) {
    case 'reception':
      return (
        <group>
          <mesh position={[0, 0.55, -2]}>
            <boxGeometry args={[4.6, 1.1, 0.8]} />
            {material}
          </mesh>
          {[-1.6, 0, 1.6].map((x) => (
            <mesh key={x} position={[x, 0.25, -1.2]}>
              <cylinderGeometry args={[0.3, 0.3, 0.5, 16]} />
              <meshStandardMaterial color="#243832" roughness={0.9} />
            </mesh>
          ))}
        </group>
      );
    case 'pair-chairs':
      return (
        <group>
          {[-1.1, 1.1].map((x) => (
            <mesh key={x} position={[x, 0.45, -1.4]}>
              <boxGeometry args={[0.9, 0.9, 0.9]} />
              <meshStandardMaterial color="#2a3b38" roughness={0.85} />
            </mesh>
          ))}
          <mesh position={[0, 0.3, -0.1]}>
            <cylinderGeometry args={[0.45, 0.35, 0.6, 24]} />
            {material}
          </mesh>
        </group>
      );
    case 'circle-chairs':
      return (
        <group>
          {ROOMS.slice(0, 7).map((_, index) => {
            const angle = (index / 7) * Math.PI * 2;
            return (
              <mesh
                key={index}
                position={[Math.cos(angle) * 2.4, 0.45, -1.8 + Math.sin(angle) * 2.4]}
              >
                <boxGeometry args={[0.7, 0.9, 0.7]} />
                <meshStandardMaterial color="#2a3b38" roughness={0.85} />
              </mesh>
            );
          })}
          <mesh position={[0, 0.05, -1.8]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.3, 40]} />
            {material}
          </mesh>
        </group>
      );
    case 'cushion':
      return (
        <group>
          {[-1.4, 0, 1.4].map((x, index) => (
            <mesh key={x} position={[x, 0.16, -1.6 - index * 0.4]}>
              <cylinderGeometry args={[0.62, 0.66, 0.24, 32]} />
              <meshStandardMaterial color={accent} roughness={0.95} />
            </mesh>
          ))}
        </group>
      );
    case 'assessment-desk':
      return (
        <group>
          <mesh position={[0, 0.45, -1.8]}>
            <boxGeometry args={[3.2, 0.9, 0.8]} />
            {material}
          </mesh>
          <mesh position={[0, 1.35, -2.6]}>
            <planeGeometry args={[1.6, 0.9]} />
            <meshStandardMaterial color="#8fd0c8" emissive="#2f6f66" emissiveIntensity={0.5} />
          </mesh>
        </group>
      );
    case 'shelves':
      return (
        <group>
          {[-1.5, 0, 1.5].map((x) => (
            <mesh key={x} position={[x, 1.3, -2.6]}>
              <boxGeometry args={[1.1, 2.4, 0.4]} />
              <meshStandardMaterial color="#3a3026" roughness={0.9} />
            </mesh>
          ))}
        </group>
      );
    case 'assistant':
      return (
        <mesh position={[0, 1.5, -1.8]}>
          <sphereGeometry args={[0.75, 40, 40]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={0.9}
            roughness={0.2}
            metalness={0.1}
          />
        </mesh>
      );
    case 'garden':
      return (
        <group>
          {[-2.2, -0.7, 0.9, 2.3].map((x, index) => (
            <group key={x} position={[x, 0, -2.2 - (index % 2) * 1.3]}>
              <mesh position={[0, 0.9, 0]}>
                <cylinderGeometry args={[0.16, 0.24, 1.8, 12]} />
                <meshStandardMaterial color="#3d3226" roughness={0.9} />
              </mesh>
              <mesh position={[0, 2.1, 0]}>
                <sphereGeometry args={[0.85, 20, 20]} />
                <meshStandardMaterial color={accent} roughness={0.8} />
              </mesh>
            </group>
          ))}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -1.2]}>
            <circleGeometry args={[1.1, 40]} />
            <meshStandardMaterial color="#2f6f7a" roughness={0.15} metalness={0.6} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

function RoomInterior({ room }: { room: RoomDefinition }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.6, 48]} />
        <meshStandardMaterial color="#101a16" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[0, 2.1, -5.2]}>
        <boxGeometry args={[10.4, 4.2, 0.2]} />
        <meshStandardMaterial color={room.accentHex} roughness={0.85} transparent opacity={0.22} />
      </mesh>
      <Furniture room={room} />
      <ambientLight intensity={0.5} color={room.accentHex} />
      <pointLight position={[0, 3.2, 1.2]} intensity={16} distance={16} color={room.accentHex} />
    </group>
  );
}

/** Atrium: the eight doorways around a shared floor. */
function Atrium({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[13, 64]} />
        <meshStandardMaterial color="#0b1512" roughness={0.35} metalness={0.5} />
      </mesh>
      {ROOMS.map((room) => {
        const { x, z } = roomPosition(room.angleDeg);
        const rotation = (-room.angleDeg * Math.PI) / 180;
        return (
          <group key={room.id} position={[x, 0, z]} rotation={[0, rotation, 0]}>
            <mesh
              position={[0, 1.8, 0]}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(room.id);
              }}
            >
              <boxGeometry args={[3.2, 3.6, 0.4]} />
              <meshStandardMaterial color="#12211d" roughness={0.85} />
            </mesh>
            <mesh position={[0, 1.1, 0.22]} raycast={() => null}>
              <planeGeometry args={[1.2, 2.2]} />
              <meshStandardMaterial
                color={room.accentHex}
                emissive={room.accentHex}
                emissiveIntensity={0.5}
              />
            </mesh>
          </group>
        );
      })}
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 9, 4]} intensity={1.1} color="#f3e3c8" castShadow />
    </group>
  );
}

function CinematicCamera({ active }: { active: boolean }) {
  const { camera } = useThree();
  const focus = useRef(new THREE.Vector3(0, 1.6, 0));

  useFrame((state, delta) => {
    if (active) {
      // Entering a room: stand in front of the desk at eye height, not behind a
      // wall and not far away, so the room is visible the moment it opens.
      const x = THREE.MathUtils.damp(camera.position.x, 0, 6, delta);
      const y = THREE.MathUtils.damp(camera.position.y, 1.75, 6, delta);
      const z = THREE.MathUtils.damp(camera.position.z, 4.2, 6, delta);
      camera.position.set(x, y, z);
      camera.lookAt(0, 1.15, -2.4);
      return;
    }
    const target = new THREE.Vector3(Math.sin(state.clock.elapsedTime * 0.06) * 3, 9, 16);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, target.x, 1.8, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, target.y, 1.8, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, target.z, 1.8, delta);
    focus.current.set(0, 0.6, 0);
    camera.lookAt(focus.current);
  });

  // The room must be lit even if its own furniture carries no lights.
  if (!active) return null;
  return (
    <>
      <ambientLight intensity={0.9} color="#f7ead4" />
      <pointLight position={[0, 2.8, 1.6]} intensity={28} distance={18} color="#ffe9c7" />
      <spotLight
        position={[0, 4.6, 2.8]}
        angle={0.85}
        penumbra={0.85}
        intensity={40}
        distance={26}
        color="#fdf3e0"
      />
    </>
  );
}

export default function RoomsScene({ lang, profile, activeRoomId, onSelect }: RoomsSceneProps) {
  const activeRoom = activeRoomId ? ROOMS.find((room) => room.id === activeRoomId) : null;
  const accent = activeRoom?.accentHex ?? '#f2c14e';
  const title = activeRoom ? (lang === 'fa' ? activeRoom.nameFa : activeRoom.nameEn) : '';

  return (
    <div className="relative h-[62vh] min-h-[380px] w-full overflow-hidden rounded-[28px]">
      <Canvas
        shadows
        dpr={profile === 'high' ? 1.6 : 1.1}
        camera={{ position: [0, 9, 16], fov: 46, near: 0.1, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => onSelect(null)}
      >
        <fog attach="fog" args={['#06100f', 18, 42]} />
        <color attach="background" args={['#06100f']} />
        {activeRoom ? <RoomInterior room={activeRoom} /> : <Atrium onSelect={onSelect} />}
        <CinematicCamera active={Boolean(activeRoom)} />
      </Canvas>

      {activeRoom && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#06100f]/80 px-4 py-3 backdrop-blur-xl">
          <div className="pointer-events-auto space-y-0.5">
            <p className="font-display text-sm font-semibold text-slate-50">{title}</p>
            <p className="text-xs text-[var(--text-muted-warm)]">
              {lang === 'fa' ? activeRoom.purposeFa : activeRoom.purposeEn}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label={lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the atrium'}
            className="pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10"
            style={{ borderColor: accent }}
          >
            {lang === 'fa' ? 'بازگشت به راهرو' : 'Back to the atrium'}
          </button>
        </div>
      )}
    </div>
  );
}
