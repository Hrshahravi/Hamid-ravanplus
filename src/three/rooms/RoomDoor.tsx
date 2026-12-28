import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bronzeSurface, glassSurface, veneerWall } from './finishes';
import { doorForRoom } from './clinicWorld';
import type { ClinicPlayer } from './clinicPlayer';

/*
 * One physical door: a walnut-framed leaf with a glazed upper panel, brass
 * lever and kick plate, hinged at the corridor wall and swinging into the room.
 * The leaf's geometry is merged into two draw calls per door (timber + brass)
 * plus the glass pane, so eight doors stay affordable on a phone.
 */

let woodGeometry: THREE.BufferGeometry | null = null;
let brassGeometry: THREE.BufferGeometry | null = null;

function translatedBox(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (merged) {
    for (const part of parts) part.dispose();
    return merged;
  }
  return parts[0];
}

function doorWood(): THREE.BufferGeometry {
  if (woodGeometry) return woodGeometry;
  woodGeometry = mergeParts([
    translatedBox(0.06, 2.04, 0.12, 0, 1.03, 0.06),
    translatedBox(0.06, 2.04, 0.12, 0, 1.03, 1.56),
    translatedBox(0.06, 0.12, 1.68, 0, 1.99, 0.84),
    translatedBox(0.06, 0.1, 1.68, 0, 1.06, 0.84),
    translatedBox(0.036, 0.92, 1.44, 0, 0.57, 0.84),
  ]);
  return woodGeometry;
}

function doorBrass(): THREE.BufferGeometry {
  if (brassGeometry) return brassGeometry;
  brassGeometry = mergeParts([
    translatedBox(0.068, 0.18, 1.44, 0, 0.15, 0.84),
    translatedBox(0.14, 0.045, 0.07, 0, 1.05, 1.5),
    translatedBox(0.03, 0.04, 0.22, 0.08, 1.05, 1.42),
    translatedBox(0.03, 0.04, 0.22, -0.08, 1.05, 1.42),
    translatedBox(0.05, 0.12, 0.025, 0.036, 0.34, 0.03),
    translatedBox(0.05, 0.12, 0.025, 0.036, 1.03, 0.03),
    translatedBox(0.05, 0.12, 0.025, 0.036, 1.72, 0.03),
  ]);
  return brassGeometry;
}

export function RoomDoor({ roomId, player }: { roomId: string; player: ClinicPlayer }) {
  const hinge = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Mesh>(null);
  const door = useMemo(() => doorForRoom(player.world, roomId) ?? null, [player, roomId]);
  const wood = useMemo(() => (door ? doorWood() : null), [door]);
  const brass = useMemo(() => (door ? doorBrass() : null), [door]);
  const woodMaterial = useMemo(() => veneerWall(), []);
  const brassMaterial = useMemo(() => bronzeSurface(), []);
  const glassMaterial = useMemo(() => glassSurface(), []);

  useFrame((state) => {
    if (!door) return;
    const runtime = player.doors[roomId];
    const progress = runtime ? runtime.progress : 0;
    if (hinge.current) {
      hinge.current.rotation.y = door.openAngle * progress;
    }
    if (marker.current) {
      const near = player.nearDoor?.roomId === roomId;
      marker.current.visible = near;
      if (near) {
        const pulse = 1 + Math.sin(state.clock.elapsedTime * 4.2) * 0.16;
        marker.current.scale.setScalar(pulse);
      }
    }
  });

  if (!door || !wood || !brass) return null;

  return (
    <group position={[door.wallX, 0, door.hingeZ]}>
      <group ref={hinge}>
        <mesh geometry={wood} material={woodMaterial} castShadow receiveShadow />
        <mesh geometry={brass} material={brassMaterial} castShadow />
        <mesh
          position={[0, 1.53, 0.84]}
          rotation={[0, Math.PI / 2, 0]}
          material={glassMaterial}
          receiveShadow
        >
          <planeGeometry args={[1.44, 0.83]} />
        </mesh>
        {/* The physical tap target: the whole leaf opens the door when near it. */}
        <mesh
          position={[0, 1.04, 0.84]}
          onClick={(event) => {
            event.stopPropagation();
            const delta = (event as unknown as { delta?: number }).delta ?? 0;
            if (delta > 10) return;
            player.toggleDoor(roomId);
          }}
          onPointerOver={() => {
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'auto';
          }}
        >
          <boxGeometry args={[0.14, 2.02, 1.68]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh ref={marker} position={[0.1, 1.25, 1.42]} visible={false}>
          <sphereGeometry args={[0.035, 12, 10]} />
          <meshBasicMaterial color="#ffe2ae" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
