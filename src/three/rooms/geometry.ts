import * as THREE from 'three';

/*
 * Real furniture geometry, built once and shared: slabs with rounded edges and
 * a soft bevel, turned and tapered legs, chamfered discs and a single leaf.
 * Nothing here is a plain box: every visible edge carries a small radius, which
 * is what makes timber and upholstery read as made objects under the light.
 */

const cache = new Map<string, THREE.BufferGeometry>();

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function cached(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const found = cache.get(key);
  if (found) return found;
  const made = build();
  cache.set(key, made);
  return made;
}

/** A rounded rectangle, as joinery and upholstery are actually shaped. */
function roundedRect(width: number, depth: number, radius: number): THREE.Shape {
  const x = Math.max(0.002, width / 2);
  const y = Math.max(0.002, depth / 2);
  const r = Math.max(0.001, Math.min(radius, Math.min(x, y) * 0.96));
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

/**
 * A slab with rounded plan corners and a bevelled 3–12 mm edge: table tops,
 * seat cushions, shelf boards, screens and door panels all use it.
 */
export function roundedSlab(
  width: number,
  height: number,
  depth: number,
  radius = 0.04,
  bevel = 0.012,
): THREE.BufferGeometry {
  return cached(`slab-${round(width)}-${round(height)}-${round(depth)}-${round(radius)}-${round(bevel)}`, () => {
    const edge = Math.max(0.002, Math.min(bevel, height / 2.2, radius * 0.5));
    const geometry = new THREE.ExtrudeGeometry(roundedRect(width, depth, radius), {
      depth: Math.max(0.004, height - edge * 2),
      bevelEnabled: true,
      bevelThickness: edge,
      bevelSize: edge,
      bevelOffset: 0,
      bevelSegments: 2,
      curveSegments: 3,
      steps: 1,
    });
    geometry.center();
    geometry.rotateX(-Math.PI / 2);
    geometry.computeVertexNormals();
    return geometry;
  });
}

/** A cushion: the same rounded slab, but the radius is most of its thickness. */
export function cushionSlab(
  width: number,
  height: number,
  depth: number,
): THREE.BufferGeometry {
  const radius = Math.min(width, depth) * 0.26;
  return roundedSlab(width, height, depth, radius, Math.min(height * 0.42, 0.03));
}

/** A disc with a chamfered edge: turned tops, bowls, bases and lamp shades. */
export function roundedDisc(radius: number, height: number, edge = 0.014): THREE.BufferGeometry {
  return cached(`disc-${round(radius)}-${round(height)}-${round(edge)}`, () => {
    const e = Math.max(0.002, Math.min(edge, height / 2.2, radius * 0.3));
    const profile = [
      new THREE.Vector2(0, height / 2),
      new THREE.Vector2(radius - e, height / 2),
      new THREE.Vector2(radius, height / 2 - e),
      new THREE.Vector2(radius, -height / 2 + e),
      new THREE.Vector2(radius - e, -height / 2),
      new THREE.Vector2(0, -height / 2),
    ];
    return new THREE.LatheGeometry(profile, 44);
  });
}

/** A turned leg or pedestal: milled timber, wider at the foot than the top. */
export function legGeometry(radius: number, height: number): THREE.BufferGeometry {
  return cached(`leg-${round(radius)}-${round(height)}`, () => {
    const geometry = new THREE.CylinderGeometry(radius * 1.25, radius * 0.8, height, 14, 1);
    geometry.translate(0, 0, 0);
    return geometry;
  });
}

/** A drum shade: thin, slightly flared, open at the bottom. */
export function shadeGeometry(radius: number, height: number): THREE.BufferGeometry {
  return cached(`shade-${round(radius)}-${round(height)}`, () =>
    new THREE.CylinderGeometry(radius * 0.84, radius, height, 32, 1, true),
  );
}

/** One leaf of a plant: a small flattened solid, never a flat billboard. */
export function leafGeometry(): THREE.BufferGeometry {
  return cached('leaf', () => {
    const geometry = new THREE.SphereGeometry(1, 7, 5);
    return geometry;
  });
}

/**
 * A pleated sheer drape: a real folded sheet of geometry, gathered at the
 * heading, so window curtains catch the light in soft vertical folds instead
 * of hanging as a flat box.
 */
export function curtainGeometry(
  width: number,
  height: number,
  folds = 6,
  depth = 0.06,
): THREE.BufferGeometry {
  return cached(`curtain-${round(width)}-${round(height)}-${folds}-${round(depth)}`, () => {
    const geometry = new THREE.PlaneGeometry(width, height, folds * 3, 8);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const y = position.getY(index);
      const t = (x + width / 2) / width;
      const drape = 0.72 + 0.28 * Math.cos((y / height) * Math.PI);
      const fold =
        Math.sin(t * Math.PI * 2 * folds) * depth * drape +
        Math.sin(t * Math.PI * 2 * folds * 2 + 0.8) * depth * 0.22;
      position.setZ(index, fold);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
  });
}
