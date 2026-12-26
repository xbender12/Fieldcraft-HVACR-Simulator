#!/usr/bin/env node
/**
 * FieldCraft 3D Khronos glTF 2.0 Asset Validator Gate
 * Rejects any .glb with:
 *   1) Any Khronos gltf-validator Severity 0 Error (`numErrors > 0`)
 *   2) Any embedded or referenced texture with MIME type != `image/ktx2`
 *   3) `totalTriangleCount > 25,000` (override with `--max-tris <n>`)
 *
 * Usage:
 *   npm run validate:assets
 *   node tools/asset-pipeline/validate-assets.mjs --file path/to/model.glb --max-tris 25000
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import validator from 'gltf-validator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_MODELS_DIR = path.join(ROOT, 'apps', 'web', 'public', 'models');
const DEFAULT_MAX_TRIS = 25000;

function parseArgs(argv) {
  let file = null;
  let dir = DEFAULT_MODELS_DIR;
  let maxTris = DEFAULT_MAX_TRIS;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file' && argv[i + 1]) {
      file = path.resolve(argv[++i]);
    } else if (argv[i] === '--dir' && argv[i + 1]) {
      dir = path.resolve(argv[++i]);
    } else if (argv[i] === '--max-tris' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) maxTris = n;
    }
  }
  return { file, dir, maxTris };
}

function collectGlbs(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectGlbs(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
      results.push(full);
    }
  }
  return results;
}

/** Extracts the glTF JSON chunk directly from a GLB binary to inspect image MIME types and SOCK_* node names. */
function readGlbJsonChunk(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20) return null;
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) return null; // "glTF"
  const chunkLen = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== 0x4e4f534a || 20 + chunkLen > bytes.byteLength) return null; // "JSON"
  const jsonBytes = bytes.subarray(20, 20 + chunkLen);
  return JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));
}

function countTrianglesFromJson(json) {
  if (!json || !Array.isArray(json.meshes) || !Array.isArray(json.accessors)) return 0;
  let total = 0;
  for (const mesh of json.meshes) {
    for (const prim of mesh.primitives ?? []) {
      const mode = prim.mode ?? 4; // 4 = TRIANGLES
      if (mode !== 4) continue;
      if (typeof prim.indices === 'number' && json.accessors[prim.indices]) {
        total += Math.floor((json.accessors[prim.indices].count ?? 0) / 3);
      } else if (typeof prim.attributes?.POSITION === 'number' && json.accessors[prim.attributes.POSITION]) {
        total += Math.floor((json.accessors[prim.attributes.POSITION].count ?? 0) / 3);
      }
    }
  }
  return total;
}

async function validateFile(filePath, maxTris) {
  const rel = path.relative(ROOT, filePath);
  const bytes = new Uint8Array(fs.readFileSync(filePath));
  const report = await validator.validateBytes(bytes, { uri: path.basename(filePath) });
  const json = readGlbJsonChunk(bytes);

  const errors = [];
  const warnings = [];

  const numErrors = report?.issues?.numErrors ?? 0;
  if (numErrors > 0) {
    const msgs = (report.issues.messages ?? [])
      .filter((m) => m.severity === 0)
      .slice(0, 8)
      .map((m) => `${m.code}: ${m.message}`);
    errors.push(`Khronos gltf-validator reported ${numErrors} error(s): ${msgs.join(' | ')}`);
  }

  const numWarnings = report?.issues?.numWarnings ?? 0;
  if (numWarnings > 0) {
    warnings.push(`${numWarnings} gltf-validator warning(s)`);
  }

  // Enforce KTX2-only embedded/bound textures
  const images = json?.images ?? [];
  const badImages = images.filter((img) => img.mimeType !== 'image/ktx2');
  if (badImages.length > 0) {
    const list = badImages.map((img, idx) => img.name || `image[${idx}](${img.mimeType || 'unknown'})`);
    errors.push(`Non-KTX2 texture(s) rejected: ${list.join(', ')}. Convert all textures to image/ktx2.`);
  }

  // Also check validator resources for non-KTX2 image resources
  for (const res of report?.info?.resources ?? []) {
    if (res.mimeType && res.mimeType.startsWith('image/') && res.mimeType !== 'image/ktx2') {
      errors.push(`Non-KTX2 resource rejected: ${res.pointer ?? 'image'} (${res.mimeType})`);
    }
  }

  const triCount =
    typeof report?.info?.totalTriangleCount === 'number'
      ? report.info.totalTriangleCount
      : countTrianglesFromJson(json);

  if (triCount > maxTris) {
    errors.push(`Triangle budget exceeded: ${triCount.toLocaleString()} tris > ${maxTris.toLocaleString()} max.`);
  }

  const sockNames = (json?.nodes ?? [])
    .map((n) => n.name)
    .filter((n) => typeof n === 'string' && n.startsWith('SOCK_'));

  const status = errors.length === 0 ? 'PASS' : 'FAIL';
  console.log(
    `[${status}] ${rel} | ${(bytes.byteLength / 1024).toFixed(1)} KB | ${triCount.toLocaleString()} tris | ${images.length} img(s) | ${sockNames.length} SOCK_*`
  );
  if (sockNames.length > 0) {
    console.log(`       SOCK_*: ${sockNames.slice(0, 12).join(', ')}${sockNames.length > 12 ? ` (+${sockNames.length - 12} more)` : ''}`);
  }
  for (const w of warnings) console.warn(`       [warn] ${w}`);
  for (const e of errors) console.error(`       [ERROR] ${e}`);

  return errors.length === 0;
}

async function main() {
  const { file, dir, maxTris } = parseArgs(process.argv.slice(2));
  const targets = file ? [file] : collectGlbs(dir);

  if (targets.length === 0) {
    console.log(
      `[validate:assets] No .glb files found in ${path.relative(ROOT, dir)} — gate PASSED (0 errors; procedural rigs active).`
    );
    return;
  }

  let allOk = true;
  for (const target of targets) {
    if (!fs.existsSync(target)) {
      console.error(`[validate:assets] File not found: ${target}`);
      allOk = false;
      continue;
    }
    const ok = await validateFile(target, maxTris);
    if (!ok) allOk = false;
  }

  if (!allOk) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[validate:assets] Fatal error:', err);
  process.exit(1);
});
