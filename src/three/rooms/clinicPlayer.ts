import {
  DOOR_PASS_PROGRESS,
  EYE_HEIGHT,
  FLOOR_Y,
  INTERACT_RADIUS,
  PITCH_LIMIT,
  PLAYER_RADIUS,
  STEP_LENGTH,
  WALK_SPEED_DEFAULT,
  WALK_SPEED_MAX,
  WALK_SPEED_MIN,
  createClinicWorld,
  createDoorStates,
  doorForRoom,
  nearestDoor,
  resolvePlayerPosition,
  roomAtPosition,
  surfaceAtPosition,
  zoneAtPosition,
  type ClinicPose,
  type ClinicWorld,
  type DoorStates,
  type SurfaceKind,
  type ZoneKind,
} from './clinicWorld';
import {
  VISITOR_PROMPT_RADIUS,
  VISITOR_SEATS,
  seatCameraGoal,
  seatInReach,
  visitorSeatFor,
  type VisitorSeat,
} from './visitorSeats';

/*
 * The first-person walker.
 *
 * It is deliberately plain TypeScript rather than React state: a phone frame
 * must not re-render the scene tree while you walk. PlayerRig reads its pose
 * each frame, the HUD reads a small change-only snapshot, and the pure movement
 * and collision rules are unit-tested in clinicPlayer.test.ts.
 */

export interface PlayerEvent {
  type: 'step' | 'door' | 'room' | 'seat';
  surface?: SurfaceKind;
  side?: -1 | 1;
  speed?: number;
  roomId?: string | null;
  opening?: boolean;
  distance?: number;
  zone?: ZoneKind;
  seated?: boolean;
}

export type SeatPhase = 'standing' | 'sitting' | 'seated' | 'rising';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface PlayerKeyState {
  x: number;
  y: number;
}

export type ControlLayout = 'two' | 'one';
export type Handedness = 'left' | 'right';

export interface HudSnapshot {
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  zone: ZoneKind;
  roomId: string | null;
  nearDoor: { roomId: string; distance: number; open: boolean; target: 0 | 1 } | null;
  nearSeat: { roomId: string; distance: number } | null;
  seatPhase: SeatPhase;
  seatedRoomId: string | null;
  speed: number;
  layout: ControlLayout;
  hand: Handedness;
  moving: boolean;
}

const SIT_DURATION = 0.85;
const STAND_DURATION = 0.7;
const SEAT_LOOK_YAW_LIMIT = 0.55;
const SEAT_LOOK_PITCH_LIMIT = 0.32;

function easeInOut(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * t;
}

export class ClinicPlayer {
  readonly world: ClinicWorld;
  readonly doors: DoorStates;
  x = 0;
  z = 18.6;
  y = FLOOR_Y;
  vy = 0;
  grounded = true;
  yaw = 0;
  pitch = 0;
  vx = 0;
  vz = 0;
  roomId: string | null = null;
  zone: ZoneKind = 'lobby';
  nearDoor: HudSnapshot['nearDoor'] = null;
  nearSeat: HudSnapshot['nearSeat'] = null;
  seatPhase: SeatPhase = 'standing';
  seatedRoomId: string | null = null;
  speed = WALK_SPEED_DEFAULT;
  layout: ControlLayout = 'two';
  hand: Handedness = 'left';
  /** Mouse capture is owned by the DOM layer; kept here only for the HUD. */
  pointerLocked = false;
  private keys = new Set<string>();
  private stick: PlayerKeyState = { x: 0, y: 0 };
  private stepDistance = 0;
  private stepSide: -1 | 1 = 1;
  private bobTime = 0;
  bobOffset = 0;
  private events: PlayerEvent[] = [];
  private preSit: CameraPose | null = null;
  private seatFrom: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private seatTo: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private riseTo: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private seatT = 0;
  private seatDuration = SIT_DURATION;
  private seatLookYaw = 0;
  private seatLookPitch = 0;

  constructor(world: ClinicWorld = createClinicWorld()) {
    this.world = world;
    this.doors = createDoorStates(world);
    this.syncRoom();
    this.refreshNearSeat();
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clearInput(): void {
    this.keys.clear();
    this.stick.x = 0;
    this.stick.y = 0;
  }

  setStick(x: number, y: number): void {
    const length = Math.hypot(x, y);
    if (length > 1) {
      this.stick.x = x / length;
      this.stick.y = y / length;
    } else {
      this.stick.x = x;
      this.stick.y = y;
    }
  }

  look(dx: number, dy: number, sensitivity = 0.0026): void {
    if (this.seatPhase === 'rising') return;
    if (this.seatPhase === 'sitting' || this.seatPhase === 'seated') {
      this.seatLookYaw = Math.max(
        -SEAT_LOOK_YAW_LIMIT,
        Math.min(SEAT_LOOK_YAW_LIMIT, this.seatLookYaw - dx * sensitivity),
      );
      this.seatLookPitch = Math.max(
        -SEAT_LOOK_PITCH_LIMIT,
        Math.min(SEAT_LOOK_PITCH_LIMIT, this.seatLookPitch - dy * sensitivity),
      );
      return;
    }
    this.yaw -= dx * sensitivity;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * sensitivity));
  }

  setSpeed(value: number): void {
    if (!Number.isFinite(value)) return;
    this.speed = Math.max(WALK_SPEED_MIN, Math.min(WALK_SPEED_MAX, value));
  }

  setLayout(layout: ControlLayout): void {
    this.layout = layout;
  }

  setHand(hand: Handedness): void {
    this.hand = hand;
  }

  setPointerLocked(locked: boolean): void {
    this.pointerLocked = locked;
  }

  setPose(pose: ClinicPose): void {
    this.resetSeat();
    this.x = pose.x;
    this.z = pose.z;
    this.yaw = pose.yaw;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pose.pitch));
    this.vx = 0;
    this.vz = 0;
    this.y = FLOOR_Y;
    this.vy = 0;
    this.grounded = true;
    const resolved = resolvePlayerPosition(this.world, this.doors, this.x, this.z, PLAYER_RADIUS);
    this.x = resolved.x;
    this.z = resolved.z;
    this.syncRoom();
    this.refreshNearSeat();
  }

  private resetSeat(): void {
    if (this.seatPhase === 'standing') return;
    this.seatPhase = 'standing';
    this.seatedRoomId = null;
    this.preSit = null;
    this.seatT = 0;
    this.seatLookYaw = 0;
    this.seatLookPitch = 0;
    this.nearSeat = null;
  }

  private refreshNearSeat(): void {
    if (this.seatPhase !== 'standing') {
      this.nearSeat = null;
      return;
    }
    const near = seatInReach(this.roomId, this.x, this.z);
    this.nearSeat = near
      ? { roomId: near.seat.roomId, distance: Math.round(near.distance * 100) / 100 }
      : null;
  }

  /** Sits in the room's visitor chair. Only possible from inside that room. */
  sit(roomId?: string): boolean {
    if (this.seatPhase !== 'standing') return false;
    const seat = roomId ? visitorSeatFor(roomId) : this.nearSeat ? VISITOR_SEATS[this.nearSeat.roomId] : null;
    if (!seat || this.roomId !== seat.roomId) return false;
    const distance = Math.hypot(seat.x - this.x, seat.z - this.z);
    if (!roomId && distance > VISITOR_PROMPT_RADIUS) return false;

    const standing: CameraPose = {
      x: this.x,
      y: this.y + EYE_HEIGHT + this.bobOffset,
      z: this.z,
      yaw: this.yaw,
      pitch: this.pitch,
    };
    this.preSit = { ...standing };
    this.seatFrom = { ...standing };
    this.seatTo = seatCameraGoal(seat);
    this.seatedRoomId = seat.roomId;
    this.seatLookYaw = 0;
    this.seatLookPitch = 0;
    this.seatT = 0;
    this.seatDuration = SIT_DURATION;
    this.seatPhase = 'sitting';
    this.nearSeat = null;
    this.nearDoor = null;
    this.keys.clear();
    this.stick.x = 0;
    this.stick.y = 0;
    this.vx = 0;
    this.vz = 0;
    this.bobOffset = 0;
    this.events.push({ type: 'seat', roomId: seat.roomId, seated: true });
    return true;
  }

  /** Stands up and returns along the same short path to the standing pose. */
  stand(): boolean {
    if (this.seatPhase !== 'seated' && this.seatPhase !== 'sitting') return false;
    if (!this.preSit) return false;
    this.seatFrom = this.cameraPose();
    this.riseTo = { ...this.preSit };
    this.seatT = 0;
    this.seatDuration = STAND_DURATION;
    this.seatPhase = 'rising';
    this.seatLookYaw = 0;
    this.seatLookPitch = 0;
    this.events.push({ type: 'seat', roomId: this.seatedRoomId, seated: false });
    return true;
  }

  toggleSeat(): boolean {
    if (this.seatPhase === 'seated' || this.seatPhase === 'sitting') return this.stand();
    if (this.seatPhase === 'standing' && this.nearSeat) return this.sit();
    return false;
  }

  private finishStanding(): void {
    const target = this.riseTo;
    this.seatPhase = 'standing';
    this.seatedRoomId = null;
    this.preSit = null;
    this.seatT = 0;
    this.x = target.x;
    this.z = target.z;
    this.y = FLOOR_Y;
    this.vy = 0;
    this.grounded = true;
    this.yaw = target.yaw;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, target.pitch));
    this.vx = 0;
    this.vz = 0;
    this.keys.clear();
    this.stick.x = 0;
    this.stick.y = 0;
    this.syncRoom();
    this.refreshNearSeat();
  }

  /** The camera pose for this frame, blending smoothly in and out of the chair. */
  cameraPose(): CameraPose {
    if (this.seatPhase === 'standing') {
      return {
        x: this.x,
        y: this.y + EYE_HEIGHT + this.bobOffset,
        z: this.z,
        yaw: this.yaw,
        pitch: this.pitch,
      };
    }
    if (this.seatPhase === 'sitting') {
      const t = easeInOut(this.seatT);
      return {
        x: lerp(this.seatFrom.x, this.seatTo.x, t),
        y: lerp(this.seatFrom.y, this.seatTo.y, t),
        z: lerp(this.seatFrom.z, this.seatTo.z, t),
        yaw: lerpAngle(this.seatFrom.yaw, this.seatTo.yaw + this.seatLookYaw, t),
        pitch: lerp(
          this.seatFrom.pitch,
          Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.seatTo.pitch + this.seatLookPitch)),
          t,
        ),
      };
    }
    if (this.seatPhase === 'seated') {
      return {
        x: this.seatTo.x,
        y: this.seatTo.y,
        z: this.seatTo.z,
        yaw: this.seatTo.yaw + this.seatLookYaw,
        pitch: Math.max(
          -PITCH_LIMIT,
          Math.min(PITCH_LIMIT, this.seatTo.pitch + this.seatLookPitch),
        ),
      };
    }
    const t = easeInOut(this.seatT);
    return {
      x: lerp(this.seatFrom.x, this.riseTo.x, t),
      y: lerp(this.seatFrom.y, this.riseTo.y, t),
      z: lerp(this.seatFrom.z, this.riseTo.z, t),
      yaw: lerpAngle(this.seatFrom.yaw, this.riseTo.yaw, t),
      pitch: lerp(this.seatFrom.pitch, this.riseTo.pitch, t),
    };
  }

  private syncRoom(): void {
    const nextRoom = roomAtPosition(this.x, this.z);
    const nextZone = zoneAtPosition(this.x, this.z, nextRoom);
    if (nextRoom !== this.roomId) {
      this.roomId = nextRoom;
      this.events.push({ type: 'room', roomId: nextRoom, zone: nextZone });
    }
    this.zone = nextZone;
  }

  private facingDoor(roomId: string): { distance: number; ray: number } | null {
    const door = doorForRoom(this.world, roomId);
    if (!door) return null;
    const dx = door.wallX - this.x;
    const dz = door.doorZ - this.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.001) return { distance, ray: 0 };
    // How much the player is facing the door: 1 = straight at it.
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const ray = (dx / distance) * forwardX + (dz / distance) * forwardZ;
    return { distance, ray };
  }

  interact(): { roomId: string; opening: boolean } | null {
    const near = nearestDoor(this.world, this.doors, this.x, this.z);
    if (!near) return null;
    const state = this.doors[near.door.roomId];
    if (!state) return null;
    const nextTarget: 0 | 1 = state.target === 1 ? 0 : 1;
    state.target = nextTarget;
    state.quietFor = 0;
    const opening = nextTarget === 1;
    this.events.push({
      type: 'door',
      roomId: near.door.roomId,
      opening,
      distance: near.distance,
    });
    return { roomId: near.door.roomId, opening };
  }

  toggleDoor(roomId: string, force = false): boolean {
    const door = doorForRoom(this.world, roomId);
    const state = this.doors[roomId];
    if (!door || !state) return false;
    const distance = Math.hypot(door.wallX - this.x, door.doorZ - this.z);
    if (!force && distance > INTERACT_RADIUS + 0.25) return false;
    const nextTarget: 0 | 1 = state.target === 1 ? 0 : 1;
    state.target = nextTarget;
    state.quietFor = 0;
    this.events.push({
      type: 'door',
      roomId,
      opening: nextTarget === 1,
      distance,
    });
    return true;
  }

  takeEvents(): PlayerEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  update(rawDelta: number): void {
    const dt = Math.max(0, Math.min(0.15, rawDelta));
    if (dt === 0) return;

    this.updateDoors(dt);

    if (this.seatPhase === 'sitting' || this.seatPhase === 'rising') {
      this.seatT = Math.min(1, this.seatT + dt / this.seatDuration);
      if (this.seatT >= 1) {
        if (this.seatPhase === 'sitting') {
          this.seatPhase = 'seated';
        } else {
          this.finishStanding();
        }
      }
    }

    if (this.seatPhase === 'standing') {
      const forwardKey =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const strafeKey =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      let moveForward = forwardKey + this.stick.y;
      let moveStrafe = strafeKey + this.stick.x;
      const magnitude = Math.hypot(moveForward, moveStrafe);
      if (magnitude > 1) {
        moveForward /= magnitude;
        moveStrafe /= magnitude;
      }
      const sprinting = this.keys.has('ShiftLeft') && moveForward > 0.4;
      const maxSpeed = this.speed * (sprinting ? 1.32 : 1);

      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const targetVx = (forwardX * moveForward + rightX * moveStrafe) * maxSpeed;
      const targetVz = (forwardZ * moveForward + rightZ * moveStrafe) * maxSpeed;
      const response = magnitude > 0.01 ? 10.5 : 13;
      const blend = 1 - Math.exp(-response * dt);
      this.vx += (targetVx - this.vx) * blend;
      this.vz += (targetVz - this.vz) * blend;
      if (Math.hypot(this.vx, this.vz) < 0.012) {
        this.vx = 0;
        this.vz = 0;
      }

      const stepDistance = Math.hypot(this.vx, this.vz) * dt;
      const substeps = Math.max(1, Math.ceil(stepDistance / 0.09));
      let moved = 0;
      for (let step = 0; step < substeps; step += 1) {
        const fromX = this.x;
        const fromZ = this.z;
        const proposed = resolvePlayerPosition(
          this.world,
          this.doors,
          this.x + (this.vx * dt) / substeps,
          this.z + (this.vz * dt) / substeps,
          PLAYER_RADIUS,
        );
        this.x = proposed.x;
        this.z = proposed.z;
        moved += Math.hypot(this.x - fromX, this.z - fromZ);
      }

      // Gravity keeps the walker on the floor even though this clinic has one level.
      this.vy -= 9.81 * dt;
      this.y += this.vy * dt;
      if (this.y <= FLOOR_Y) {
        this.y = FLOOR_Y;
        this.vy = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }

      const actualSpeed = moved / dt;
      if (actualSpeed > 0.25) {
        this.stepDistance += actualSpeed * dt;
        if (this.stepDistance >= STEP_LENGTH) {
          this.stepDistance -= STEP_LENGTH;
          this.stepSide = this.stepSide === 1 ? -1 : 1;
          this.events.push({
            type: 'step',
            surface: surfaceAtPosition(this.x, this.z, this.roomId),
            side: this.stepSide,
            speed: actualSpeed,
          });
        }
        this.bobTime += dt * (5.4 + actualSpeed * 1.2);
      }
      const targetBob = actualSpeed > 0.2 ? Math.sin(this.bobTime) * 0.016 : 0;
      this.bobOffset += (targetBob - this.bobOffset) * Math.min(1, dt * 12);
    } else {
      // Seated or moving between the chair and standing: no walking physics.
      this.vx = 0;
      this.vz = 0;
      this.y = FLOOR_Y;
      this.vy = 0;
      this.grounded = true;
      this.bobOffset += (0 - this.bobOffset) * Math.min(1, dt * 12);
    }

    this.syncRoom();
    this.refreshNearSeat();
    const near = this.seatPhase === 'standing' ? nearestDoor(this.world, this.doors, this.x, this.z) : null;
    this.nearDoor = near
      ? {
          roomId: near.door.roomId,
          distance: near.distance,
          open: near.open,
          target: near.target,
        }
      : null;
  }

  private updateDoors(dt: number): void {
    for (const door of this.world.doors) {
      const state = this.doors[door.roomId];
      if (!state) continue;
      const distance = Math.hypot(door.wallX - this.x, door.doorZ - this.z);
      if (state.target === 1 && state.progress > DOOR_PASS_PROGRESS && distance > 2.6) {
        state.quietFor += dt;
        if (state.quietFor >= 0.95) {
          state.target = 0;
          state.quietFor = 0;
          this.events.push({
            type: 'door',
            roomId: door.roomId,
            opening: false,
            distance,
          });
        }
      } else {
        state.quietFor = 0;
      }
      const blend = 1 - Math.exp(-6.2 * dt);
      state.progress += (state.target - state.progress) * blend;
      if (Math.abs(state.target - state.progress) < 0.0015) state.progress = state.target;
    }
  }

  pose(): ClinicPose {
    return { x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch };
  }

  hud(): HudSnapshot {
    return {
      x: this.x,
      z: this.z,
      y: this.y,
      yaw: this.yaw,
      pitch: this.pitch,
      zone: this.zone,
      roomId: this.roomId,
      nearDoor: this.nearDoor,
      nearSeat: this.nearSeat,
      seatPhase: this.seatPhase,
      seatedRoomId: this.seatedRoomId,
      speed: this.speed,
      layout: this.layout,
      hand: this.hand,
      moving: Math.hypot(this.vx, this.vz) > 0.2,
    };
  }

  snapshot(): Record<string, unknown> {
    const camera = this.cameraPose();
    return {
      x: Math.round(this.x * 1000) / 1000,
      z: Math.round(this.z * 1000) / 1000,
      y: Math.round(this.y * 1000) / 1000,
      yaw: Math.round(this.yaw * 1000) / 1000,
      pitch: Math.round(this.pitch * 1000) / 1000,
      grounded: this.grounded,
      roomId: this.roomId,
      zone: this.zone,
      speed: this.speed,
      layout: this.layout,
      hand: this.hand,
      pointerLocked: this.pointerLocked,
      nearDoor: this.nearDoor,
      nearSeat: this.nearSeat,
      seatPhase: this.seatPhase,
      seatedRoomId: this.seatedRoomId,
      camera: {
        x: Math.round(camera.x * 1000) / 1000,
        y: Math.round(camera.y * 1000) / 1000,
        z: Math.round(camera.z * 1000) / 1000,
        yaw: Math.round(camera.yaw * 1000) / 1000,
        pitch: Math.round(camera.pitch * 1000) / 1000,
      },
      doors: Object.fromEntries(
        Object.entries(this.doors).map(([id, state]) => [
          id,
          {
            progress: Math.round(state.progress * 1000) / 1000,
            target: state.target,
          },
        ]),
      ),
    };
  }

  /** The door distance helper the HUD uses to decide whether to show a prompt. */
  facingDoorFor(roomId: string): number | null {
    const door = doorForRoom(this.world, roomId);
    if (!door) return null;
    const facing = this.facingDoor(roomId);
    if (!facing || facing.distance > INTERACT_RADIUS + 0.4) return null;
    return facing.ray;
  }
}
