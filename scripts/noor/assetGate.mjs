#!/usr/bin/env node
/*
 * Noor asset gate — measures a GLB against the MetaHuman replacement gates.
 *
 *   node scripts/noor/assetGate.mjs [--json] [--enforce] <file.glb> [...]
 *
 * It has no dependencies and never loads the asset into a browser: it parses
 * the GLB JSON/BIN chunks directly, so it can run in CI on any machine.
 *
 * What it reports for each file:
 *   - triangles, vertices, meshes/primitives, skins, joints, animations
 *   - images: mime type, byte size, width x height (KTX2, PNG, JPEG)
 *   - materials and the glTF material extensions they use
 *   - morph target names, ARKit 01..52 coverage and Persian AA_VI_00..14 coverage
 *   - whether separate eye/cornea, teeth/gums/tongue, hair, lash and brow parts exist
 *
 * With --enforce it exits 1 when a MetaHuman replacement gate fails. The current
 * Rocketbox baseline is expected to fail several gates; without --enforce the
 * command is a report, not a failure.
 */
import { readFileSync } from 'node:fs';
import process from 'node:process';

const EXPECTED_ARKIT = 52;
const EXPECTED_VISEMES = 15;
const GATES = {
  minTriangles: 15_000,
  maxTriangles: 80_000,
  minJoints: 20,
  minLargestTexture: 2048,
  minTexture: 512,
  needKtx2: false,
  needSeparateEyes: true,
  needSeparateMouth: true,
  needSeparateHair: true,
  needArkIt: EXPECTED_ARKIT,
  needVisemes: EXPECTED_VISEMES,
};

function parseArgs(argv) {
  const files = [];
  let json = false;
  let enforce = false;
  let out = null;
  for (const arg of argv) {
    if (arg === '--json') json = true;
    else if (arg === '--enforce') enforce = true;
    else if (arg.startsWith('--out=')) out = arg.slice('--out='.length);
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else files.push(arg);
  }
  return { files, json, enforce, out };
}

function readGlb(file) {
  const data = readFileSync(file);
  if (data.length < 20 || data.readUInt32LE(0) !== 0x46546c67) {
    throw new Error(`${file}: not a GLB (bad magic)`);
  }
  const version = data.readUInt32LE(4);
  if (version !== 2) throw new Error(`${file}: unsupported GLB version ${version}`);
  let offset = 12;
  let jsonChunk = null;
  let binChunk = null;
  while (offset + 8 <= data.length) {
    const length = data.readUInt32LE(offset);
    const type = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    const slice = data.subarray(start, start + length);
    if (type === 0x4e4f534a) jsonChunk = JSON.parse(slice.toString('utf8'));
    else if (type === 0x004e4942) binChunk = slice;
    offset = start + length + ((4 - (length % 4)) % 4);
  }
  if (!jsonChunk) throw new Error(`${file}: no JSON chunk`);
  return { json: jsonChunk, bin: binChunk, bytes: data.length };
}

function imageInfo(image, bin) {
  let bytes = null;
  if (image.bufferView !== undefined && bin) {
    const view = viewOf(image.bufferView);
    if (view) bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  }
  const mime = image.mimeType || (bytes ? sniffMime(bytes) : '') || 'unknown';
  const dims = bytes ? dimensionsOf(bytes, mime) : null;
  return { mime, width: dims?.width ?? null, height: dims?.height ?? null, bytes: bytes?.length ?? 0 };
  function viewOf(index) {
    const view = currentJson?.bufferViews?.[index];
    return view;
  }
}

let currentJson = null;

function sniffMime(bytes) {
  if (
    bytes.length >= 12 &&
    bytes[0] === 0xab &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x58
  ) {
    return 'image/ktx2';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF') return 'image/webp';
  return '';
}

function dimensionsOf(bytes, mime) {
  try {
    if (mime === 'image/ktx2') {
      if (bytes.length < 28) return null;
      // KTX2 header: identifier[12], vkFormat@12, typeSize@16, pixelWidth@20, pixelHeight@24
      return { width: bytes.readUInt32LE(20), height: bytes.readUInt32LE(24) };
    }
    if (mime === 'image/png') {
      if (bytes.length < 24) return null;
      return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    }
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i + 9 < bytes.length) {
        if (bytes[i] !== 0xff) {
          i += 1;
          continue;
        }
        const marker = bytes[i + 1];
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        const length = bytes.readUInt16BE(i + 2);
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
        }
        i += 2 + length;
      }
      return null;
    }
    if (mime === 'image/webp') {
      const kind = bytes.subarray(12, 16).toString('ascii');
      if (kind === 'VP8X' && bytes.length >= 30) {
        return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
      }
      if (kind === 'VP8 ' && bytes.length >= 30) {
        return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
      }
      if (kind === 'VP8L' && bytes.length >= 25) {
        const bits = bytes.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function summarize(file) {
  const { json, bin, bytes } = readGlb(file);
  currentJson = json;
  const accessors = json.accessors ?? [];
  const meshes = json.meshes ?? [];
  const nodes = json.nodes ?? [];
  const materials = json.materials ?? [];
  const textures = json.textures ?? [];
  const images = json.images ?? [];
  const skins = json.skins ?? [];

  let triangles = 0;
  let vertices = 0;
  let primitives = 0;
  const morphNames = new Set();
  let morphTargetSlots = 0;
  for (const mesh of meshes) {
    const names = mesh.extras?.targetNames;
    if (Array.isArray(names)) for (const name of names) if (typeof name === 'string') morphNames.add(name);
    for (const primitive of mesh.primitives ?? []) {
      primitives += 1;
      const mode = primitive.mode ?? 4;
      const position = primitive.attributes?.POSITION;
      const posCount = position !== undefined ? accessors[position]?.count ?? 0 : 0;
      vertices += posCount;
      if (mode === 4) {
        if (primitive.indices !== undefined) {
          triangles += Math.floor((accessors[primitive.indices]?.count ?? 0) / 3);
        } else {
          triangles += Math.floor(posCount / 3);
        }
      }
      const targets = primitive.targets ?? [];
      morphTargetSlots += targets.length;
      const pNames = primitive.extras?.targetNames;
      if (Array.isArray(pNames)) for (const name of pNames) if (typeof name === 'string') morphNames.add(name);
    }
  }

  const akitNumbers = new Set();
  const visemeNumbers = new Set();
  for (const name of morphNames) {
    const ak = /^AK[_-]?(\d{2})(?:[_-]|$)/i.exec(name);
    if (ak) akitNumbers.add(Number(ak[1]));
    const vi = /^AA_VI_(\d{2})(?:[_-]|$)/i.exec(name);
    if (vi) visemeNumbers.add(Number(vi[1]));
  }
  const arkitCoverage = Array.from({ length: EXPECTED_ARKIT }, (_, i) => i + 1).filter((n) =>
    akitNumbers.has(n),
  ).length;
  const visemeCoverage = Array.from({ length: EXPECTED_VISEMES }, (_, i) => i).filter((n) =>
    visemeNumbers.has(n),
  ).length;

  const imageReports = images.map((image) => imageInfo(image, bin));
  const textureReport = {
    count: textures.length,
    images: imageReports,
    largest: Math.max(0, ...imageReports.map((image) => Math.max(image.width ?? 0, image.height ?? 0))),
    smallest: imageReports.length
      ? Math.min(...imageReports.map((image) => Math.min(image.width ?? 0, image.height ?? 0)))
      : 0,
    ktx2: imageReports.filter((image) => image.mime === 'image/ktx2').length,
  };

  const materialExtensions = new Set();
  const materialNames = [];
  for (const material of materials) {
    materialNames.push(material.name ?? '(unnamed)');
    for (const key of Object.keys(material.extensions ?? {})) materialExtensions.add(key);
  }

  /*
   * Parts are detected only from mesh names and material names, never from
   * node/bone names: an "eye" joint does not prove a separate eyeball mesh.
   */
  const partNames = [
    ...meshes.map((mesh) => mesh.name ?? ''),
    ...materialNames,
  ]
    .filter(Boolean)
    .map((name) => name.toLowerCase());
  const hasAny = (pattern) => partNames.some((name) => pattern.test(name));
  const parts = {
    eyes: hasAny(/eye|cornea|eyeball/),
    mouth: hasAny(/teeth|tooth|gums|tongue/),
    hair: hasAny(/hair/),
    lashes: hasAny(/lash/),
    brows: hasAny(/brow/),
  };

  const joints = skins.reduce((sum, skin) => sum + (skin.joints?.length ?? 0), 0);
  const report = {
    file,
    bytes,
    generator: json.asset?.generator ?? '',
    extensionsUsed: json.extensionsUsed ?? [],
    triangles,
    vertices,
    primitives,
    meshes: meshes.length,
    nodes: nodes.length,
    skins: skins.length,
    joints,
    animations: (json.animations ?? []).length,
    materials: materials.length,
    materialNames,
    materialExtensions: [...materialExtensions].sort(),
    textures: textureReport,
    morphTargetSlots,
    morphTargetNames: morphNames.size,
    arkitCoverage,
    visemeCoverage,
    parts,
  };
  report.gates = evaluateGates(report);
  report.passed = report.gates.every((gate) => gate.pass);
  return report;
}

function evaluateGates(report) {
  const gate = (name, pass, detail) => ({ name, pass: Boolean(pass), detail });
  return [
    gate('triangle budget (15k–80k)', report.triangles >= GATES.minTriangles && report.triangles <= GATES.maxTriangles, `${report.triangles}`),
    gate('skeleton joints (≥20)', report.joints >= GATES.minJoints, `${report.joints}`),
    gate('largest texture ≥2048', report.textures.largest >= GATES.minLargestTexture, `${report.textures.largest}`),
    gate('smallest texture ≥512', report.textures.smallest >= GATES.minTexture, `${report.textures.smallest}`),
    gate('KTX2 textures', !GATES.needKtx2 || report.textures.ktx2 > 0, `${report.textures.ktx2} KTX2`),
    gate('separate eyes/cornea', report.parts.eyes, String(report.parts.eyes)),
    gate('separate teeth/gums/tongue', report.parts.mouth, String(report.parts.mouth)),
    gate('separate hair', report.parts.hair, String(report.parts.hair)),
    gate('ARKit 01–52 coverage', report.arkitCoverage >= GATES.needArkIt, `${report.arkitCoverage}/52`),
    gate('Persian AA_VI_00–14 coverage', report.visemeCoverage >= GATES.needVisemes, `${report.visemeCoverage}/15`),
  ];
}

function formatReport(report) {
  const lines = [];
  lines.push(`File: ${report.file} (${report.bytes} bytes)`);
  lines.push(`Generator: ${report.generator || '(not stated)'}`);
  lines.push(`Geometry: ${report.triangles} triangles · ${report.vertices} vertices · ${report.primitives} primitives · ${report.meshes} meshes`);
  lines.push(`Rig: ${report.skins} skins · ${report.joints} joints · ${report.animations} animations`);
  lines.push(`Materials: ${report.materials}${report.materialNames.length ? ` — ${report.materialNames.join(', ')}` : ''}`);
  lines.push(`Material extensions: ${report.materialExtensions.join(', ') || '(none)'}`);
  lines.push(
    `Textures: ${report.textures.count} (${report.textures.ktx2} KTX2), largest ${report.textures.largest}px, smallest ${report.textures.smallest}px`,
  );
  for (const image of report.textures.images) {
    lines.push(`  - ${image.mime} ${image.width ?? '?'}×${image.height ?? '?'} (${image.bytes} bytes)`);
  }
  lines.push(
    `Morph targets: ${report.morphTargetNames} named (${report.morphTargetSlots} slots) · ARKit ${report.arkitCoverage}/52 · Persian visemes ${report.visemeCoverage}/15`,
  );
  lines.push(
    `Separate parts: eyes=${report.parts.eyes} mouth=${report.parts.mouth} hair=${report.parts.hair} lashes=${report.parts.lashes} brows=${report.parts.brows}`,
  );
  lines.push(`Gates: ${report.passed ? 'PASS' : 'FAIL'}`);
  for (const gate of report.gates) {
    lines.push(`  [${gate.pass ? 'PASS' : 'FAIL'}] ${gate.name} — ${gate.detail}`);
  }
  return lines.join('\n');
}

const options = parseArgs(process.argv.slice(2));
if (options.files.length === 0) {
  console.error('usage: node scripts/noor/assetGate.mjs [--json] [--enforce] [--out=path] <file.glb> [...]');
  process.exit(2);
}

const reports = [];
let failed = false;
for (const file of options.files) {
  try {
    const report = summarize(file);
    reports.push(report);
    if (!report.passed) failed = true;
  } catch (error) {
    console.error(`${file}: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}

const output = options.json
  ? JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2)
  : reports.map(formatReport).join('\n\n');
if (options.out) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(options.out, `${output}\n`, 'utf8');
}
console.log(output);

if (options.enforce && failed) {
  console.error('\nOne or more MetaHuman replacement gates failed.');
  process.exit(1);
}
