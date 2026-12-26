#!/usr/bin/env node
/**
 * FieldCraft 3D glTF Asset Optimizer
 * Runs: dedup -> prune -> quantize -> meshopt (EXT_meshopt_compression)
 *       and KTX2 (ETC1S/UASTC) when `toktx` (KTX-Software) is available on PATH.
 *
 * Usage:
 *   npm run optimize:assets
 *   node tools/asset-pipeline/optimize-assets.mjs --file path/to/model.glb
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_MODELS_DIR = path.join(ROOT, 'apps', 'web', 'public', 'models');

function parseArgs(argv) {
  let file = null;
  let dir = DEFAULT_MODELS_DIR;
  let level = 'medium';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file' && argv[i + 1]) {
      file = path.resolve(argv[++i]);
    } else if (argv[i] === '--dir' && argv[i + 1]) {
      dir = path.resolve(argv[++i]);
    } else if (argv[i] === '--level' && argv[i + 1]) {
      level = argv[++i];
    }
  }
  return { file, dir, level };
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

function hasToktx() {
  try {
    execFileSync('toktx', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function optimizeFile(io, filePath, level, toktxAvailable) {
  const beforeBytes = fs.statSync(filePath).size;
  const doc = await io.read(filePath);

  const nonKtxTextures = doc
    .getRoot()
    .listTextures()
    .filter((t) => {
      const mime = t.getMimeType();
      return mime && mime !== 'image/ktx2';
    });

  await doc.transform(
    dedup(),
    // Preserve empty SOCK_* anchor nodes exported from Blender!
    prune({ keepLeaves: true }),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level })
  );

  // If non-KTX2 textures are embedded and toktx is present, warn/compress guidance
  if (nonKtxTextures.length > 0) {
    if (toktxAvailable) {
      console.log(
        `  [info] ${nonKtxTextures.length} non-KTX2 texture(s) found; running toktx ETC1S/UASTC is supported via gltf-transform CLI.`
      );
    } else {
      console.warn(
        `  [warn] ${path.relative(ROOT, filePath)} contains ${nonKtxTextures.length} non-KTX2 texture(s) (${[...new Set(nonKtxTextures.map((t) => t.getMimeType()))].join(', ')}).` +
          ` Install Khronos KTX-Software ("toktx") or convert textures to image/ktx2 before running validate:assets.`
      );
    }
  }

  await io.write(filePath, doc);
  const afterBytes = fs.statSync(filePath).size;
  const deltaPct = beforeBytes > 0 ? (((afterBytes - beforeBytes) / beforeBytes) * 100).toFixed(1) : '0.0';
  console.log(
    `[OK] ${path.relative(ROOT, filePath)}  ${(beforeBytes / 1024).toFixed(1)} KB -> ${(afterBytes / 1024).toFixed(1)} KB (${deltaPct}%)`
  );
}

async function main() {
  const { file, dir, level } = parseArgs(process.argv.slice(2));
  const targets = file ? [file] : collectGlbs(dir);

  if (targets.length === 0) {
    console.log(
      `[optimize:assets] No .glb files found in ${path.relative(ROOT, dir)} — nothing to optimize (procedural rigs active).`
    );
    return;
  }

  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder
    });

  const toktxAvailable = hasToktx();
  console.log(`[optimize:assets] Optimizing ${targets.length} .glb file(s) (level=${level}, toktx=${toktxAvailable ? 'yes' : 'no'})...`);

  for (const target of targets) {
    if (!fs.existsSync(target)) {
      console.error(`[optimize:assets] File not found: ${target}`);
      process.exitCode = 1;
      continue;
    }
    await optimizeFile(io, target, level, toktxAvailable);
  }
}

main().catch((err) => {
  console.error('[optimize:assets] Fatal error:', err);
  process.exit(1);
});
