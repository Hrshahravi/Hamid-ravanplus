import { useEffect } from 'react';
import type { ClinicPlayer } from './clinicPlayer';
import type { ClinicAudio } from './clinicAudio';

/*
 * Pointer, touch and keyboard input for the walkable clinic.
 *
 * Pointer Events give one code path for mouse, pen and touch. A touch in the
 * movement zone spawns a floating joystick; a touch anywhere else (or the
 * mouse) drags to look. The scene surface uses touch-action: none, and the
 * non-passive touchmove guard stops mobile browsers scrolling or zooming the
 * page while the visitor is walking.
 */

export interface StickVisual {
  base: HTMLDivElement | null;
  knob: HTMLDivElement | null;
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

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
  );
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('button, a, input, select, textarea, [data-clinic-ui]'));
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
      originX: number;
      originY: number;
      originLeft: number;
      originTop: number;
      radius: number;
    } | null = null;

    const canvas = () => root.querySelector('canvas') as HTMLCanvasElement | null;

    const showStick = (left: number, top: number) => {
      const base = stickVisual.current.base;
      const knob = stickVisual.current.knob;
      if (!base || !knob) return;
      base.style.display = 'block';
      base.style.left = `${left}px`;
      base.style.top = `${top}px`;
      knob.style.transform = 'translate(-50%, -50%)';
      root.classList.add('clinic-walking');
    };

    const moveStickKnob = (dx: number, dy: number) => {
      const knob = stickVisual.current.knob;
      if (!knob) return;
      knob.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
    };

    const hideStick = () => {
      const base = stickVisual.current.base;
      const knob = stickVisual.current.knob;
      if (base) base.style.display = 'none';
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

    const onPointerDown = (event: PointerEvent) => {
      if (!enabled) return;
      if (isInteractiveTarget(event.target)) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.pointerType === 'mouse' && pointerLocked()) return;

      void audio.start();

      const rect = root.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (event.clientY - rect.top) / Math.max(1, rect.height);
      const touch = event.pointerType !== 'mouse';

      let zone: 'move' | 'look' = 'look';
      if (touch) {
        if (player.layout === 'one') {
          zone = ny > 0.6 ? 'move' : 'look';
        } else {
          const onHandSide = player.hand === 'left' ? nx <= 0.5 : nx >= 0.5;
          zone = onHandSide && ny > 0.16 ? 'move' : 'look';
        }
      }

      if (zone === 'move') {
        if (movePointer) return;
        const radius = Math.min(68, Math.max(46, Math.min(rect.width, rect.height) * 0.15));
        movePointer = {
          id: event.pointerId,
          originX: event.clientX,
          originY: event.clientY,
          originLeft: event.clientX - rect.left,
          originTop: event.clientY - rect.top,
          radius,
        };
        showStick(movePointer.originLeft, movePointer.originTop);
        player.setStick(0, 0);
        return;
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
        const dx = event.clientX - movePointer.originX;
        const dy = event.clientY - movePointer.originY;
        const length = Math.hypot(dx, dy);
        const scale = length > movePointer.radius ? movePointer.radius / length : 1;
        const cx = dx * scale;
        const cy = dy * scale;
        moveStickKnob(cx, cy);
        const norm = Math.hypot(cx, cy) / movePointer.radius;
        if (norm < 0.12) player.setStick(0, 0);
        else player.setStick(cx / movePointer.radius, -cy / movePointer.radius);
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
        player.interact();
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
