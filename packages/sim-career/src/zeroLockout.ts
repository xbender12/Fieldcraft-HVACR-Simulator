import { FaultSpec, ToolCategory, ToolDef } from '@hvac/schema';

export interface ZeroLockoutReport {
  valid: boolean;
  violations: Array<{ faultId: string; missingCategory: ToolCategory }>;
}

/**
 * Hard Economy Invariant: Every job fault across all career tiers MUST be 100% completable
 * using strictly Baseline Starter Kit tools (or low-fee shop loaners).
 */
export function verifyZeroLockoutInvariant(
  tools: ToolDef[],
  faults: FaultSpec[]
): ZeroLockoutReport {
  const baselineCats = new Set<ToolCategory>();
  for (const t of tools) {
    if (t.tier === 'baseline') {
      baselineCats.add(t.category);
    }
  }
  // Every baseline tool id referenced by an upgrade must exist and be tier === 'baseline'
  const byId = new Map(tools.map((t) => [t.id, t]));
  const violations: ZeroLockoutReport['violations'] = [];

  for (const t of tools) {
    const base = byId.get(t.zeroLockoutBaselineId);
    if (!base || base.tier !== 'baseline') {
      violations.push({ faultId: `TOOL:${t.id}`, missingCategory: t.category });
    }
  }

  for (const f of faults) {
    for (const req of f.requiredBaselineTools) {
      if (!baselineCats.has(req)) {
        violations.push({ faultId: f.id, missingCategory: req });
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations
  };
}
