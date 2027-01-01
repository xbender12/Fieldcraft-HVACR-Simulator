import { useEffect, useRef, useState } from 'preact/hooks';
import type { GeneratedPropertyLot } from '@hvac/sim-career';

interface Props {
  lot: GeneratedPropertyLot | null;
  playerPose: { x: number; z: number; yaw: number } | null;
  gateOpen: boolean;
  doorUnlocked: boolean;
  bins: Array<{ id: string; x: number; z: number; propId: string }>;
  embedded?: boolean;
  onClose?: () => void;
}

/**
 * Responsive Color-Coded 2D Property Map rendered directly from `GeneratedPropertyLot`.
 * Works both embedded inside `Tablet → Property Map` and standalone via `Map [M]`.
 */
export function PropertyMapPanel({
  lot,
  playerPose,
  gateOpen,
  doorUnlocked,
  bins,
  embedded = false,
  onClose
}: Props) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopySeed = () => {
    if (!lot) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    const text = lot.propertySeed;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {
        // Clipboard permission denied fallback still shows feedback cleanly
      });
    }
    setCopied(true);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1600);
  };

  if (!lot) {
    return (
      <div class={`propmap-panel ${embedded ? 'embedded' : 'modal'}`} data-testid="property-map-panel">
        <div class="propmap-head">
          <div>
            <h3>2D Property Map</h3>
            <span class="propmap-sub">Guided tutorial lot (fixed training pad)</span>
          </div>
          {!embedded && onClose && (
            <button type="button" onClick={onClose}>Close [M]</button>
          )}
        </div>
        <div class="propmap-empty">
          Guided tutorials use a fixed open training layout with no entry obstacles. Switch to <b>Sandbox</b> or <b>Daily Dispatch</b> to explore seeded Residential &amp; Commercial properties!
        </div>
      </div>
    );
  }

  // World-to-SVG coordinate projection (top-down X right, Z down toward street)
  const padM = 0.8;
  const vbMinX = lot.lotBounds.minX - padM;
  const vbMinZ = Math.min(-3.4, lot.lotBounds.minZ) - 0.3;
  const vbW = lot.lotBounds.maxX - lot.lotBounds.minX + padM * 2;
  const vbH = lot.streetRect.maxZ - vbMinZ + 0.5;

  const isCommercial = lot.lotKind === 'commercial';
  const entryCleared = isCommercial ? doorUnlocked : gateOpen;
  const px = playerPose?.x ?? lot.spawnPose.x;
  const pz = playerPose?.z ?? lot.spawnPose.z;
  const pYaw = playerPose?.yaw ?? lot.spawnPose.yaw;
  // Heading vector matching FpsController: fwd = (-sin(yaw), -cos(yaw))
  const hx = -Math.sin(pYaw);
  const hz = -Math.cos(pYaw);

  const body = (
    <div class={`propmap-panel ${embedded ? 'embedded' : 'modal'}`} data-testid="property-map-panel">
      <div class="propmap-head">
        <div>
          <h3>{isCommercial ? 'Commercial Site Map' : 'Residential Property Map'}</h3>
          <div class="propmap-meta">
            <span class="chip cyan" data-testid="propmap-seed">{lot.propertySeed}</span>
            <button type="button" class="propmap-copy-btn" data-testid="propmap-copy-seed" onClick={handleCopySeed}>
              {copied ? 'Copied!' : 'Copy Seed'}
            </button>
            {isCommercial && lot.entryObstacle.accessCode && (
              <span class="chip amber" data-testid="propmap-pin">
                PIN: {lot.entryObstacle.accessCode}#
              </span>
            )}
            <span class={`chip ${entryCleared ? 'ok' : 'warn'}`}>
              {isCommercial
                ? doorUnlocked
                  ? 'Door Unlocked'
                  : 'Door Locked'
                : gateOpen
                  ? 'Gate Open'
                  : 'Gate Latched'}
            </span>
          </div>
        </div>
        {!embedded && onClose && (
          <button type="button" onClick={onClose}>Close [M]</button>
        )}
      </div>

      <div class="propmap-svg-wrap">
        <svg
          class="propmap-svg"
          viewBox={`${vbMinX} ${vbMinZ} ${vbW} ${vbH}`}
          role="img"
          aria-label={`2D Property Map for seed ${lot.propertySeed}`}
        >
          {/* Open yard / lot ground */}
          <rect
            x={lot.lotBounds.minX}
            y={lot.lotBounds.minZ}
            width={lot.lotBounds.maxX - lot.lotBounds.minX}
            height={lot.lotBounds.maxZ - lot.lotBounds.minZ}
            fill={lot.districtId === 'desert_southwest' ? '#c8a97e' : '#6c8f52'}
            opacity="0.34"
            rx="0.2"
          />

          {/* Street */}
          <rect
            x={lot.streetRect.minX}
            y={lot.streetRect.minZ}
            width={lot.streetRect.maxX - lot.streetRect.minX}
            height={lot.streetRect.maxZ - lot.streetRect.minZ}
            fill="#334155"
          />
          <text
            x="0"
            y={(lot.streetRect.minZ + lot.streetRect.maxZ) * 0.5 + 0.16}
            fill="#cbd5e1"
            font-size="0.48"
            text-anchor="middle"
            font-weight="700"
            letter-spacing="0.08"
          >
            {isCommercial ? 'LOADING ALLEY / STREET' : 'RESIDENTIAL STREET'}
          </text>

          {/* Driveway */}
          <rect
            x={lot.drivewayRect.minX}
            y={lot.drivewayRect.minZ}
            width={lot.drivewayRect.maxX - lot.drivewayRect.minX}
            height={lot.drivewayRect.maxZ - lot.drivewayRect.minZ}
            fill={isCommercial ? '#64748b' : '#94a3b8'}
            stroke="#e2e8f0"
            stroke-width="0.06"
          />

          {/* Walkable Path */}
          {lot.walkwayRects.map((w) => (
            <rect
              key={w.id}
              x={w.minX}
              y={w.minZ}
              width={w.maxX - w.minX}
              height={w.maxZ - w.minZ}
              fill="rgba(251, 191, 36, 0.28)"
              stroke="#fbbf24"
              stroke-width="0.06"
              stroke-dasharray="0.22 0.14"
            />
          ))}

          {/* Garden Beds */}
          {lot.gardenBeds.map((b) => (
            <rect
              key={b.id}
              x={b.rect.minX}
              y={b.rect.minZ}
              width={b.rect.maxX - b.rect.minX}
              height={b.rect.maxZ - b.rect.minZ}
              fill="rgba(34, 197, 94, 0.35)"
              stroke="#86efac"
              stroke-width="0.07"
              rx="0.08"
            />
          ))}

          {/* Equipment Work Pad */}
          <rect
            x={lot.workPadRect.minX}
            y={lot.workPadRect.minZ}
            width={lot.workPadRect.maxX - lot.workPadRect.minX}
            height={lot.workPadRect.maxZ - lot.workPadRect.minZ}
            fill="rgba(6, 182, 212, 0.42)"
            stroke="#22d3ee"
            stroke-width="0.09"
            rx="0.08"
          />
          <text
            x={(lot.workPadRect.minX + lot.workPadRect.maxX) * 0.5}
            y={(lot.workPadRect.minZ + lot.workPadRect.maxZ) * 0.5 + 0.12}
            fill="#ecfeff"
            font-size="0.34"
            text-anchor="middle"
            font-weight="700"
          >
            {lot.isPitcoInterior ? 'FRYER' : 'UNIT'}
          </text>

          {/* Building Footprints */}
          {lot.buildingRects.map((b) => (
            <rect
              key={b.id}
              x={b.minX}
              y={b.minZ}
              width={b.maxX - b.minX}
              height={b.maxZ - b.minZ}
              fill="#1e293b"
              stroke="#94a3b8"
              stroke-width="0.08"
            />
          ))}

          {/* Fence Perimeter / Alley Walls */}
          {lot.fenceSegments.map((seg) => (
            <line
              key={seg.id}
              x1={seg.startX}
              y1={seg.startZ}
              x2={seg.endX}
              y2={seg.endZ}
              stroke={isCommercial ? '#cbd5e1' : '#b45309'}
              stroke-width="0.16"
              stroke-linecap="round"
            />
          ))}

          {/* Foliage & Boulders */}
          {lot.props
            .filter((p) => p.layer === 'garden' || p.layer === 'scatter')
            .map((p) => {
              const isTree = p.propId === 'tree_canopy';
              const isRock = p.propId === 'boulder_small';
              const r = isTree ? 0.58 : isRock ? 0.22 : p.propId.startsWith('shrub_') ? 0.30 : 0.18;
              return (
                <circle
                  key={p.id}
                  cx={p.x}
                  cy={p.z}
                  r={r}
                  fill={isRock ? '#9ca3af' : isTree ? '#15803d' : '#4ade80'}
                  opacity={isTree ? 0.78 : 0.72}
                />
              );
            })}

          {/* Service Van */}
          <rect
            x={lot.vanPose.rect.minX}
            y={lot.vanPose.rect.minZ}
            width={lot.vanPose.rect.maxX - lot.vanPose.rect.minX}
            height={lot.vanPose.rect.maxZ - lot.vanPose.rect.minZ}
            fill="#f8fafc"
            stroke="#38bdf8"
            stroke-width="0.1"
            rx="0.24"
          />
          <text
            x={lot.vanPose.x}
            y={lot.vanPose.z + 0.16}
            fill="#0f172a"
            font-size="0.44"
            text-anchor="middle"
            font-weight="800"
          >
            VAN
          </text>

          {/* Entry Gate / Keypad Door */}
          <rect
            x={lot.entryObstacle.x}
            y={lot.entryObstacle.z - 0.18}
            width={lot.entryObstacle.width}
            height={0.36}
            fill={entryCleared ? '#22c55e' : isCommercial ? '#f59e0b' : '#fb923c'}
            stroke="#ffffff"
            stroke-width="0.06"
            rx="0.05"
          />

          {/* Live Clutter Bins */}
          {bins.map((b) => (
            <circle
              key={b.id}
              cx={b.x}
              cy={b.z}
              r={b.propId === 'clutter_bin_b' ? 0.24 : 0.20}
              fill="#f97316"
              stroke="#fff7ed"
              stroke-width="0.05"
            />
          ))}

          {/* Live Player Marker + Heading Arrow */}
          <g transform={`translate(${px}, ${pz})`}>
            <circle r="0.34" fill="#38bdf8" stroke="#ffffff" stroke-width="0.08" />
            <line
              x1="0"
              y1="0"
              x2={hx * 0.72}
              y2={hz * 0.72}
              stroke="#ffffff"
              stroke-width="0.12"
              stroke-linecap="round"
            />
          </g>
        </svg>
      </div>

      <div class="propmap-legend">
        <span><i style={{ background: '#38bdf8' }} /> You</span>
        <span><i style={{ background: '#f8fafc', border: '1px solid #38bdf8' }} /> Service Van</span>
        <span><i style={{ background: '#1e293b' }} /> Building</span>
        <span><i style={{ background: '#94a3b8' }} /> Driveway</span>
        <span><i style={{ background: '#fbbf24' }} /> Path</span>
        <span><i style={{ background: '#22d3ee' }} /> Work Pad</span>
        <span><i style={{ background: '#b45309' }} /> Fence</span>
        <span><i style={{ background: entryCleared ? '#22c55e' : '#f59e0b' }} /> {isCommercial ? 'Keypad Door' : 'Gate'}</span>
        <span><i style={{ background: '#4ade80' }} /> Garden / Foliage</span>
        <span><i style={{ background: '#f97316' }} /> Bins</span>
      </div>
    </div>
  );

  if (embedded) return body;
  return (
    <div
      class="propmap-backdrop"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && onClose) onClose();
      }}
    >
      {body}
    </div>
  );
}
