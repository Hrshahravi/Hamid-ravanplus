import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { requestClinicShadowRefresh } from './clinicPerf';
import { planStaticBatch } from './staticBatch';

type IdleWindow = {
  requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Bakes static opaque children into chunked, material-grouped draw calls in
 * idle time. The original JSX stays untouched; once the batches are ready they
 * replace the originals atomically, preserving every piece of the visual scene
 * while cutting CPU and draw-call cost. Unmounting restores the originals and
 * frees the merged buffers.
 */
export function StaticBatch({
  children,
  chunkSize = 4,
}: {
  children: ReactNode;
  chunkSize?: number;
}) {
  const ref = useRef<THREE.Group>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || typeof window === 'undefined') return;
    const plan = planStaticBatch(root, chunkSize);
    let cancelled = false;
    let idleId: number | null = null;
    let timer: number | null = null;

    const run = () => {
      if (cancelled) return;
      const done = plan.step(3.5);
      if (done) {
        plan.commit();
        requestClinicShadowRefresh();
        return;
      }
      schedule();
    };
    const schedule = () => {
      if (cancelled) return;
      const view = window as unknown as IdleWindow;
      if (typeof view.requestIdleCallback === 'function') {
        idleId = view.requestIdleCallback(() => {
          idleId = null;
          run();
        }, { timeout: 140 });
      } else {
        timer = window.setTimeout(() => {
          timer = null;
          run();
        }, 0);
      }
    };
    schedule();

    return () => {
      cancelled = true;
      const view = window as unknown as IdleWindow;
      if (idleId !== null && typeof view.cancelIdleCallback === 'function') view.cancelIdleCallback(idleId);
      if (timer !== null) window.clearTimeout(timer);
      plan.restore();
      requestClinicShadowRefresh();
    };
  }, [chunkSize]);

  return <group ref={ref}>{children}</group>;
}

const lodScratch = new THREE.Vector3();

/**
 * Distance LOD for fine decoration: the group only renders when the camera is
 * within maxDistance (with hysteresis), so small props, books, trims and
 * architectural ornaments do not cost draw calls from down the corridor.
 */
export function DetailLod({
  children,
  maxDistance = 11,
  position,
}: {
  children: ReactNode;
  maxDistance?: number;
  position?: [number, number, number];
}) {
  const ref = useRef<THREE.Group>(null);
  const shown = useRef(true);
  const centreSet = useRef(false);
  const centre = useRef(new THREE.Vector3());

  useLayoutEffect(() => {
    if (!ref.current) return;
    if (position) {
      centre.current.set(position[0], position[1], position[2]);
    } else {
      ref.current.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(ref.current);
      if (!bounds.isEmpty()) bounds.getCenter(centre.current);
      else ref.current.getWorldPosition(centre.current);
    }
    centreSet.current = true;
  }, [position]);

  useFrame(({ camera }) => {
    const group = ref.current;
    if (!group || !centreSet.current) return;
    lodScratch.copy(camera.position);
    const distance = lodScratch.distanceTo(centre.current);
    const limit = shown.current ? maxDistance * 1.12 : maxDistance;
    const next = distance <= limit;
    if (next !== shown.current) {
      shown.current = next;
      group.visible = next;
    }
  });

  return <group ref={ref}>{children}</group>;
}

/**
 * Conservative portal occlusion for a room's interior. When the visitor is in
 * the corridor or lobby, the interior is only drawn while one of its two
 * openings (window or doorway) is in the forward view or the room is active.
 * Walking inside the room always shows it, and looking towards a window or door
 * brings it back with hysteresis so nothing pops.
 */
export function RoomPortal({
  active,
  side,
  slotZ,
  children,
}: {
  active: boolean;
  side: -1 | 1;
  slotZ: number;
  children: ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const shown = useRef(true);
  const forward = useRef(new THREE.Vector3());
  const toOpening = useRef(new THREE.Vector3());
  const wallX = side * 3;
  const windowZ = slotZ - 2;
  const doorZ = slotZ + 2.2;

  useFrame(({ camera }) => {
    const group = ref.current;
    if (!group) return;
    if (active) {
      if (!shown.current) {
        shown.current = true;
        group.visible = true;
      }
      return;
    }
    camera.getWorldDirection(forward.current);
    const cameraX = camera.position.x;
    const cameraZ = camera.position.z;
    const insideRoom =
      cameraX * side > 3.05 && Math.abs(cameraZ - slotZ) < 4.3;
    let visible = insideRoom;
    if (!visible) {
      const halfFovHorizontal = Math.atan(
        Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360) *
          Math.max(1, (camera as THREE.PerspectiveCamera).aspect),
      );
      for (const openingZ of [windowZ, doorZ]) {
        toOpening.current.set(wallX - cameraX, 1.5 - camera.position.y, openingZ - cameraZ);
        const distance = toOpening.current.length();
        if (distance < 0.001 || distance > 26) continue;
        toOpening.current.multiplyScalar(1 / distance);
        const dot = forward.current.dot(toOpening.current);
        const margin = shown.current ? 0.28 : 0.4;
        const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
        if (angle <= halfFovHorizontal + margin) {
          visible = true;
          break;
        }
      }
    }
    if (visible !== shown.current) {
      shown.current = visible;
      group.visible = visible;
    }
  });

  return <group ref={ref}>{children}</group>;
}
