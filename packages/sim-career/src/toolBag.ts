import { ToolDef, WorkmanshipManifest } from '@hvac/schema';

export interface IntegrityCheckResult {
  blocked: boolean;
  blockReasons: string[];
  warnings: string[];
  lostTools: string[];
  leftJumpers: string[];
  trustPenalty: number;
  callbackRiskUsd: number;
}

/**
 * Audits physical workspace integrity before a work order can be closed.
 * Apprentice mode surfaces visual glints/reminders; Journeyman/Master enforces consequences.
 */
export function runWorkspaceIntegrityCheck(
  manifest: WorkmanshipManifest,
  difficulty: 'apprentice' | 'journeyman' | 'master' = 'apprentice'
): IntegrityCheckResult {
  const blockReasons: string[] = [];
  const warnings: string[] = [];

  if (manifest.fastenersInstalled < manifest.fastenersRequired) {
    const missing = manifest.fastenersRequired - manifest.fastenersInstalled;
    blockReasons.push(`${missing} access panel screw(s) still unfastened in magnetic tray.`);
  }
  if (!manifest.panelsReinstalled) {
    blockReasons.push('Removed service access panel is still leaning beside the unit.');
  }
  if (manifest.lotoStillInstalled === true) {
    blockReasons.push('Remove your personal red LOTO padlock from the 60A disconnect before leaving.');
  }
  if (manifest.disconnectClosed === false) {
    blockReasons.push('Reinsert the 60A disconnect pull-out block (ON) to restore customer power.');
  }
  if (manifest.disconnectDoorClosed === false) {
    blockReasons.push('Close the 60A NEMA 3R disconnect box door to weatherproof the enclosure.');
  }
  if (manifest.uninstalledParts && manifest.uninstalledParts.length > 0) {
    blockReasons.push(`Reinstall removed component(s) before closeout: ${manifest.uninstalledParts.join(', ')}.`);
  }
  if ((manifest.componentScrewsMissing ?? 0) > 0) {
    blockReasons.push(`${manifest.componentScrewsMissing} component mounting screw(s) still uninstalled.`);
  }
  if ((manifest.detachedWireCount ?? 0) > 0) {
    blockReasons.push(`${manifest.detachedWireCount} detached wire(s) still dangling inside unit.`);
  }
  if ((manifest.miswiredCount ?? 0) > 0) {
    blockReasons.push(`${manifest.miswiredCount} wire(s) landed on the wrong terminal — check your reference photo or ladder!`);
  }

  const lostTools = [...manifest.toolsLeftInUnit];
  const leftJumpers = [...manifest.jumpersLeftInUnit];
  let trustPenalty = 0;
  let callbackRiskUsd = 0;

  if (lostTools.length > 0) {
    if (difficulty === 'apprentice') {
      blockReasons.push(`Stow active tool(s) back into your tool bag before leaving: ${lostTools.join(', ')}.`);
    } else {
      warnings.push(`Lost tool(s) left inside/beside unit: ${lostTools.join(', ')}.`);
      trustPenalty += lostTools.length * 4;
      callbackRiskUsd += lostTools.length * 45;
    }
  }
  if (leftJumpers.length > 0) {
    warnings.push(`CRITICAL: Test jumper left clipped in circuit (${leftJumpers.join(', ')})!`);
    trustPenalty += 12;
    callbackRiskUsd += 180;
  }
  if (manifest.maxSpadeResistanceOhm > 0.5) {
    warnings.push(
      `Partially seated spade terminal (${manifest.maxSpadeResistanceOhm.toFixed(2)} Ω) risks overheating.`
    );
  }
  if (manifest.epaLeakLogRequired && !manifest.epaLeakLogSubmitted) {
    warnings.push('Missing 2026 EPA 40 CFR 84.106 leak-rate record for ≥15 lb HFC appliance.');
  }

  const blocked = difficulty === 'apprentice' ? blockReasons.length > 0 : false;
  if (difficulty !== 'apprentice' && blockReasons.length > 0) {
    warnings.push(...blockReasons);
    trustPenalty += blockReasons.length * 5;
    callbackRiskUsd += 120;
  }

  return {
    blocked,
    blockReasons,
    warnings,
    lostTools,
    leftJumpers,
    trustPenalty,
    callbackRiskUsd
  };
}

export function getMaxQuickPocketsForBag(bagTool: ToolDef | undefined): number {
  return bagTool?.capabilities.quickPockets ?? 1;
}
