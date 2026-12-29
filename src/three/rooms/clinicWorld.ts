import {
  CLINIC_FAR,
  CLINIC_NEAR,
  CORRIDOR_HALF,
  OUTER_X,
  ROOMS,
  ROOMS_NEAR,
  ROOM_DEPTH,
  roomCenterZ,
  roomSide,
  roomSlot,
} from './roomsData';
import { VISITOR_COLLIDER_RADIUS, VISITOR_SEATS } from './visitorSeats';

/*
 * The geometry of the walkable clinic.
 *
 * The building already exists in RoomsScene: a lobby on the near end, a
 * forty-two metre corridor and four rooms on each side. This module describes
 * the same building as plain numbers so movement, collision, door proximity,
 * room detection and the automated tests all agree with what is drawn.
 */

export const FLOOR_Y = 0.028;
export const EYE_HEIGHT = 1.62;
export const PLAYER_RADIUS = 0.3;
export const INTERACT_RADIUS = 2.45;
export const DOOR_HALF = 0.85;
export const DOOR_GAP_HALF = 0.9;
export const DOOR_PASS_PROGRESS = 0.78;
export const DOOR_OPEN_ANGLE = 1.44;
export const DOOR_HINGE_OFFSET = DOOR_HALF;
export const WALK_SPEED_DEFAULT = 2.25;
export const WALK_SPEED_MIN = 1.25;
export const WALK_SPEED_MAX = 3.4;
export const PITCH_LIMIT = 1.05;
export const STEP_LENGTH = 0.72;

export type ZoneKind = 'lobby' | 'corridor' | 'room';
export type SurfaceKind = 'wood' | 'stone' | 'rug';

export interface BoxCollider {
  kind: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface CircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  r: number;
  tag?: string;
}

export type Collider = BoxCollider | CircleCollider;

export interface DoorInfo {
  roomId: string;
  side: -1 | 1;
  slot: number;
  wallX: number;
  doorZ: number;
  hingeX: number;
  hingeZ: number;
  openAngle: number;
}

export interface ClinicWorld {
  staticColliders: Collider[];
  doors: DoorInfo[];
  /** Static colliders bucketed by world cell so a step only tests what is near. */
  grid: ColliderGrid;
}

export interface ColliderGrid {
  size: number;
  cells: Map<number, Collider[]>;
}

export interface DoorRuntime {
  progress: number;
  target: 0 | 1;
  quietFor: number;
}

export type DoorStates = Record<string, DoorRuntime>;

export interface ClinicPose {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

function addBox(
  list: Collider[],
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  tag?: string,
): void {
  list.push({
    kind: 'box',
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    tag,
  });
}

function addCircle(list: Collider[], x: number, z: number, r: number, tag?: string): void {
  list.push({ kind: 'circle', x, z, r, tag });
}

/** Absolute world x for a distance measured into a room from the corridor wall. */
export function into(roomId: string, distance: number): number {
  return roomSide(roomId) * (CORRIDOR_HALF + distance);
}

/** Absolute world z for a room's own furniture offset. */
export function zOff(roomId: string, offset: number): number {
  return roomCenterZ(roomSlot(roomId)) + offset;
}

function doorZFor(roomId: string): number {
  return roomCenterZ(roomSlot(roomId)) + 2.2;
}

function buildRoomColliders(list: Collider[]): void {
  /* ---------------------------------------------------------- child room */
  {
    const id = 'child-adolescent';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    addBox(list, x(3.6), z(-4.0), 0.8, 0.25, `${id}-toyshelf`);
    addBox(list, x(1.4), z(-4.0), 0.75, 0.22, `${id}-shelf-a`);
    addBox(list, x(4.9), z(-1.15), 0.35, 0.8, `${id}-assess-desk`);
    addBox(list, x(6.6), z(-3.75), 1.15, 0.5, `${id}-sofa`);
    addBox(list, x(6.6), z(-2.45), 0.6, 0.35, `${id}-coffee-table`);
    addBox(list, x(6.2), z(0.05), 0.4, 0.95, `${id}-desk`);
    addBox(list, x(3.0), z(4.06), 1.0, 0.22, `${id}-shelf-b`);
    addCircle(list, x(4.5), z(1.15), 0.62, `${id}-dollhouse`);
    addCircle(list, x(2.9), z(0.05), 0.35, `${id}-blocks`);
    addCircle(list, x(3.4), z(0.95), 0.3, `${id}-child-chair`);
    addCircle(list, x(2.5), z(1.5), 0.38, `${id}-play-cushion`);
    addCircle(list, x(4.3), z(-0.15), 0.42, `${id}-round-table`);
    addCircle(list, x(3.9), z(-1.15), 0.3, `${id}-assess-chair-a`);
    addCircle(list, x(5.9), z(-1.15), 0.34, `${id}-assess-chair-b`);
    addCircle(list, x(1.4), z(-0.55), 0.38, `${id}-easel`);
    addCircle(list, x(5.5), z(-1.55), 0.58, `${id}-lounge-chair-a`);
    addCircle(list, x(7.5), z(-1.55), 0.58, `${id}-lounge-chair-b`);
    addCircle(list, x(7.6), z(-3.9), 0.32, `${id}-side-table`);
    addCircle(list, x(4.9), z(-3.9), 0.4, `${id}-plant-lounge`);
    addCircle(list, x(4.9), z(-2.6), 0.38, `${id}-planter-lounge`);
    addCircle(list, x(7.2), z(0.05), 0.4, `${id}-task-chair`);
    addCircle(list, x(7.6), z(1.9), 0.4, `${id}-plant-desk`);
    addCircle(list, x(1.4), z(3.6), 0.34, `${id}-planter-entry`);
    const seat = VISITOR_SEATS[id];
    addCircle(list, seat.x, seat.z, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
  }

  /* ------------------------------------------------------- assessment room */
  {
    const id = 'clinical-psychology';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    addBox(list, x(6.4), z(-0.4), 0.475, 1.2, `${id}-desk`);
    addBox(list, x(7.3), z(3.2), 0.26, 0.9, `${id}-display-shelf`);
    addBox(list, x(4.4), z(4.06), 0.95, 0.22, `${id}-shelf`);
    addCircle(list, x(7.2), z(-0.4), 0.42, `${id}-task-chair`);
    {
      const seat = VISITOR_SEATS[id];
      addCircle(list, seat.x, seat.z, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    }
    addCircle(list, x(7.2), z(-2.8), 0.22, `${id}-sculpture`);
    addCircle(list, x(7.35), z(-3.55), 0.34, `${id}-plant-window`);
    addCircle(list, x(2.5), z(3.6), 0.35, `${id}-plant`);
    addCircle(list, x(3.6), z(2.4), 0.3, `${id}-stool`);
  }

  /* -------------------------------------------------- individual therapy */
  {
    const id = 'individual-therapy';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    addBox(list, x(6.3), z(-0.2), 0.475, 1.15, `${id}-desk`);
    addBox(list, x(6.8), z(-3.92), 0.95, 0.26, `${id}-console`);
    addBox(list, x(4.4), z(4.06), 1.1, 0.22, `${id}-shelf`);
    addCircle(list, x(7.1), z(-0.2), 0.42, `${id}-task-chair`);
    {
      const seat = VISITOR_SEATS[id];
      addCircle(list, seat.x, seat.z, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    }
    addCircle(list, x(2.5), z(3.5), 0.4, `${id}-plant`);
    addCircle(list, x(5.3), z(3.0), 0.32, `${id}-side-table`);
    addCircle(list, x(7.35), z(-3.08), 0.22, `${id}-floor-lantern`);
  }

  /* ------------------------------------------------------- couples & family */
  {
    const id = 'couples-family';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    const centre = [x(4.9), z(-0.4)] as const;
    addBox(list, centre[0], z(-3.0), 1.15, 0.5, `${id}-sofa`);
    addBox(list, x(7.3), z(-3.2), 0.26, 0.95, `${id}-console`);
    addBox(list, centre[0], centre[1] + 0.35, 0.85, 0.475, `${id}-coffee-table`);
    addBox(list, x(2.3), z(1.4), 0.32, 0.32, `${id}-side-table`);
    addCircle(list, centre[0] - 2.0, centre[1] + 1.5, 0.58, `${id}-armchair-a`);
    addCircle(list, centre[0] + 2.0, centre[1] + 1.5, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    addBox(list, x(7.76), centre[1] + 3.85, 0.16, 0.5, `${id}-mirror`);
    addCircle(list, x(7.35), z(-2.4), 0.32, `${id}-plant-window`);
    addCircle(list, x(6.6), z(2.6), 0.28, `${id}-floor-lamp`);
    addCircle(list, x(2.4), z(3.6), 0.4, `${id}-plant`);
  }

  /* ------------------------------------------------------ meditation room */
  {
    const id = 'sex-therapy';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    const centre = [x(4.6), z(0)] as const;
    addCircle(list, centre[0] - 1.35, z(-1.2), 0.42, `${id}-cushion-a`);
    addCircle(list, centre[0] - 1.35, z(1.0), 0.45, `${id}-cushion-b`);
    addCircle(list, centre[0], z(-0.1), 0.42, `${id}-stone-table`);
    {
      const seat = VISITOR_SEATS[id];
      addCircle(list, seat.x, seat.z, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    }
    addCircle(list, x(7.0), z(1.45), 0.48, `${id}-sand-garden`);
    addCircle(list, centre[0] + 0.75, z(-1.75), 0.4, `${id}-cushion-c`);
    addCircle(list, x(7.4), z(-2.95), 0.22, `${id}-floor-lantern`);
    addCircle(list, x(7.2), z(3.2), 0.4, `${id}-plant`);
    addCircle(list, x(2.5), z(3.4), 0.34, `${id}-planter`);
    addCircle(list, x(6.8), z(-3.3), 0.28, `${id}-floor-lamp`);
  }

  /* ------------------------------------------------------------ group room */
  {
    const id = 'anxiety-stress';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    const centre = [x(4.8), z(-0.3)] as const;
    for (let index = 0; index < 9; index += 1) {
      const angle = (index / 9) * Math.PI * 2;
      const isVisitor = index === 4;
      addCircle(
        list,
        centre[0] + Math.cos(angle) * 2.0,
        centre[1] + Math.sin(angle) * 2.0,
        isVisitor ? VISITOR_COLLIDER_RADIUS : 0.36,
        `${id}-${isVisitor ? 'visitor-chair' : `chair-${index}`}`,
      );
    }
    addBox(list, x(7.3), z(3.7), 0.26, 0.9, `${id}-console`);
    addBox(list, x(3.2), z(4.04), 0.5, 0.14, `${id}-mirror`);
    addCircle(list, x(7.3), z(-3.55), 0.34, `${id}-plant-window`);
    addCircle(list, x(2.4), z(3.9), 0.34, `${id}-plant-a`);
    addCircle(list, x(2.4), z(-3.9), 0.34, `${id}-plant-b`);
  }

  /* ----------------------------------------------------------- trauma room */
  {
    const id = 'trauma-grief';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    const centre = [x(4.6), z(-0.4)] as const;
    addBox(list, centre[0], z(-3.0), 1.05, 0.5, `${id}-sofa`);
    addBox(list, x(7.3), z(3.6), 0.26, 0.8, `${id}-console`);
    addBox(list, centre[0], centre[1] + 0.3, 0.7, 0.4, `${id}-coffee-table`);
    addCircle(list, centre[0] - 1.7, centre[1] + 1.4, VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    addCircle(list, centre[0] + 1.7, centre[1] + 1.4, 0.6, `${id}-armchair-b`);
    addCircle(list, centre[0] + 2.7, centre[1] + 2.4, 0.4, `${id}-cushion`);
    addCircle(list, centre[0] - 1.2, centre[1] + 2.2, 0.42, `${id}-cushion-b`);
    addBox(list, x(2.6), z(4.02), 0.8, 0.2, `${id}-shelf`);
    addCircle(list, x(6.2), z(2.3), 0.28, `${id}-side-table`);
    addCircle(list, x(7.3), z(-3.55), 0.34, `${id}-plant-window`);
    addCircle(list, x(7.15), z(2.85), 0.22, `${id}-floor-lantern`);
    addCircle(list, x(6.6), z(3.0), 0.28, `${id}-floor-lamp`);
    addCircle(list, x(2.4), z(-3.4), 0.38, `${id}-plant`);
  }

  /* -------------------------------------------------------- addiction room */
  {
    const id = 'addiction';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zOff(id, o);
    const centre = [x(4.7), z(-0.6)] as const;
    addCircle(list, centre[0] - 1.25, centre[1], VISITOR_COLLIDER_RADIUS, `${id}-visitor-chair`);
    addCircle(list, centre[0] + 1.25, centre[1], 0.58, `${id}-armchair-b`);
    addBox(list, x(2.7), z(4.02), 0.8, 0.2, `${id}-shelf`);
    addBox(list, x(7.08), z(4.02), 0.12, 0.46, `${id}-mirror`);
    addCircle(list, x(7.15), z(-3.48), 0.22, `${id}-floor-lantern`);
    addCircle(list, x(7.4), z(3.15), 0.34, `${id}-plant-window`);
    addCircle(list, centre[0], centre[1], 0.38, `${id}-round-table`);
    addBox(list, x(7.3), z(3.5), 0.26, 0.85, `${id}-console`);
    addCircle(list, x(4.2), z(-2.6), 0.28, `${id}-floor-lamp`);
    addCircle(list, x(2.3), z(-3.2), 0.48, `${id}-planter`);
    addBox(list, x(6.3), z(2.4), 0.32, 0.32, `${id}-side-table`);
  }
}

function buildCorridorWalls(list: Collider[], doors: DoorInfo[]): void {
  const wallThickness = 0.16;
  for (const side of [-1, 1] as const) {
    const openings = doors
      .filter((door) => door.side === side)
      .map((door) => ({ from: door.doorZ - DOOR_GAP_HALF, to: door.doorZ + DOOR_GAP_HALF }))
      .sort((a, b) => a.from - b.from);
    let cursor: number = CLINIC_FAR;
    const x = side * CORRIDOR_HALF;
    for (const opening of openings) {
      if (opening.from > cursor) {
        addBox(list, x, (cursor + opening.from) / 2, wallThickness / 2, (opening.from - cursor) / 2, 'corridor-wall');
      }
      cursor = Math.max(cursor, opening.to);
    }
    if (cursor < ROOMS_NEAR) {
      addBox(list, x, (cursor + ROOMS_NEAR) / 2, wallThickness / 2, (ROOMS_NEAR - cursor) / 2, 'corridor-wall');
    }
  }

  const partitionZ = [ROOMS_NEAR, 4.5, -4, -12.5];
  for (const z of partitionZ) {
    for (const side of [-1, 1] as const) {
      addBox(list, side * (CORRIDOR_HALF + OUTER_X) / 2, z, (OUTER_X - CORRIDOR_HALF) / 2, 0.09, 'room-partition');
    }
  }

  // Outer walls of the rooms and lobby, the entrance wall and the far wall.
  for (const side of [-1, 1] as const) {
    addBox(list, side * OUTER_X, (CLINIC_NEAR + CLINIC_FAR) / 2, 0.15, (CLINIC_NEAR - CLINIC_FAR) / 2, 'outer-wall');
  }
  addBox(list, 0, CLINIC_NEAR, OUTER_X, 0.15, 'entrance-wall');
  addBox(list, 0, CLINIC_FAR, OUTER_X, 0.15, 'far-wall');
}

function buildDecorColliders(list: Collider[]): void {
  // Corridor planters and the bench at the far end.
  for (const z of [4.5, -4, -12.5]) {
    addCircle(list, -2.42, z, 0.44, 'corridor-planter');
    addCircle(list, 2.42, z, 0.44, 'corridor-planter');
  }
  addBox(list, 0, CLINIC_FAR + 0.72, 1.35, 0.36, 'corridor-bench');
  addCircle(list, -2.15, CLINIC_FAR + 0.95, 0.45, 'corridor-planter');
  addCircle(list, 2.15, CLINIC_FAR + 0.95, 0.45, 'corridor-planter');

  // Lobby furniture.
  addBox(list, 6.4, 14.9, 2.0, 0.48, 'reception-desk');
  addCircle(list, 6.4, 13.75, 0.42, 'reception-chair');
  addCircle(list, -8.4, 15.6, 0.58, 'lobby-armchair');
  addCircle(list, -8.4, 18.4, 0.58, 'lobby-armchair');
  addBox(list, -6.6, 17, 0.85, 0.48, 'lobby-coffee-table');
  addCircle(list, -5.2, 19.5, 0.55, 'lobby-planter');
  addCircle(list, 5.2, 19.5, 0.55, 'lobby-planter');
  addCircle(list, -9.6, 20.2, 0.45, 'lobby-plant');
  addCircle(list, 9.6, 13.6, 0.45, 'lobby-plant');
}

let cachedWorld: ClinicWorld | null = null;

const GRID_SIZE = 2.5;
const GRID_OFFSET = 64;
const GRID_STRIDE = 256;

function gridKey(cx: number, cz: number): number {
  return (cx + GRID_OFFSET) * GRID_STRIDE + (cz + GRID_OFFSET);
}

function buildColliderGrid(colliders: Collider[]): ColliderGrid {
  const cells = new Map<number, Collider[]>();
  const insert = (cx: number, cz: number, collider: Collider) => {
    const key = gridKey(cx, cz);
    const bucket = cells.get(key);
    if (bucket) {
      if (bucket[bucket.length - 1] !== collider) bucket.push(collider);
    } else {
      cells.set(key, [collider]);
    }
  };
  for (const collider of colliders) {
    let minX: number;
    let maxX: number;
    let minZ: number;
    let maxZ: number;
    if (collider.kind === 'circle') {
      minX = collider.x - collider.r;
      maxX = collider.x + collider.r;
      minZ = collider.z - collider.r;
      maxZ = collider.z + collider.r;
    } else {
      minX = collider.minX;
      maxX = collider.maxX;
      minZ = collider.minZ;
      maxZ = collider.maxZ;
    }
    const cx0 = Math.floor(minX / GRID_SIZE);
    const cx1 = Math.floor(maxX / GRID_SIZE);
    const cz0 = Math.floor(minZ / GRID_SIZE);
    const cz1 = Math.floor(maxZ / GRID_SIZE);
    for (let cx = cx0; cx <= cx1; cx += 1) {
      for (let cz = cz0; cz <= cz1; cz += 1) insert(cx, cz, collider);
    }
  }
  return { size: GRID_SIZE, cells };
}

const nearbyScratch: Collider[] = [];

function nearbyColliders(grid: ColliderGrid, x: number, z: number, radius: number): Collider[] {
  const result = nearbyScratch;
  result.length = 0;
  const size = grid.size;
  const cx0 = Math.floor((x - radius) / size);
  const cx1 = Math.floor((x + radius) / size);
  const cz0 = Math.floor((z - radius) / size);
  const cz1 = Math.floor((z + radius) / size);
  for (let cx = cx0; cx <= cx1; cx += 1) {
    for (let cz = cz0; cz <= cz1; cz += 1) {
      const bucket = grid.cells.get(gridKey(cx, cz));
      if (!bucket) continue;
      for (const collider of bucket) result.push(collider);
    }
  }
  return result;
}

export function createClinicWorld(): ClinicWorld {
  if (cachedWorld) return cachedWorld;
  const doors: DoorInfo[] = ROOMS.map((room) => {
    const side = roomSide(room.id);
    const slot = roomSlot(room.id);
    const doorZ = doorZFor(room.id);
    const wallX = side * CORRIDOR_HALF;
    return {
      roomId: room.id,
      side,
      slot,
      wallX,
      doorZ,
      hingeX: wallX,
      hingeZ: doorZ - DOOR_HINGE_OFFSET,
      openAngle: side * DOOR_OPEN_ANGLE,
    };
  });
  const staticColliders: Collider[] = [];
  buildCorridorWalls(staticColliders, doors);
  buildRoomColliders(staticColliders);
  buildDecorColliders(staticColliders);
  cachedWorld = { staticColliders, doors, grid: buildColliderGrid(staticColliders) };
  return cachedWorld;
}

export function createDoorStates(world: ClinicWorld): DoorStates {
  const states: DoorStates = {};
  for (const door of world.doors) {
    states[door.roomId] = { progress: 0, target: 0, quietFor: 0 };
  }
  return states;
}

export function roomAtPosition(x: number, z: number): string | null {
  const side: -1 | 0 | 1 = x > CORRIDOR_HALF + 0.12 ? 1 : x < -CORRIDOR_HALF - 0.12 ? -1 : 0;
  if (side === 0) return null;
  if (z >= ROOMS_NEAR - 0.08 || z <= CLINIC_FAR) return null;
  const slot = Math.min(3, Math.max(0, Math.floor((ROOMS_NEAR - z) / ROOM_DEPTH)));
  const index = (side === -1 ? 0 : 4) + slot;
  return ROOMS[index]?.id ?? null;
}

export function zoneAtPosition(x: number, z: number, roomId = roomAtPosition(x, z)): ZoneKind {
  if (roomId) return 'room';
  if (z >= ROOMS_NEAR) return 'lobby';
  return 'corridor';
}

export function surfaceAtPosition(x: number, z: number, roomId: string | null): SurfaceKind {
  if (roomId) {
    switch (roomId) {
      case 'individual-therapy':
      case 'couples-family':
      case 'anxiety-stress':
      case 'child-adolescent':
        return 'wood';
      default:
        return 'stone';
    }
  }
  if (z >= ROOMS_NEAR && Math.abs(x + 7.3) < 2.3 && Math.abs(z - 17) < 2.1) return 'rug';
  return 'wood';
}

export function doorForRoom(world: ClinicWorld, roomId: string): DoorInfo | undefined {
  return world.doors.find((door) => door.roomId === roomId);
}

/** A door blocks its doorway until it has swung mostly open. */
export function doorCollider(door: DoorInfo, progress: number): Collider | null {
  if (progress < DOOR_PASS_PROGRESS) {
    return {
      kind: 'box',
      minX: door.wallX - 0.14,
      maxX: door.wallX + 0.14,
      minZ: door.doorZ - DOOR_HALF,
      maxZ: door.doorZ + DOOR_HALF,
      tag: `door-${door.roomId}`,
    };
  }
  const outward = door.side * 1.72;
  const minX = Math.min(door.wallX, door.wallX + outward);
  const maxX = Math.max(door.wallX, door.wallX + outward);
  return {
    kind: 'box',
    minX,
    maxX,
    minZ: door.hingeZ - 0.08,
    maxZ: door.hingeZ + 0.08,
    tag: `door-leaf-${door.roomId}`,
  };
}

function pushOutOfCollider(x: number, z: number, radius: number, collider: Collider): [number, number] {
  if (collider.kind === 'circle') {
    const dx = x - collider.x;
    const dz = z - collider.z;
    const min = radius + collider.r;
    const distSq = dx * dx + dz * dz;
    if (distSq >= min * min) return [x, z];
    const dist = Math.sqrt(distSq);
    if (dist < 1e-5) return [x + min, z];
    return [collider.x + (dx / dist) * min, collider.z + (dz / dist) * min];
  }
  const nearestX = Math.max(collider.minX, Math.min(x, collider.maxX));
  const nearestZ = Math.max(collider.minZ, Math.min(z, collider.maxZ));
  const dx = x - nearestX;
  const dz = z - nearestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return [x, z];

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    return [nearestX + (dx / dist) * radius, nearestZ + (dz / dist) * radius];
  }

  // The centre is inside the box: leave through the nearest face.
  const toLeft = x - collider.minX;
  const toRight = collider.maxX - x;
  const toNear = z - collider.minZ;
  const toFar = collider.maxZ - z;
  const smallest = Math.min(toLeft, toRight, toNear, toFar);
  if (smallest === toLeft) return [collider.minX - radius, z];
  if (smallest === toRight) return [collider.maxX + radius, z];
  if (smallest === toNear) return [x, collider.minZ - radius];
  return [x, collider.maxZ + radius];
}

/** Pushes a walking circle out of every wall, door leaf and piece of furniture. */
export function resolvePlayerPosition(
  world: ClinicWorld,
  doors: DoorStates,
  x: number,
  z: number,
  radius = PLAYER_RADIUS,
): { x: number; z: number; blocked: boolean } {
  let px = x;
  let pz = z;
  const blocked = false;
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    const candidates = nearbyColliders(world.grid, px, pz, radius);
    for (let index = 0; index < candidates.length; index += 1) {
      const collider = candidates[index];
      const [nx, nz] = pushOutOfCollider(px, pz, radius, collider);
      if (nx !== px || nz !== pz) {
        px = nx;
        pz = nz;
        moved = true;
      }
    }
    for (const door of world.doors) {
      // A door can only touch the walker when its doorway or swung leaf is near.
      if (Math.abs(px - door.wallX) > 2.7 || Math.abs(pz - door.doorZ) > 2.7) continue;
      const state = doors[door.roomId];
      const collider = doorCollider(door, state ? state.progress : 0);
      if (!collider) continue;
      const [nx, nz] = pushOutOfCollider(px, pz, radius, collider);
      if (nx !== px || nz !== pz) {
        px = nx;
        pz = nz;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: px, z: pz, blocked };
}

export function nearestDoor(
  world: ClinicWorld,
  doors: DoorStates,
  x: number,
  z: number,
): { door: DoorInfo; distance: number; open: boolean; target: 0 | 1 } | null {
  let best: { door: DoorInfo; distance: number; open: boolean; target: 0 | 1 } | null = null;
  const limitSq = INTERACT_RADIUS * INTERACT_RADIUS;
  for (const door of world.doors) {
    const dx = x - door.wallX;
    const dz = z - door.doorZ;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq > limitSq) continue;
    const distance = Math.sqrt(distanceSq);
    if (!best || distance < best.distance) {
      const state = doors[door.roomId];
      best = {
        door,
        distance,
        open: (state?.progress ?? 0) > 0.35,
        target: (state?.target ?? 0) as 0 | 1,
      };
    }
  }
  return best;
}

/** Smooth camera/first-person pose for the diagnostic visual-review screenshots. */
export function viewPoseForRoom(roomId: string): ClinicPose {
  const side = roomSide(roomId);
  const slot = roomSlot(roomId);
  const zc = roomCenterZ(slot);
  if (roomId === 'child-adolescent') {
    return poseLookingFrom(side * 3.45, zc + 3.35, side * 8.9, zc - 1.9, -0.06);
  }
  return poseLookingFrom(side * 3.95, zc + 2.45, side * 8.85, zc - 0.6, -0.06);
}

export function poseLookingFrom(
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  pitch = 0,
): ClinicPose {
  const dx = targetX - x;
  const dz = targetZ - z;
  return { x, z, yaw: Math.atan2(-dx, -dz), pitch };
}

export function corridorPose(z: number, offset = 0): ClinicPose {
  return { x: offset, z, yaw: 0, pitch: 0 };
}

/**
 * Which room interiors should be mounted for this position.
 *
 * Inside a room only that room is mounted. In the lobby/corridor the nearest
 * pair is mounted, plus the next pair shortly before a boundary so the next
 * doors and their rooms are ready before the visitor reaches them.
 */
export function roomsToMount(
  x: number,
  z: number,
  profile: 'high' | 'balanced' | 'low',
  roomId = roomAtPosition(x, z),
): string[] {
  if (roomId) return [roomId];
  // In the lobby the rooms are still behind the lobby wall and the corridor
  // mouth: wait until the visitor has walked a few steps towards the corridor
  // before paying for eight room interiors, then stream them in before arrival.
  if (z > ROOMS_NEAR + 4) return [];
  const raw = Math.floor((ROOMS_NEAR - z) / ROOM_DEPTH);
  const slot = Math.min(3, Math.max(0, raw));
  const result = ROOMS.filter((room) => roomSlot(room.id) === slot).map((room) => room.id);
  if (profile !== 'low') {
    const fraction = z >= ROOMS_NEAR ? 0 : (ROOMS_NEAR - z) / ROOM_DEPTH - slot;
    const margin = profile === 'high' ? 0.42 : 0.16;
    const neighbour = fraction < margin ? slot - 1 : fraction > 1 - margin ? slot + 1 : -1;
    if (neighbour >= 0 && neighbour <= 3) {
      for (const room of ROOMS) {
        if (roomSlot(room.id) === neighbour) result.push(room.id);
      }
    }
  }
  return result;
}
