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
  const lastZone = useRef(player.zone);
  const lastMountZ = useRef(Number.NaN);
  const lastMountRoom = useRef<string | null | undefined>(undefined);
  const lastMountProfile = useRef('');
  const cachedMounted = useRef<string[]>([]);
  const cachedMountedKey = useRef('');
  const lastStatus = useRef({
    roomId: undefined as string | null | undefined,
    zone: undefined as ZoneKind | undefined,
    nearRoom: undefined as string | null | undefined,
    nearOpen: undefined as boolean | undefined,
    nearTarget: undefined as number | undefined,
    nearSeat: undefined as string | null | undefined,
    seatPhase: undefined as SeatPhase | undefined,
    seatedRoom: undefined as string | null | undefined,
    mountedKey: undefined as string | undefined,
  });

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
    const events = player.takeEvents();
    if (events.length > 0) {
      for (const event of events) {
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
    }

    const roomChanged = lastRoom.current !== player.roomId;
    if (roomChanged) {
      lastRoom.current = player.roomId;
      onRoomChange(player.roomId);
    }
    if (roomChanged || lastZone.current !== player.zone) {
      lastZone.current = player.zone;
      audioEngine.setAmbience(player.roomId, player.zone);
    }

    // Room streaming only changes near slot boundaries or when a room is
    // entered; avoid allocating an array and sorting it every frame.
    let mounted = cachedMounted.current;
    let mountedKey = cachedMountedKey.current;
    if (
      !Number.isFinite(lastMountZ.current) ||
      roomChanged ||
      lastMountRoom.current !== player.roomId ||
      lastMountProfile.current !== profile ||
      Math.abs(player.z - lastMountZ.current) > 0.22
    ) {
      lastMountZ.current = player.z;
      lastMountRoom.current = player.roomId;
      lastMountProfile.current = profile;
      mounted = roomsToMount(player.x, player.z, profile, player.roomId).sort();
      mountedKey = mounted.join(',');
      cachedMounted.current = mounted;
      cachedMountedKey.current = mountedKey;
    }

    const near = player.nearDoor;
    const nearRoom = near?.roomId ?? null;
    const nearOpen = near?.open ?? false;
    const nearTarget = near?.target ?? 0;
    const nearSeatRoomId = player.nearSeat?.roomId ?? null;
    const previous = lastStatus.current;
    if (
      previous.roomId !== player.roomId ||
      previous.zone !== player.zone ||
      previous.nearRoom !== nearRoom ||
      previous.nearOpen !== nearOpen ||
      previous.nearTarget !== nearTarget ||
      previous.nearSeat !== nearSeatRoomId ||
      previous.seatPhase !== player.seatPhase ||
      previous.seatedRoom !== player.seatedRoomId ||
      previous.mountedKey !== mountedKey
    ) {
      previous.roomId = player.roomId;
      previous.zone = player.zone;
      previous.nearRoom = nearRoom;
      previous.nearOpen = nearOpen;
      previous.nearTarget = nearTarget;
      previous.nearSeat = nearSeatRoomId;
      previous.seatPhase = player.seatPhase;
      previous.seatedRoom = player.seatedRoomId;
      previous.mountedKey = mountedKey;
      onStatus({
        roomId: player.roomId,
        zone: player.zone,
        nearDoor: near ? { roomId: near.roomId, open: near.open, target: near.target } : null,
        nearSeatRoomId,
        seatPhase: player.seatPhase,
        seatedRoomId: player.seatedRoomId,
        mounted: [...mounted],
      });
    }
  });

  return null;
});
