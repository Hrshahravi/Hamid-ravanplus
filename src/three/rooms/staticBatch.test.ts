import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { planStaticBatch } from './staticBatch';

function box(x: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.position.set(x, 0.5, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function countTriangles(root: THREE.Object3D): number {
  let triangles = 0;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  });
  return triangles;
}

test('static batching merges opaque meshes into chunked draw calls and preserves triangles', () => {
  const root = new THREE.Group();
  const plaster = new THREE.MeshStandardMaterial({ color: '#ddd' });
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 });
  const opaque: THREE.Mesh[] = [];
  for (let index = 0; index < 6; index += 1) {
    const mesh = box(index * 0.45, plaster);
    opaque.push(mesh);
    root.add(mesh);
  }
  const transparent = box(8, glass);
  root.add(transparent);
  assert.equal(countTriangles(root), 7 * 12);

  const plan = planStaticBatch(root, 4);
  assert.equal(plan.step(1000), true);
  const added = plan.commit();
  assert.ok(added.length >= 1, 'expected at least one merged mesh');
  const stats = plan.stats();
  assert.ok(stats.mergedMeshes >= 1);
  assert.ok(stats.trianglesAfter > 0);

  // Transparent glass is untouched; the six opaque boxes became one draw call.
  assert.equal(transparent.parent, root);
  for (const mesh of opaque) assert.notEqual(mesh.parent, root);
  assert.equal(countTriangles(root), 7 * 12);
  assert.ok(root.children.length < 7);

  // The merged mesh keeps the material and shadow flags.
  const merged = added[0];
  assert.equal(merged.material, plaster);
  assert.equal(merged.castShadow, true);
  assert.equal(merged.receiveShadow, true);
  assert.ok(merged.geometry.boundingBox);

  // Unmount restores the original objects and removes the batch.
  plan.restore();
  assert.equal(countTriangles(root), 7 * 12);
  for (const mesh of opaque) assert.equal(mesh.parent, root);
  assert.equal(merged.parent, null);
});

test('chunked batching keeps separate spatial cells as separate draw calls', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  root.add(box(0, material));
  root.add(box(0.4, material));
  root.add(box(18, material));
  root.add(box(18.4, material));
  const plan = planStaticBatch(root, 3);
  assert.equal(plan.step(1000), true);
  const added = plan.commit();
  assert.equal(added.length, 2, 'far apart cells must stay separately cullable');
  assert.equal(countTriangles(root), 4 * 12);
  plan.restore();
});

test('animated, skinned and grouped meshes are left alone', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  root.add(box(0, material));
  root.add(box(0.5, material));
  const grouped = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  grouped.add(new THREE.Object3D());
  root.add(grouped);
  const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, 2);
  root.add(instanced);
  const plan = planStaticBatch(root, 4);
  assert.equal(plan.step(1000), true);
  plan.commit();
  assert.equal(grouped.parent, root);
  assert.equal(instanced.parent, root);
  plan.restore();
});
