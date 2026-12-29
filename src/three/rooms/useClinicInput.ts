import { useEffect } from 'react';
import type { ClinicPlayer } from './clinicPlayer';
import type { ClinicAudio } from './clinicAudio';

/*
 * Pointer, touch and keyboard input for the walkable clinic.
 *
 * Touch uses one anchored joystick on the side the visitor chose (left or
 * right) and a completely separate camera-look area: touching inside the
 * joystick circle moves, touching anywhere else on the scene looks around.
 * Switching sides in the HUD moves the joystick to the other bottom corner and
 * never takes the look area away, so both left- and right-handed visitors can
 * walk and look with two thumbs.
 *
 * Pointer Events give one code path for mouse, pen and touch. The scene surface
 * uses touch-action: none, and a non-passive touchmove guard plus gesturestart
 * prevention stop mobile browsers scrolling, zooming or showing callouts while
 * the visitor is walking.
 */

export interface StickVisual {
  /** The anchored joystick circle (its bounding box is the movement hit area). */
  base: HTMLDivElement | null;
  knob: HTMLDivElement | null;
  zone: HTMLDivElement | null;
}

export interface ClinicInputOptions {
  container: { current: HTMLDivElement | null };
  stickVisual: { current: StickVisual };
  player: ClinicPlayer;
  audio: ClinicAudio;
  enabled: boolean;
  onPointerLockChange?: (locked: boolean) => void;
  onEscape?: () => void;
}

const MOVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const STICK_DEADZONE = 0.14;

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
  );
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('button, a, input, select, textarea, [data-clinic-ui]'));
}

function fallbackStickGeometry(
  rect: DOMRect,
  hand: 'left' | 'right',
): { centreX: number; centreY: number; radius: number } {
  const size = Math.max(112, Math.min(164, Math.min(rect.width, rect.height) * 0.32));
  const margin = 12;
  return {
    centreX: hand === 'left' ? rect.left + margin + size / 2 : rect.right - margin - size / 2,
    centreY: rect.bottom - margin - size / 2,
    radius: size * 0.34,
  };
}

export function useClinicInput({
  container,
  stickVisual,
  player,
  audio,
  enabled,
  onPointerLockChange,
  onEscape,
}: ClinicInputOptions): void {
  useEffect(() => {
    const root = container.current;
    if (!root) return;

    let lookPointer: {
      id: number;
      lastX: number;
      lastY: number;
      startX: number;
      startY: number;
      startedAt: number;
      mouse: boolean;
    } | null = null;
    let movePointer: {
      id: number;
      centreX: number;
      centreY: number;
      radius: number;
    } | null = null;

    const canvas = () => root.querySelector('canvas') as HTMLCanvasElement | null;

    const showStick = () => {
      const { base } = stickVisual.current;
      if (base) base.classList.add('clinic-stick-active');
      root.classList.add('clinic-walking');
    };

    const moveStickKnob = (dx: number, dy: number) => {
      const knob = stickVisual.current.knob;
      if (!knob) return;
      knob.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
    };

    const hideStick = () => {
      const { base, knob } = stickVisual.current;
      if (base) base.classList.remove('clinic-stick-active');
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
      root.classList.remove('clinic-walking');
    };

    const pointerLocked = () => Boolean(canvas()) && document.pointerLockElement === canvas();

    const requestLock = () => {
      const node = canvas();
      if (!node || pointerLocked()) return;
      try {
        const result = node.requestPointerLock?.() as Promise<void> | void;
        if (result && typeof (result as Promise<void>).catch === 'function') {
          (result as Promise<void>).catch(() => undefined);
        }
      } catch {
        // A browser without pointer lock still has drag-to-look.
      }
    };

    /** Resolves the anchored joystick geometry if this touch belongs to it. */
    const stickTarget = (event: PointerEvent): { centreX: number; centreY: number; radius: number } | null => {
      const zone = stickVisual.current.zone ?? stickVisual.current.base;
      if (zone) {
        const rect = zone.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) return null;
        const pad = 14;
        const inside =
          event.clientX >= rect.left - pad &&
          event.clientX <= rect.right + pad &&
          event.clientY >= rect.top - pad &&
          event.clientY <= rect.bottom + pad;
        if (!inside) return null;
        return {
          centreX: rect.left + rect.width / 2,
          centreY: rect.top + rect.height / 2,
          radius: Math.max(32, rect.width * 0.33),
        };
      }
      const rect = root.getBoundingClientRect();
      const fallback = fallbackStickGeometry(rect, player.hand);
      const distance = Math.hypot(event.clientX - fallback.centreX, event.clientY - fallback.centreY);
      if (distance > fallback.radius + 28) return null;
      return fallback;
    };

    const applyStick = (pointer: NonNullable<typeof movePointer>, clientX: number, clientY: number) => {
      const dx = clientX - pointer.centreX;
      const dy = clientY - pointer.centreY;
      const length = Math.hypot(dx, dy);
      const scale = length > pointer.radius ? pointer.radius / length : 1;
      const cx = dx * scale;
      const cy = dy * scale;
      moveStickKnob(cx, cy);
      const norm = Math.hypot(cx, cy) / pointer.radius;
      if (norm < STICK_DEADZONE) player.setStick(0, 0);
      else player.setStick(cx / pointer.radius, -cy / pointer.radius);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!enabled) return;
      if (isInteractiveTarget(event.target)) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.pointerType === 'mouse' && pointerLocked()) return;

      void audio.start();

      const touch = event.pointerType !== 'mouse';
      if (touch && player.seatPhase === 'standing') {
        const target = stickTarget(event);
        if (target) {
          if (movePointer) return;
          movePointer = { id: event.pointerId, ...target };
          showStick();
          applyStick(movePointer, event.clientX, event.clientY);
          event.preventDefault();
          return;
        }
      }

      if (lookPointer) return;
      lookPointer = {
        id: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        startedAt: performance.now(),
        mouse: event.pointerType === 'mouse',
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!enabled) return;
      if (event.pointerType === 'mouse' && pointerLocked()) {
        player.look(event.movementX || 0, event.movementY || 0, 0.0023);
        return;
      }
      if (movePointer && event.pointerId === movePointer.id) {
        applyStick(movePointer, event.clientX, event.clientY);
        event.preventDefault();
        return;
      }
      if (lookPointer && event.pointerId === lookPointer.id) {
        const dx = event.clientX - lookPointer.lastX;
        const dy = event.clientY - lookPointer.lastY;
        lookPointer.lastX = event.clientX;
        lookPointer.lastY = event.clientY;
        player.look(dx, dy, event.pointerType === 'mouse' ? 0.0027 : 0.0034);
        event.preventDefault();
      }
    };

    const endPointer = (event: PointerEvent) => {
      if (movePointer && event.pointerId === movePointer.id) {
        movePointer = null;
        player.setStick(0, 0);
        hideStick();
        return;
      }
      if (lookPointer && event.pointerId === lookPointer.id) {
        const travelled = Math.hypot(event.clientX - lookPointer.startX, event.clientY - lookPointer.startY);
        const elapsed = performance.now() - lookPointer.startedAt;
        const wasMouse = lookPointer.mouse;
        lookPointer = null;
        if (wasMouse && travelled < 6 && elapsed < 500) requestLock();
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!enabled) return;
      if (isInteractiveTarget(event.target)) return;
      if (event.cancelable) event.preventDefault();
    };

    const onGesture = (event: Event) => {
      if (!enabled) return;
      if (isInteractiveTarget(event.target)) return;
      event.preventDefault();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!enabled) return;
      if (isTypingTarget(event.target)) return;
      if (event.code === 'Escape') {
        onEscape?.();
        return;
      }
      const locked = pointerLocked();
      if (event.code === 'KeyE' || ((event.code === 'Enter' || event.code === 'Space') && (locked || !isInteractiveTarget(document.activeElement)))) {
        if (event.repeat) return;
        void audio.start();
        if (player.nearDoor) player.interact();
        else player.toggleSeat();
        event.preventDefault();
        return;
      }
      if (MOVE_KEYS.has(event.code) || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        void audio.start();
        if (!event.repeat) player.setKey(event.code, true);
        if (MOVE_KEYS.has(event.code)) event.preventDefault();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (MOVE_KEYS.has(event.code) || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        player.setKey(event.code, false);
      }
    };

    const onBlur = () => {
      player.clearInput();
      movePointer = null;
      lookPointer = null;
      hideStick();
    };

    const onLockChange = () => {
      const locked = Boolean(canvas()) && document.pointerLockElement === canvas();
      player.setPointerLocked(locked);
      onPointerLockChange?.(locked);
      if (!locked) {
        player.clearInput();
        movePointer = null;
        lookPointer = null;
        hideStick();
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      if (isInteractiveTarget(event.target)) return;
      event.preventDefault();
    };

    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('gesturestart', onGesture, { passive: false });
    root.addEventListener('gesturechange', onGesture, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onLockChange);
    root.addEventListener('contextmenu', onContextMenu);

    return () => {
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endPointer);
      window.removeEventListener('pointercancel', endPointer);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('gesturestart', onGesture);
      root.removeEventListener('gesturechange', onGesture);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      root.removeEventListener('contextmenu', onContextMenu);
      player.clearInput();
      hideStick();
    };
  }, [audio, container, enabled, onEscape, onPointerLockChange, player, rootDependency(container), stickVisual]);
}

/** Keeps the dependency list honest without changing referential behaviour. */
function rootDependency(container: { current: HTMLDivElement | null }): HTMLDivElement | null {
  return container.current;
}
