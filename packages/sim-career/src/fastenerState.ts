import { ApplianceDef, PartFastenerRef } from '@hvac/schema';

export interface RemovableFastenerGroup {
  partId: string;
  displayName: string;
  fastenerSocketNames: string[];
  headTypes: PartFastenerRef['headType'][];
  fasteners: PartFastenerRef[];
}

export interface AssemblyState {
  removedFastenerSockets: Set<string>;
  removedPartIds: Set<string>;
}

export interface AssemblyActionResult {
  ok: boolean;
  reason?: string;
}

/**
 * Extracts every removable part/panel with `requiredFasteners` directly from an ApplianceDef
 * so career integrity checks, UI guidance, and 3D rigs share one data-driven contract.
 */
export function getRemovableFastenerGroups(appliance: ApplianceDef): RemovableFastenerGroup[] {
  const groups: RemovableFastenerGroup[] = [];
  for (const part of appliance.parts) {
    if (part.requiredFasteners.length === 0) continue;
    groups.push({
      partId: part.id,
      displayName: part.displayName ?? part.id,
      fastenerSocketNames: part.requiredFasteners.map((f) => f.socketName),
      headTypes: part.requiredFasteners.map((f) => f.headType),
      fasteners: [...part.requiredFasteners]
    });
  }
  return groups;
}

export function createAssemblyState(): AssemblyState {
  return {
    removedFastenerSockets: new Set<string>(),
    removedPartIds: new Set<string>()
  };
}

function findFastenerOwner(appliance: ApplianceDef, socketName: string) {
  for (const part of appliance.parts) {
    if (part.requiredFasteners.some((f) => f.socketName === socketName)) {
      return part;
    }
  }
  return undefined;
}

export function removeFastener(
  appliance: ApplianceDef,
  state: AssemblyState,
  socketName: string
): AssemblyActionResult {
  const owner = findFastenerOwner(appliance, socketName);
  if (!owner) {
    return { ok: false, reason: `Unknown fastener socket: ${socketName}` };
  }
  state.removedFastenerSockets.add(socketName);
  return { ok: true };
}

export function removePart(
  appliance: ApplianceDef,
  state: AssemblyState,
  partId: string
): AssemblyActionResult {
  const part = appliance.parts.find((p) => p.id === partId);
  if (!part) {
    return { ok: false, reason: `Unknown part ID: ${partId}` };
  }
  const blocker = part.blockedByPartIds.find((bid) => !state.removedPartIds.has(bid));
  if (blocker) {
    return { ok: false, reason: `Blocked by installed part: ${blocker}` };
  }
  const remainingFasteners = part.requiredFasteners.filter(
    (f) => !state.removedFastenerSockets.has(f.socketName)
  );
  if (remainingFasteners.length > 0) {
    return {
      ok: false,
      reason: `Cannot remove ${part.displayName ?? part.id}: ${remainingFasteners.length} fastener(s) still installed.`
    };
  }
  state.removedPartIds.add(partId);
  return { ok: true };
}

export function reinstallPart(
  appliance: ApplianceDef,
  state: AssemblyState,
  partId: string
): AssemblyActionResult {
  const part = appliance.parts.find((p) => p.id === partId);
  if (!part) {
    return { ok: false, reason: `Unknown part ID: ${partId}` };
  }
  state.removedPartIds.delete(partId);
  return { ok: true };
}

export function reinstallFastener(
  appliance: ApplianceDef,
  state: AssemblyState,
  socketName: string
): AssemblyActionResult {
  const owner = findFastenerOwner(appliance, socketName);
  if (!owner) {
    return { ok: false, reason: `Unknown fastener socket: ${socketName}` };
  }
  if (state.removedPartIds.has(owner.id)) {
    return {
      ok: false,
      reason: `Cannot reinstall ${socketName}: seat ${owner.displayName ?? owner.id} back on the unit first.`
    };
  }
  state.removedFastenerSockets.delete(socketName);
  return { ok: true };
}

export function buildFastenerManifestCounts(
  appliance: ApplianceDef,
  state: AssemblyState
): { fastenersRequired: number; fastenersInstalled: number; panelsReinstalled: boolean } {
  const groups = getRemovableFastenerGroups(appliance);
  let fastenersRequired = 0;
  let fastenersRemoved = 0;
  let panelsReinstalled = true;
  for (const g of groups) {
    fastenersRequired += g.fastenerSocketNames.length;
    for (const sock of g.fastenerSocketNames) {
      if (state.removedFastenerSockets.has(sock)) fastenersRemoved += 1;
    }
    if (state.removedPartIds.has(g.partId)) {
      panelsReinstalled = false;
    }
  }
  return {
    fastenersRequired,
    fastenersInstalled: Math.max(0, fastenersRequired - fastenersRemoved),
    panelsReinstalled
  };
}
