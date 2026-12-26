#!/usr/bin/env node
/**
 * Antigravity PreToolUse shell safety guardrail for FieldCraft 3D.
 * Blocks destructive commands (`rm -rf`, `git push --force`, `git reset --hard`,
 * and recursive forced deletes targeting root/parent/drive paths).
 *
 * Output strictly follows Antigravity protojson PreToolUse contract:
 *   { "decision": "allow" } or { "decision": "deny", "reason": "..." }
 */
import fs from 'node:fs';

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const GUARDRAILS = [
  {
    pattern: /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force|--force\s+--recursive|-r\s+-f|-f\s+-r)\b/i,
    reason: 'Blocked destructive command (`rm -rf`). Use targeted safe file removal instead.'
  },
  {
    pattern: /\bgit\s+push\b[^\r\n]*(--force\b|--force-with-lease\b|(?:^|\s)-f(?:\s|$))/i,
    reason: 'Blocked destructive command (`git push --force`).'
  },
  {
    pattern: /\bgit\s+reset\s+--hard\b/i,
    reason: 'Blocked destructive command (`git reset --hard`).'
  },
  {
    pattern: /\bremove-item\b[^\r\n]*-recurse[^\r\n]*-force[^\r\n]*(?:[a-zA-Z]:\\|\.\.|[\\/]windows|[\\/]users)/i,
    reason: 'Blocked destructive recursive forced Remove-Item targeting a root, parent, or system path.'
  }
];

function main() {
  const payload = readStdinJson();
  const args = payload?.toolCall?.args ?? {};
  const cmdLine = String(args.CommandLine ?? args.commandLine ?? '');

  if (cmdLine) {
    for (const rule of GUARDRAILS) {
      if (rule.pattern.test(cmdLine)) {
        process.stdout.write(JSON.stringify({ decision: 'deny', reason: rule.reason }));
        return;
      }
    }
  }

  process.stdout.write(JSON.stringify({ decision: 'allow' }));
}

main();
