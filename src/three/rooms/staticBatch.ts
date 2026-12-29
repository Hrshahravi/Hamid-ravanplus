import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
 * Static geometry batching for the clinic.
 *
 * The rooms are built from hundreds of small, individually meaningful pieces
 * (trim, legs, books, panels). Drawing each piece separately is what kept the
 * phone busy on the CPU. This module collects every static opaque mesh under a
 * root, groups it by material / shadow flags / spatial chunk and merges each
 * group into one draw call, leaving skinned characters, transparent glass,
 * lights and interactive or animated meshes untouched.
 *
 * Work is sliced so a room can be batched in idle time instead of stalling a
 * frame while the visitor is walking. Large pieces that span a whole room or
 * corridor go into a "large" group so culling stays conservative; small pieces
 * are bucketed into a grid so three.js frustum culling still rejects chunks
 * outside the view.
 */

export interface StaticBatchStats {
  meshes: number;
  buckets: number;
  mergedMeshes: number;
  trianglesBefore: number;
  trianglesAfter: number;
}

interface Descriptor {
  mesh: THREE.Mesh;
  parent: THREE.Object3D;
  matrix: THREE.Matrix4;
}

interface Bucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  items: Descriptor[];
}

interface MergedResult {
  bucket: Bucket;
  geometry: THREE.BufferGeometry;
  mesh: THREE.Mesh;
}

export interface StaticBatchHandle {
  /** Processes buckets for up to budgetMs. Returns true when finished. */
  step(budgetMs: number): boolean;
  /** Swaps merged meshes in and originals out. Returns the added meshes. */
  commit(): THREE.Mesh[];
  /** Restores originals and disposes every merged geometry. */
  restore(): void;
  stats(): StaticBatchStats;
}

function geometrySignature(geometry: THREE.BufferGeometry): string {
  const attributes = Object.entries(geometry.attributes)
    .map(([name, attribute]) => `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}`)
    .sort()
    .join('|');
  return attributes;
}

function now(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function eligible(mesh: THREE.Mesh): boolean {
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if ((mesh as THREE.InstancedMesh).isInstancedMesh) return false;
  if (Array.isArray(mesh.material)) return false;
  if (mesh.children.length > 0) return false;
  if (mesh.morphTargetInfluences) return false;
  const morph = mesh.geometry.morphAttributes;
  if (morph && Object.keys(morph).length > 0) return false;
  const material = mesh.material as THREE.Material;
  if (!material) return false;
  if (material.transparent || material.opacity < 0.999 || material.depthWrite === false) return false;
  if (material.blending !== undefined && material.blending !== THREE.NormalBlending) return false;
  const r3f = (mesh as unknown as { __r3f?: { eventCount?: number } }).__r3f;
  if (r3f && (r3f.eventCount ?? 0) > 0) return false;
  if (mesh.userData && (mesh.userData as { noStaticBatch?: boolean }).noStaticBatch) return false;
  if (!mesh.geometry || !mesh.geometry.attributes.position) return false;
  return true;
}

export function planStaticBatch(root: THREE.Group, chunkSize = 4): StaticBatchHandle {
  root.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, Bucket>();
  const descriptorList: Descriptor[] = [];
  let meshes = 0;
  let trianglesBefore = 0;

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!eligible(mesh)) return;
    const parent = mesh.parent;
    if (!parent) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds) return;
    const worldBox = bounds.clone().applyMatrix4(mesh.matrixWorld);
    const size = worldBox.getSize(new THREE.Vector3());
    const centre = worldBox.getCenter(new THREE.Vector3());
    const chunk =
      size.x > chunkSize * 1.5 || size.z > chunkSize * 1.5 || size.y > 4
        ? 'large'
        : `${Math.floor(centre.x / chunkSize)}:${Math.floor(centre.z / chunkSize)}`;
    const material = mesh.material as THREE.Material;
    const attributes = geometrySignature(geometry);
    const key = `${material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${chunk}|${attributes}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        items: [],
      };
      buckets.set(key, bucket);
    }
    const matrix = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
    bucket.items.push({ mesh, parent, matrix });
    descriptorList.push({ mesh, parent, matrix });
    meshes += 1;
    const index = geometry.index;
    const position = geometry.attributes.position;
    trianglesBefore += index ? index.count / 3 : position.count / 3;
  });

  const work: Bucket[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.items.length >= 2) work.push(bucket);
  }
  const results: MergedResult[] = [];
  const removed: Descriptor[] = [];
  let committed: THREE.Mesh[] = [];
  let trianglesAfter = 0;
  let mergedMeshes = 0;
  let cancelled = false;

  const buildBucket = (bucket: Bucket) => {
    const temporary: THREE.BufferGeometry[] = [];
    let failed = false;
    for (const item of bucket.items) {
      const geometry = item.mesh.geometry;
      const converted = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      if (!converted) {
        failed = true;
        break;
      }
      converted.applyMatrix4(item.matrix);
      converted.clearGroups();
      temporary.push(converted);
    }
    if (failed) {
      for (const geometry of temporary) geometry.dispose();
      return;
    }
    const merged = mergeGeometries(temporary, false);
    for (const geometry of temporary) geometry.dispose();
    if (!merged) return;
    const position = merged.attributes.position;
    if (!position) {
      merged.dispose();
      return;
    }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    mesh.frustumCulled = true;
    const index = merged.index;
    const triangles = index ? index.count / 3 : position.count / 3;
    trianglesAfter += triangles;
    mergedMeshes += 1;
    results.push({ bucket, geometry: merged, mesh });
  };

  return {
    step(budgetMs: number): boolean {
      if (cancelled) return true;
      const started = now();
      while (work.length > 0) {
        const bucket = work.pop()!;
        try {
          buildBucket(bucket);
        } catch {
          // A single incompatible bucket must not abort the rest of the batch
          // or surface as an uncaught frame error; its original meshes stay.
        }
        if (now() - started >= budgetMs) break;
      }
      return work.length === 0;
    },
    commit(): THREE.Mesh[] {
      if (committed.length > 0 || cancelled) return committed;
      const added: THREE.Mesh[] = [];
      for (const result of results) {
        for (const item of result.bucket.items) {
          removed.push(item);
          if (item.mesh.parent === item.parent) item.parent.remove(item.mesh);
        }
        root.add(result.mesh);
        added.push(result.mesh);
      }
      committed = added;
      return added;
    },
    restore(): void {
      if (cancelled) return;
      cancelled = true;
      for (const mesh of committed) {
        if (mesh.parent) mesh.parent.remove(mesh);
        mesh.geometry.dispose();
      }
      for (const item of removed) {
        if (!item.parent.children.includes(item.mesh)) item.parent.add(item.mesh);
      }
      for (const result of results) {
        if (!committed.includes(result.mesh)) result.geometry.dispose();
      }
      committed = [];
      results.length = 0;
      work.length = 0;
    },
    stats(): StaticBatchStats {
      return {
        meshes,
        buckets: buckets.size,
        mergedMeshes,
        trianglesBefore: Math.round(trianglesBefore),
        trianglesAfter: Math.round(trianglesAfter),
      };
    },
  };
}
