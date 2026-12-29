import { QUALITY_SETTINGS, type QualityProfile } from '../quality';
import { requestClinicShadowRefresh } from './clinicPerf';
import { roomLightRig } from './roomLighting';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/*
 * The active room's light rig, mounted once for the whole clinic.
 *
 * The four spots and the point light never enter or leave the scene: moving
 * between the corridor and a room only changes their positions, colours and
 * intensities. Because the scene always sees the same number of lights and the
 * same number of shadow maps, stepping through a door no longer forces Three.js
 * to recompile every lit material for a new light count.
 */

const SPOT_COUNT = 4;

export function ActiveRoomLights({
  roomId,
  profile,
}: {
  roomId: string | null;
  profile: Exclude<QualityProfile, 'accessible'>;
}) {
  const targets = useMemo(
    () => Array.from({ length: SPOT_COUNT }, () => new THREE.Object3D()),
    [],
  );
  const spots = useRef<Array<THREE.SpotLight | null>>(Array.from({ length: SPOT_COUNT }, () => null));
  const point = useRef<THREE.PointLight | null>(null);
  const settings = QUALITY_SETTINGS[profile];
  const high = profile === 'high';
  const keyShadowSize = high ? 1024 : 512;

  useLayoutEffect(() => {
    const rig = roomLightRig(roomId);
    for (let index = 0; index < SPOT_COUNT; index += 1) {
      const light = spots.current[index];
      const target = targets[index];
      if (!light || !target) continue;
      const spec = rig?.spots[index];
      if (!spec || spec.intensity <= 0) {
        light.intensity = 0;
        light.distance = 1;
        light.position.set(0, 6, 0);
        target.position.set(0, 0, 0);
        target.updateMatrixWorld();
        continue;
      }
      light.position.set(spec.x, spec.y, spec.z);
      target.position.set(spec.tx, spec.ty, spec.tz);
      target.updateMatrixWorld();
      light.angle = spec.angle;
      light.penumbra = spec.penumbra;
      light.distance = spec.distance;
      light.decay = spec.decay;
      light.color.set(spec.color);
      light.intensity = high ? spec.intensity : spec.balancedIntensity ?? spec.intensity;
    }

    const pointLight = point.current;
    const pointSpec = rig?.point;
    if (pointLight) {
      if (!pointSpec) {
        pointLight.intensity = 0;
        pointLight.distance = 1;
        pointLight.position.set(0, 6, 0);
      } else {
        pointLight.position.set(pointSpec.x, pointSpec.y, pointSpec.z);
        pointLight.distance = pointSpec.distance;
        pointLight.decay = pointSpec.decay;
        pointLight.color.set(pointSpec.color);
        pointLight.intensity = pointSpec.intensity;
      }
    }
    requestClinicShadowRefresh();
  }, [roomId, profile, targets]);

  return (
    <>
      {targets.map((target, index) => (
        <primitive key={`room-light-target-${index}`} object={target} />
      ))}
      {targets.map((target, index) => (
        <spotLight
          key={`room-spot-${index}`}
          ref={(light) => {
            spots.current[index] = light;
          }}
          position={[0, 6, 0]}
          target={target}
          angle={0.5}
          penumbra={0.9}
          intensity={0}
          distance={1}
          decay={1}
          color="#000000"
          castShadow={
            index === 0 ? settings.shadows : index === 1 ? settings.shadows && high : false
          }
          shadow-mapSize={[
            index === 0 ? keyShadowSize : 1024,
            index === 0 ? keyShadowSize : 1024,
          ]}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />
      ))}
      <pointLight
        ref={point}
        position={[0, 6, 0]}
        intensity={0}
        distance={1}
        decay={1}
        color="#000000"
      />
    </>
  );
}
