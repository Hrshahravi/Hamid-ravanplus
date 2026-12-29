import { CORRIDOR_HALF, ROOMS, roomCenterZ, roomSide, roomSlot } from './roomsData';

/*
 * The fixed light rig for the active room.
 *
 * Every room shares one set of lights (one ceiling point, two shadow-capable
 * spots and two more soft spots). Entering or leaving a room only moves those
 * lights and changes their intensities, so the shader program never sees a
 * different light count between corridor and room — which is what used to
 * trigger a full material recompile on room entry and exit.
 */

export interface PointLightSpec {
  x: number;
  y: number;
  z: number;
  intensity: number;
  distance: number;
  decay: number;
  color: string;
}

export interface SpotLightSpec {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  intensity: number;
  /** Softer intensity on the balanced profile, where the key shadow is coarser. */
  balancedIntensity?: number;
  angle: number;
  penumbra: number;
  distance: number;
  decay: number;
  color: string;
}

export interface RoomLightRig {
  point: PointLightSpec;
  spots: [SpotLightSpec, SpotLightSpec, SpotLightSpec, SpotLightSpec];
}

function into(roomId: string, distance: number): number {
  return roomSide(roomId) * (CORRIDOR_HALF + distance);
}

function zFor(roomId: string, offset: number): number {
  return roomCenterZ(roomSlot(roomId)) + offset;
}

function roomLight(roomId: string): string {
  return ROOMS.find((room) => room.id === roomId)?.lightHex ?? '#ffe8c2';
}

const emptySpot = (): SpotLightSpec => ({
  x: 0,
  y: 5,
  z: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  intensity: 0,
  angle: 0.5,
  penumbra: 0.9,
  distance: 1,
  decay: 1,
  color: '#000000',
});

function keySpot(
  atX: number,
  atZ: number,
  intensity: number,
  angle: number,
  distance: number,
  color: string,
): SpotLightSpec {
  return {
    x: atX,
    y: 2.96,
    z: atZ,
    tx: atX,
    ty: 0.72,
    tz: atZ,
    intensity,
    angle,
    penumbra: 0.92,
    distance,
    decay: 1.6,
    color,
  };
}

function daylightSpot(roomId: string): SpotLightSpec {
  const zc = zFor(roomId, 0);
  return {
    x: into(roomId, 7.72),
    y: 2.42,
    z: zc,
    tx: into(roomId, 1.6),
    ty: 0.9,
    tz: zc,
    intensity: 18,
    balancedIntensity: 14,
    angle: 1.08,
    penumbra: 0.98,
    distance: 17,
    decay: 1.45,
    color: '#fff3dc',
  };
}

function pointFor(roomId: string): PointLightSpec {
  const zc = zFor(roomId, 0);
  return {
    x: into(roomId, 4.4),
    y: 2.88,
    z: zc,
    intensity: 6.5,
    distance: 13,
    decay: 1.8,
    color: roomLight(roomId),
  };
}

function nonChildRig(
  roomId: string,
  atX: number,
  atZ: number,
  intensity: number,
  angle: number,
  distance: number,
  color = roomLight(roomId),
): RoomLightRig {
  return {
    point: pointFor(roomId),
    spots: [
      keySpot(atX, atZ, intensity, angle, distance, color),
      daylightSpot(roomId),
      emptySpot(),
      emptySpot(),
    ],
  };
}

function childRig(): RoomLightRig {
  const id = 'child-adolescent';
  const zc = zFor(id, 0);
  return {
    point: pointFor(id),
    spots: [
      // The psychologist's desk.
      keySpot(into(id, 6.2), zc + 0.05, 10, 0.66, 9, '#fff0d8'),
      // Then the window sun, the bright key through the outer window.
      {
        x: into(id, 7.75),
        y: 2.35,
        z: zc,
        tx: into(id, 2.2),
        ty: 0.85,
        tz: zc,
        intensity: 18,
        angle: 1.02,
        penumbra: 0.96,
        distance: 17,
        decay: 1.4,
        color: '#fff3da',
      },
      // Play corner and adolescent lounge.
      keySpot(into(id, 3.6), zc + 0.75, 8, 0.8, 8, roomLight(id)),
      keySpot(into(id, 6.6), zc - 3.75, 7, 0.8, 9, roomLight(id)),
    ],
  };
}

export const ROOM_LIGHT_RIGS: Record<string, RoomLightRig> = {
  'child-adolescent': childRig(),
  'clinical-psychology': nonChildRig(
    'clinical-psychology',
    into('clinical-psychology', 6.4),
    zFor('clinical-psychology', -0.4),
    11,
    0.62,
    9,
  ),
  'individual-therapy': nonChildRig(
    'individual-therapy',
    into('individual-therapy', 6.3),
    zFor('individual-therapy', -0.2),
    11,
    0.62,
    9,
  ),
  'couples-family': nonChildRig(
    'couples-family',
    into('couples-family', 4.9),
    zFor('couples-family', -0.4),
    9,
    0.8,
    10,
  ),
  'sex-therapy': nonChildRig(
    'sex-therapy',
    into('sex-therapy', 4.6),
    zFor('sex-therapy', 0),
    6,
    0.66,
    8,
    '#f6ecd6',
  ),
  'anxiety-stress': nonChildRig(
    'anxiety-stress',
    into('anxiety-stress', 4.8),
    zFor('anxiety-stress', -0.3),
    12,
    0.9,
    11,
  ),
  'trauma-grief': nonChildRig(
    'trauma-grief',
    into('trauma-grief', 4.6),
    zFor('trauma-grief', -0.4),
    7,
    0.75,
    9,
  ),
  addiction: nonChildRig(
    'addiction',
    into('addiction', 4.7),
    zFor('addiction', -0.6),
    8,
    0.7,
    8,
  ),
};

export function roomLightRig(roomId: string | null): RoomLightRig | null {
  if (!roomId) return null;
  return ROOM_LIGHT_RIGS[roomId] ?? null;
}
