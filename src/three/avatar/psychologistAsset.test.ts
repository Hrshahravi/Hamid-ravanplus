import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/*
 * The shared psychologist GLB is inspected here, before any Three.js scene
 * touches it. The file is the CC0 Grab3D "Casual Woman" (woman-rigged.glb),
 * copied byte for byte to public/models/ravanplus-clinician.glb.
 */
const file = new URL('../../../public/models/ravanplus-clinician.glb', import.meta.url);
const buffer = readFileSync(file);
const magic = buffer.toString('ascii', 0, 4);
const version = buffer.readUInt32LE(4);
const length = buffer.readUInt32LE(8);
const jsonLength = buffer.readUInt32LE(12);
const json = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength)) as {
  meshes: { primitives: { indices?: number; targets?: unknown[] }[] }[];
  skins: { joints: number[] }[];
  animations: { name: string }[];
  images: unknown[];
  materials: unknown[];
  accessors: { count: number }[];
  nodes: { name?: string; extras?: Record<string, unknown> }[];
};

test('the shared psychologist GLB is the inspected CC0 Grab3D woman', () => {
  assert.equal(magic, 'glTF');
  assert.equal(version, 2);
  assert.equal(length, buffer.byteLength);
  assert.equal(buffer.byteLength, 13_013_836);
  assert.equal(json.meshes.length, 1);
  assert.equal(json.skins.length, 1);
  assert.equal(json.skins[0].joints.length, 54);
  assert.equal(json.animations.length, 2);
  assert.deepEqual(
    json.animations.map((animation) => animation.name),
    ['walk', 'run'],
  );
  assert.equal(json.images.length, 3);
  assert.equal(json.materials.length, 1);
  assert.equal(json.meshes[0].primitives.length, 1);
  const primitive = json.meshes[0].primitives[0];
  assert.equal(primitive.targets?.length ?? 0, 0);
  assert.ok(primitive.indices !== undefined);
  const triangles = json.accessors[primitive.indices!].count / 3;
  assert.equal(Math.round(triangles), 242_433);
  const armature = json.nodes.find((node) => node.name === 'Armature');
  assert.equal(armature?.extras?.license, 'CC0-1.0');
  assert.equal(armature?.extras?.source, 'grab3d.com');
  assert.equal(armature?.extras?.triangles, 242_433);
  assert.equal(armature?.extras?.dimensions_m, '0.905 x 0.368 x 1.700');
});
