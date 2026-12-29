import { memo, useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { roomsToMount, type ZoneKind } from './clinicWorld';
import type { ClinicPlayer, SeatPhase } from './clinicPlayer';
import type { ClinicAudio } from './clinicAudio';
import { roomSide } from './roomsData';

export interface PlayerStatus {
  roomId: string | null;
  zone: ZoneKind;
  nearDoor: { roomId: string; open: boolean; target: 0 | 1 } | null;
  nearSeatRoomId: string | null;
  seatPhase: SeatPhase;
  seatedRoomId: string | null;
  mounted: string[];
}

/**
 * The first-person rig inside the R3F canvas. It advances the pure player
 * physics, lays the camera at standing eye height with a gentle walk bob,
 * streams nearby room interiors and forwards sound/room transitions.
 */
export const PlayerRig = memo(function PlayerRig({
  player,
  audio,
  profile,
  onRoomChange,
  onStatus,
}: {
  player: ClinicPlayer;
  audio: ClinicAudio;
  profile: 'high' | 'balanced' | 'low';
  onRoomChange: (roomId: string | null) => void;
  onStatus: (status: PlayerStatus) => void;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const lastRoom = useRef<string | null | undefined>(player.roomId);
  const lastStatus = useRef('');

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    camera.near = 0.05;
    camera.far = 90;
    camera.updateProjectionMatrix();
    return () => player.clearInput();
  }, [camera, player]);

  useFrame((state, delta) => {
    player.update(delta);

    const aspect = state.size.width / Math.max(1, state.size.height);
    const fov = aspect < 0.8 ? 66 : aspect < 1.2 ? 62 : aspect < 2 ? 58 : 52;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const cameraGoal = player.cameraPose();
    camera.position.set(cameraGoal.x, cameraGoal.y, cameraGoal.z);
    camera.rotation.set(cameraGoal.pitch, cameraGoal.yaw, 0, 'YXZ');

    const audioEngine = audio;
    for (const event of player.takeEvents()) {
      if (event.type === 'step' && event.surface && event.side) {
        audioEngine.footstep(event.surface, event.side, event.speed ?? 0);
      } else if (event.type === 'door' && event.roomId) {
        audioEngine.door(
          Boolean(event.opening),
          event.distance ?? 1,
          roomSide(event.roomId),
        );
      }
    }
    audioEngine.setAmbience(player.roomId, player.zone);

    if (lastRoom.current !== player.roomId) {
      lastRoom.current = player.roomId;
      onRoomChange(player.roomId);
    }

    const mounted = roomsToMount(player.x, player.z, profile, player.roomId);
    const mountedKey = [...mounted].sort().join(',');
    const near = player.nearDoor;
    const nearSeatRoomId = player.nearSeat?.roomId ?? null;
    const statusKey = `${player.roomId ?? ''}|${player.zone}|${near?.roomId ?? ''}|${near?.open ? 1 : 0}|${near?.target ?? 0}|${nearSeatRoomId ?? ''}|${player.seatPhase}|${player.seatedRoomId ?? ''}|${mountedKey}`;
    if (statusKey !== lastStatus.current) {
      lastStatus.current = statusKey;
      onStatus({
        roomId: player.roomId,
        zone: player.zone,
        nearDoor: near ? { roomId: near.roomId, open: near.open, target: near.target } : null,
        nearSeatRoomId,
        seatPhase: player.seatPhase,
        seatedRoomId: player.seatedRoomId,
        mounted: [...mounted].sort(),
      });
    }
  });

  return null;
});
