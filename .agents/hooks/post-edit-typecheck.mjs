#!/usr/bin/env node
/**
 * Antigravity PostToolUse incremental TypeScript check hook for FieldCraft 3D.
 * Runs `npm run typecheck` whenever a `.ts` or `.tsx` file is edited or written.
 * Skips docs/JSON/CSS edits and errored tool calls to stay fast.
 *
 * Output strictly follows Antigravity protojson PostToolUse contract:
 *   {} or { "overwriteResult": "..." }
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function main() {
  const payload = readStdinJson();
  if (payload?.error) {
    process.stdout.write('{}');
    return;
  }

  const args = payload?.toolCall?.args ?? {};
  const targetPath = String(args.Path ?? args.path ?? args.TargetFile ?? '');
  if (!/\.(?:ts|tsx)$/i.test(targetPath)) {
    process.stdout.write('{}');
    return;
  }

  const isWin = process.platform === 'win32';
  const result = spawnSync(
    isWin ? 'npm.cmd' : 'npm',
    ['run', 'typecheck'],
    {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf8',
      timeout: 55000,
      shell: isWin
    }
  );

  if (result.status === 0) {
    process.stdout.write('{}');
    return;
  }

  const combined = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim();
  const lines = combined.split(/\r?\n/).slice(-35).join('\n');
  process.stdout.write(
    JSON.stringify({
      overwriteResult: `File edited (${path.basename(targetPath)}), but PostToolUse typecheck failed:\n${lines}`
    })
  );
}

main();
