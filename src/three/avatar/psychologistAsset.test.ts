import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/*
 * The premium Noor GLBs are inspected here, independently of Three.js, before
 * any page loads them. They are built from Microsoft Rocketbox
 * Business_Female_01 (MIT) by scripts/buildPremiumAvatar.py and compressed by
 * gltf-transform with Meshopt and KTX2/Basis textures.
 */
interface Glb {
  buffer: Buffer;
  json: {
    meshes: {
      extras?: { targetNames?: string[] };
      primitives: { indices?: number; targets?: unknown[] }[];
    }[];
    skins: { joints: number[] }[];
    nodes: { name?: string }[];
    animations?: { name: string }[];
    images: { mimeType?: string; bufferView?: number }[];
    textures: unknown[];
    materials: { name?: string }[];
    bufferViews: { byteLength: number }[];
    accessors: { count: number }[];
    extensionsUsed?: string[];
    extensionsRequired?: string[];
  };
}

function readGlb(name: string): Glb {
  const file = new URL(`../../../public/models/${name}`, import.meta.url);
  const buffer = readFileSync(file);
  const magic = buffer.toString('ascii', 0, 4);
  const version = buffer.readUInt32LE(4);
  const length = buffer.readUInt32LE(8);
  const jsonLength = buffer.readUInt32LE(12);
  assert.equal(magic, 'glTF', name);
  assert.equal(version, 2, name);
  assert.equal(length, buffer.byteLength, name);
  const json = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength)) as Glb['json'];
  return { buffer, json };
}

function imageBytes(glb: Glb): number {
  return glb.json.images.reduce(
    (sum, image) => sum + (image.bufferView !== undefined ? glb.json.bufferViews[image.bufferView].byteLength : 0),
    0,
  );
}

for (const name of ['ravanplus-noor-lite.glb', 'ravanplus-noor-hd.glb']) {
  test(`${name} is the compressed Rocketbox Noor with real facial blendshapes`, () => {
    const glb = readGlb(name);
    const json = glb.json;
    assert.ok(glb.buffer.byteLength < 15 * 1024 * 1024, `${name} is under the 15 MB initial target`);
    assert.equal(json.meshes.length, 1);
    assert.equal(json.meshes[0].primitives.length, 3);
    assert.equal(json.skins.length, 1);
    assert.equal(json.skins[0].joints.length, 80);
    const bones = json.skins[0].joints.map((index) => json.nodes[index]?.name ?? '');
    assert.ok(bones.includes('Bip01 Head'));
    assert.ok(bones.includes('Bip01 L UpperArm'));
    assert.ok(bones.includes('Bip01 L Finger42'));
    assert.ok(bones.includes('Bip01 R Finger42'));

    const targetNames = json.meshes[0].extras?.targetNames ?? [];
    assert.equal(targetNames.length, 57);
    for (const required of [
      'AA_VI_10_aa',
      'AA_VI_11_E',
      'AA_VI_12_I',
      'AA_VI_13_O',
      'AA_VI_14_U',
      'AK_01_BrowDownLeft',
      'AK_03_BrowInnerUp',
      'AK_09_EyeBlinkLeft',
      'AK_10_EyeBlinkRight',
      'AK_13_EyeLookInLeft',
      'AK_17_EyeLookUpLeft',
      'AK_25_JawOpen',
      'AK_32_MouthFunnel',
      'AK_38_MouthPucker',
      'AK_44_MouthSmileLeft',
      'AK_45_MouthSmileRight',
      'AK_52_TongueOut',
    ]) {
      assert.ok(targetNames.includes(required), `${name} carries ${required}`);
    }
    for (const primitive of json.meshes[0].primitives) {
      assert.equal(primitive.targets?.length ?? 0, 57);
      assert.ok(primitive.indices !== undefined);
    }
    assert.equal(json.materials.length, 3);
    assert.deepEqual(
      json.materials.map((material) => material.name).sort(),
      ['f014_body', 'f014_head', 'f014_opacity'],
    );
    assert.equal(json.images.length, 7);
    assert.ok(json.images.every((image) => image.mimeType === 'image/ktx2'));
    assert.equal(json.textures.length, 7);
    assert.ok(imageBytes(glb) > 100_000);
    assert.equal((json.animations ?? []).length, 0);
    assert.ok(json.extensionsRequired?.includes('EXT_meshopt_compression'));
    assert.ok(json.extensionsRequired?.includes('KHR_texture_basisu'));
    assert.ok(json.extensionsRequired?.includes('KHR_mesh_quantization'));
    assert.ok(json.extensionsUsed?.includes('KHR_materials_specular'));
  });
}

test('the lite LOD is smaller than the HD maps and both stay under 15 MB', () => {
  const lite = readGlb('ravanplus-noor-lite.glb');
  const hd = readGlb('ravanplus-noor-hd.glb');
  assert.ok(lite.buffer.byteLength < hd.buffer.byteLength);
  assert.ok(imageBytes(lite) < imageBytes(hd));
  assert.ok(hd.buffer.byteLength < 15 * 1024 * 1024);
});

/*
 * The previous CC0 Grab3D woman is kept as the fallback until the premium
 * model is validated on every page and room.
 */
test('the previous production avatar stays as the fallback', () => {
  const glb = readGlb('ravanplus-clinician.glb');
  const json = glb.json;
  assert.equal(glb.buffer.byteLength, 13_013_836);
  assert.equal(json.meshes.length, 1);
  assert.equal(json.skins.length, 1);
  assert.equal(json.skins[0].joints.length, 54);
  assert.equal(json.materials.length, 1);
  assert.equal(json.meshes[0].primitives.length, 1);
  assert.equal(json.meshes[0].primitives[0].targets?.length ?? 0, 0);
  const armature = json.nodes.find((node) => node.name === 'Armature');
  assert.equal((armature as { extras?: Record<string, unknown> } | undefined)?.extras?.license, 'CC0-1.0');
  assert.equal((armature as { extras?: Record<string, unknown> } | undefined)?.extras?.source, 'grab3d.com');
});
