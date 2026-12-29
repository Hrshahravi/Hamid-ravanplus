import { CORRIDOR_HALF, roomCenterZ, roomSide, roomSlot } from './roomsData';

/*
 * The visitor's chair in each consultation room.
 *
 * Every room keeps the psychologist (Noor) exactly where the interior has always
 * placed her. In front of her, across the desk or the low table, sits one
 * comfortable visitor chair, facing her. The chair is the single place from
 * which a consultation begins: the player walks up to it, sees the two Persian
 * choices (sit / start the conversation), and either sits down to look at Noor
 * at real seated eye height or opens the existing consultation chat for that
 * room.
 *
 * The coordinates live here rather than in the furniture file so that the 3D
 * chair, the collision model, the camera goal and the unit tests all share the
 * same numbers.
 */

export const VISITOR_FLOOR_Y = 0.028;
export const VISITOR_SEAT_HEIGHT = 0.46;
export const VISITOR_EYE_HEIGHT = 1.18;
export const VISITOR_PROMPT_RADIUS = 2.0;
export const VISITOR_COLLIDER_RADIUS = 0.56;

export interface VisitorSeat {
  roomId: string;
  x: number;
  z: number;
  /** Rotation about y that turns the chair's front (+z) towards Noor. */
  facing: number;
  seatHeight: number;
  /** Seated eye height above the floor. */
  eyeHeight: number;
  noorX: number;
  noorZ: number;
  noorFacing: number;
  noorSeat: number;
  /** The point on Noor the seated visitor looks at, above the floor. */
  lookAtY: number;
  fabric: string;
}

function into(roomId: string, distance: number): number {
  return roomSide(roomId) * (CORRIDOR_HALF + distance);
}

function zFor(roomId: string, offset: number): number {
  return roomCenterZ(roomSlot(roomId)) + offset;
}

function facingCorridor(roomId: string): number {
  return (-roomSide(roomId) * Math.PI) / 2;
}

function makeSeat(
  roomId: string,
  x: number,
  z: number,
  noorX: number,
  noorZ: number,
  noorFacing: number,
  noorSeat: number,
  fabric: string,
): VisitorSeat {
  return {
    roomId,
    x,
    z,
    facing: Math.atan2(noorX - x, noorZ - z),
    seatHeight: VISITOR_SEAT_HEIGHT,
    eyeHeight: VISITOR_EYE_HEIGHT,
    noorX,
    noorZ,
    noorFacing,
    noorSeat,
    lookAtY: noorSeat + 0.68,
    fabric,
  };
}

function buildSeats(): Record<string, VisitorSeat> {
  const seats: Record<string, VisitorSeat> = {};

  /* child & adolescent: across the psychologist's desk. */
  {
    const id = 'child-adolescent';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    seats[id] = makeSeat(
      id,
      x(5.25),
      z(0.25),
      x(7.2),
      z(0.05),
      facingCorridor(id),
      0.46,
      '#5f6f60',
    );
  }

  /* clinical psychology / assessment: the visitor's seat opposite the desk. */
  {
    const id = 'clinical-psychology';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    seats[id] = makeSeat(
      id,
      x(4.75),
      z(-0.4),
      x(7.25),
      z(-0.4),
      facingCorridor(id),
      0.5,
      '#4a555c',
    );
  }

  /* individual therapy: the reference room, across the marble desk. */
  {
    const id = 'individual-therapy';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    seats[id] = makeSeat(
      id,
      x(4.65),
      z(-0.2),
      x(7.15),
      z(-0.2),
      facingCorridor(id),
      0.5,
      '#54655a',
    );
  }

  /* couples & family: the chair facing Noor across the central table. */
  {
    const id = 'couples-family';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    const centreX = x(4.9);
    const centreZ = z(-0.4);
    seats[id] = makeSeat(
      id,
      centreX + 2.0,
      centreZ + 1.5,
      centreX - 2.05,
      centreZ + 1.5,
      Math.PI / 2.5,
      0.46,
      '#716a58',
    );
  }

  /* meditation & calm: a chair beside the low table, facing the seated Noor. */
  {
    const id = 'sex-therapy';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    const centreX = x(4.6);
    seats[id] = makeSeat(
      id,
      centreX + 1.45,
      z(0.55),
      centreX - 1.35,
      z(1.0),
      Math.PI / 2,
      0.18,
      '#6f7a63',
    );
  }

  /* group therapy: the fourth chair of the circle, turned to the therapist. */
  {
    const id = 'anxiety-stress';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    const centreX = x(4.8);
    const centreZ = z(-0.3);
    const radius = 2.0;
    const noorX = centreX + Math.cos(0) * radius;
    const noorZ = centreZ + Math.sin(0) * radius;
    const index = 4;
    const angle = (index / 9) * Math.PI * 2;
    seats[id] = makeSeat(
      id,
      centreX + Math.cos(angle) * radius,
      centreZ + Math.sin(angle) * radius,
      noorX,
      noorZ,
      Math.atan2(centreX - noorX, centreZ - noorZ),
      0.46,
      '#5b5f52',
    );
  }

  /* trauma & grief: the chair facing Noor across the low table. */
  {
    const id = 'trauma-grief';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    const centreX = x(4.6);
    const centreZ = z(-0.4);
    seats[id] = makeSeat(
      id,
      centreX - 1.7,
      centreZ + 1.4,
      centreX + 1.7,
      centreZ + 1.4,
      -Math.PI / 2.2,
      0.46,
      '#6f6c5e',
    );
  }

  /* addiction & recovery: the chair facing Noor across the round table. */
  {
    const id = 'addiction';
    const x = (d: number) => into(id, d);
    const z = (o: number) => zFor(id, o);
    const centreX = x(4.7);
    const centreZ = z(-0.6);
    seats[id] = makeSeat(
      id,
      centreX - 1.25,
      centreZ,
      centreX + 1.3,
      centreZ,
      -Math.PI / 2,
      0.46,
      '#5f6f60',
    );
  }

  return seats;
}

export const VISITOR_SEATS: Record<string, VisitorSeat> = buildSeats();
export const VISITOR_SEAT_LIST: VisitorSeat[] = Object.values(VISITOR_SEATS);

export function visitorSeatFor(roomId: string): VisitorSeat | null {
  return VISITOR_SEATS[roomId] ?? null;
}

/** The seat a visitor can use right now in this room, if any is close enough. */
export function seatInReach(
  roomId: string | null,
  x: number,
  z: number,
): { seat: VisitorSeat; distance: number } | null {
  if (!roomId) return null;
  const seat = VISITOR_SEATS[roomId];
  if (!seat) return null;
  const distance = Math.hypot(seat.x - x, seat.z - z);
  if (distance > VISITOR_PROMPT_RADIUS) return null;
  return { seat, distance };
}

/** A safe standing pose in front of the chair, used by tests and diagnostics. */
export function seatApproachPose(roomId: string): { x: number; z: number; yaw: number; pitch: number } | null {
  const seat = VISITOR_SEATS[roomId];
  if (!seat) return null;
  const side = roomSide(roomId);
  const x = seat.x - side * 1.15;
  const z = seat.z;
  return {
    x,
    z,
    yaw: Math.atan2(-(seat.x - x), -(seat.z - z)),
    pitch: 0,
  };
}

/**
 * Where the camera sits and looks once settled in the chair: the exact seated
 * eye position, at safe distance from every wall and piece of furniture, with
 * the view aligned to Noor's face.
 */
export function seatCameraGoal(seat: VisitorSeat): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
} {
  const eyeY = VISITOR_FLOOR_Y + seat.eyeHeight;
  const targetY = VISITOR_FLOOR_Y + seat.lookAtY;
  const dx = seat.noorX - seat.x;
  const dz = seat.noorZ - seat.z;
  const horizontal = Math.max(0.3, Math.hypot(dx, dz));
  return {
    x: seat.x,
    y: eyeY,
    z: seat.z,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(targetY - eyeY, horizontal),
  };
}
