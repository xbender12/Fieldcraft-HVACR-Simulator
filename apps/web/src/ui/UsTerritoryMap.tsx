import { useEffect, useState } from 'preact/hooks';
import {
  CareerProfile,
  UsCityProfile,
  UsDistrictId
} from '@hvac/schema';
import {
  canRelocateToCity,
  DEFAULT_CAREER_CITY_ID,
  formatWeatherMoodLabel,
  generateShareableSeed,
  getCitiesInDistrict,
  getUsCityById,
  getUsDistrictById,
  getWeatherSurgeInfo,
  normalizeSeedCode,
  US_CITIES,
  US_CLIMATE_DISTRICTS
} from '@hvac/sim-career';

interface Props {
  mode: 'new_career' | 'relocate';
  profile: CareerProfile;
  embedded?: boolean;
  onSelectCity: (cityId: string, customMasterSeed?: string) => void;
  onClose?: () => void;
}

/**
 * Stylized contiguous U.S. district polygons mapped strictly to `0 0 960 600` viewBox.
 * Shared seam vertices prevent visual gaps between adjacent climate regions.
 */
const DISTRICT_PATHS: Record<UsDistrictId, string> = {
  pacific_marine:
    'M 96,78 L 166,86 L 170,174 L 166,246 L 174,296 L 146,356 L 122,366 L 106,338 L 90,288 L 78,224 L 84,152 Z',
  high_altitude_rockies:
    'M 166,86 L 418,92 L 414,228 L 404,306 L 314,304 L 222,302 L 174,296 L 166,246 L 170,174 Z',
  desert_southwest:
    'M 122,366 L 146,356 L 174,296 L 222,302 L 314,304 L 404,306 L 392,398 L 390,446 L 328,448 L 284,468 L 210,456 L 154,424 L 130,394 Z',
  cold_northeast_midwest:
    'M 418,92 L 548,96 L 598,118 L 628,116 L 656,142 L 690,148 L 732,140 L 792,130 L 848,112 L 888,108 L 892,146 L 866,174 L 838,196 L 814,234 L 784,264 L 738,274 L 688,276 L 620,276 L 568,284 L 484,282 L 414,268 L 414,228 Z',
  southeast_piedmont:
    'M 568,284 L 620,276 L 688,276 L 738,274 L 784,264 L 816,282 L 824,316 L 796,354 L 758,388 L 722,396 L 672,394 L 622,388 L 580,382 L 568,334 Z',
  humid_gulf_south:
    'M 414,268 L 484,282 L 568,284 L 568,334 L 580,382 L 622,388 L 672,394 L 722,396 L 758,388 L 782,428 L 800,486 L 790,522 L 760,524 L 742,478 L 718,448 L 664,442 L 616,456 L 588,468 L 550,456 L 502,472 L 466,518 L 434,514 L 410,468 L 390,446 L 392,398 L 404,306 Z'
};

function computeDistrictTransform(zoomViewBox: [number, number, number, number] | null): string {
  if (!zoomViewBox) return 'translate(0%, 0%) scale(1)';
  const [vx, vy, vw, vh] = zoomViewBox;
  const cx = vx + vw / 2;
  const cy = vy + vh / 2;
  const scale = Math.min(2.35, Math.max(1.45, Math.min(960 / vw, 600 / vh) * 0.86));
  const txPct = ((480 - cx) / 960) * 100 * scale;
  const tyPct = ((300 - cy) / 600) * 100 * scale;
  return `translate(${txPct.toFixed(2)}%, ${tyPct.toFixed(2)}%) scale(${scale.toFixed(3)})`;
}

function renderDifficultyPips(difficulty: number, colorHex: string) {
  return (
    <span class="diff-pips" aria-label={`Difficulty ${difficulty} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          class={`diff-pip ${n <= difficulty ? 'filled' : ''}`}
          style={n <= difficulty ? { background: colorHex } : undefined}
        />
      ))}
    </span>
  );
}

/**
 * Interactive color-coded 6-district U.S. Climate Territory Map with smooth district zoom
 * and an anchored lower City Stats Drawer (never a center blocking popup).
 */
export function UsTerritoryMap({
  mode,
  profile,
  embedded = false,
  onSelectCity,
  onClose
}: Props) {
  const currentBaseCityId = profile.selectedCityId ?? profile.startingCityId ?? DEFAULT_CAREER_CITY_ID;
  const [activeDistrictId, setActiveDistrictId] = useState<UsDistrictId | null>(null);
  const [hoveredDistrictId, setHoveredDistrictId] = useState<UsDistrictId | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string>(currentBaseCityId);
  const [careerSeedInput, setCareerSeedInput] = useState<string>(
    profile.masterSeed ?? generateShareableSeed(getUsCityById(currentBaseCityId).stateCode)
  );
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!US_CITIES.some((c) => c.id === selectedCityId)) {
      setSelectedCityId(currentBaseCityId);
    }
  }, [currentBaseCityId, selectedCityId]);

  const activeDistrict = activeDistrictId ? getUsDistrictById(activeDistrictId) : null;
  const selectedCity: UsCityProfile = getUsCityById(selectedCityId);
  const selectedDistrict = getUsDistrictById(selectedCity.districtId);
  const relocCheck = canRelocateToCity(profile, selectedCity.id);
  const isCurrentBase = selectedCity.id === currentBaseCityId;
  const activeWeather =
    profile.activeWeather && profile.activeWeather.cityId === selectedCity.id
      ? profile.activeWeather
      : null;
  const weatherSurge = activeWeather ? getWeatherSurgeInfo(activeWeather.weather) : { surgePct: 0 };

  const mapTransform = computeDistrictTransform(activeDistrict?.zoomViewBox ?? null);
  const zoomScaleFactor = activeDistrict ? 0.62 : 1;

  const handleOpenDistrict = (districtId: UsDistrictId) => {
    setActiveDistrictId(districtId);
    setFeedbackMsg(null);
    if (selectedCity.districtId !== districtId) {
      const cities = getCitiesInDistrict(districtId);
      if (cities[0]) setSelectedCityId(cities[0].id);
    }
  };

  const handlePickCity = (city: UsCityProfile) => {
    setSelectedCityId(city.id);
    setFeedbackMsg(null);
    if (!activeDistrictId) {
      setActiveDistrictId(city.districtId);
    }
  };

  const handleConfirmCta = () => {
    if (mode === 'relocate') {
      if (!relocCheck.allowed) {
        setFeedbackMsg(relocCheck.reason);
        return;
      }
      onSelectCity(selectedCity.id);
      setFeedbackMsg(`Relocated base to ${selectedCity.name}, ${selectedCity.stateCode}!`);
      return;
    }
    onSelectCity(
      selectedCity.id,
      mode === 'new_career' ? normalizeSeedCode(careerSeedInput, selectedCity.stateCode) : undefined
    );
  };

  const ctaDisabled = mode === 'relocate' && !relocCheck.allowed;
  const ctaLabel =
    mode === 'new_career'
      ? `Start Career Here (${selectedCity.name}, ${selectedCity.stateCode})`
      : isCurrentBase
        ? 'Current Base'
        : relocCheck.allowed
          ? `Relocate to ${selectedCity.name}`
          : `Requires ${relocCheck.requiredRank ?? 'Higher Rank'}`;

  const body = (
    <div
      class={`territory-shell ${embedded ? 'embedded' : 'fullscreen'}`}
      data-testid="us-territory-map"
      onClick={(ev) => ev.stopPropagation()}
    >
      {/* Top Bar */}
      <div class="territory-header">
        <div>
          <div class="territory-title">
            {mode === 'new_career' ? 'Choose Your Starting U.S. Territory' : 'U.S. Climate Districts & Relocation'}
          </div>
          <div class="territory-subtitle">
            6 IECC climate districts • 18 NOAA-verified cities •{' '}
            {mode === 'new_career'
              ? 'All 18 cities open on New Career — real-world climate physics only'
              : `Rank: ${profile.rank} (${profile.xp.toLocaleString()} XP) • Base: ${getUsCityById(currentBaseCityId).name}, ${getUsCityById(currentBaseCityId).stateCode}`}
          </div>
        </div>
        <div class="territory-header-actions">
          {activeDistrict && (
            <button
              type="button"
              class="territory-back-btn"
              data-testid="territory-back-btn"
              onClick={() => setActiveDistrictId(null)}
            >
              ← Back to U.S. Map
            </button>
          )}
          {!embedded && onClose && (
            <button type="button" onClick={onClose}>
              Close [Esc]
            </button>
          )}
        </div>
      </div>

      {/* Quick District Chips */}
      <div class="territory-district-chips" role="tablist" aria-label="U.S. Climate Districts">
        <button
          type="button"
          class={`district-chip ${activeDistrictId === null ? 'active' : ''}`}
          onClick={() => setActiveDistrictId(null)}
        >
          All U.S. (6)
        </button>
        {US_CLIMATE_DISTRICTS.map((d) => (
          <button
            key={d.id}
            type="button"
            data-testid={`district-chip-${d.id}`}
            class={`district-chip ${activeDistrictId === d.id ? 'active' : ''}`}
            style={{ '--d-color': d.colorHex, '--d-accent': d.accentHex } as Record<string, string>}
            onClick={() => handleOpenDistrict(d.id)}
          >
            <span class="district-dot" style={{ background: d.accentHex }} />
            <span>{d.shortName}</span>
          </button>
        ))}
      </div>

      {/* Zoomable SVG Map Viewport */}
      <div class="territory-map-stage">
        <div
          class="territory-map-transform"
          style={{ transform: mapTransform }}
        >
          <svg
            viewBox="0 0 960 600"
            class="territory-svg"
            role="img"
            aria-label="Color-coded U.S. climate districts map"
          >
            <defs>
              <filter id="territory-glow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#ffffff" floodOpacity="0.35" />
              </filter>
            </defs>

            {/* Subtle ocean grid lines */}
            <g opacity="0.16" stroke="#64748b" strokeWidth="1">
              {[120, 240, 360, 480].map((y) => (
                <line key={y} x1="24" y1={y} x2="936" y2={y} strokeDasharray="4 8" />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line key={x} x1={x} y1="30" x2={x} y2="570" strokeDasharray="4 8" />
              ))}
            </g>

            {/* 6 Color-Coded Climate District Polygons */}
            {US_CLIMATE_DISTRICTS.map((dist) => {
              const isActive = activeDistrictId === dist.id;
              const isHovered = hoveredDistrictId === dist.id;
              const dimmed = activeDistrictId !== null && !isActive;
              const pillW = Math.max(116, Math.max(dist.shortName.length * 7.5, (`IECC ${dist.ieccZones}`).length * 6.2) + 20);
              return (
                <g
                  key={dist.id}
                  data-testid={`district-poly-${dist.id}`}
                  class={`district-group ${isActive ? 'active' : ''} ${dimmed ? 'dimmed' : ''}`}
                  onMouseEnter={() => setHoveredDistrictId(dist.id)}
                  onMouseLeave={() => setHoveredDistrictId(null)}
                  onClick={() => handleOpenDistrict(dist.id)}
                >
                  <path
                    d={DISTRICT_PATHS[dist.id]}
                    fill={dist.colorHex}
                    fill-opacity={dimmed ? 0.24 : isActive ? 0.88 : isHovered ? 0.82 : 0.68}
                    stroke={isActive || isHovered ? dist.accentHex : 'rgba(15, 23, 42, 0.92)'}
                    stroke-width={isActive ? 3.5 : isHovered ? 3 : 2.2}
                    stroke-linejoin="round"
                    filter={isActive ? 'url(#territory-glow)' : undefined}
                  />
                  {!activeDistrictId && (
                    <g pointer-events="none" transform={`translate(${dist.labelPos[0]}, ${dist.labelPos[1]})`}>
                      <rect
                        x={-pillW / 2}
                        y="-16"
                        width={pillW}
                        height="31"
                        rx="6"
                        fill="rgba(15, 23, 42, 0.84)"
                        stroke={dist.accentHex}
                        stroke-width="1.2"
                      />
                      <text
                        x="0"
                        text-anchor="middle"
                        y="-2"
                        fill="#f8fafc"
                        font-size="11.5"
                        font-weight="800"
                      >
                        {dist.shortName}
                      </text>
                      <text
                        x="0"
                        text-anchor="middle"
                        y="10.5"
                        fill={dist.accentHex}
                        font-size="9"
                        font-weight="700"
                      >
                        IECC {dist.ieccZones}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Clickable City Pins */}
            {US_CITIES.map((city) => {
              const dist = getUsDistrictById(city.districtId);
              const inActiveDistrict = activeDistrictId === null || activeDistrictId === city.districtId;
              const isSelected = selectedCity.id === city.id;
              const isBase = currentBaseCityId === city.id;
              const [px, py] = city.mapPin;
              const r = (isSelected ? 8.5 : 6.2) * zoomScaleFactor;
              const showLabel = activeDistrictId !== null && inActiveDistrict;
              const labelOffsetY = city.id === 'phoenix_az' ? 20 : -16;
              const cityLabel = `${isBase ? '★ ' : ''}${city.name}, ${city.stateCode}`;
              const cityPillW = Math.max(108, cityLabel.length * 7.2 + 22);

              return (
                <g
                  key={city.id}
                  data-testid={`city-pin-${city.id}`}
                  class={`city-pin ${inActiveDistrict ? '' : 'dimmed'} ${isSelected ? 'selected' : ''}`}
                  transform={`translate(${px}, ${py})`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handlePickCity(city);
                  }}
                >
                  <circle
                    r={Math.max(14, r * 2.2)}
                    fill="transparent"
                    pointer-events="all"
                  />
                  {isSelected && (
                    <circle
                      r={r * 1.9}
                      fill="none"
                      stroke="#fde68a"
                      stroke-width={2 * zoomScaleFactor}
                      class="city-pin-pulse"
                      pointer-events="none"
                    />
                  )}
                  <circle
                    r={r}
                    fill={isBase ? '#10b981' : isSelected ? '#fde68a' : '#f8fafc'}
                    stroke="#0f172a"
                    stroke-width={2.2 * zoomScaleFactor}
                    pointer-events="none"
                  />
                  {showLabel && (
                    <g
                      pointer-events="all"
                      style={{ cursor: 'pointer' }}
                      transform={`translate(0, ${labelOffsetY * zoomScaleFactor}) scale(${zoomScaleFactor})`}
                    >
                      <rect
                        x={-cityPillW / 2}
                        y="-13"
                        width={cityPillW}
                        height="22"
                        rx="5"
                        fill="rgba(15, 23, 42, 0.94)"
                        stroke={isSelected ? '#fde68a' : dist.accentHex}
                        stroke-width={isSelected ? 1.8 : 1.1}
                      />
                      <text
                        x="0"
                        text-anchor="middle"
                        y="2"
                        fill={isSelected ? '#fef3c7' : '#f8fafc'}
                        font-size="11.5"
                        font-weight="800"
                      >
                        {cityLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Floating Zoom Legend */}
        {!activeDistrict && (
          <div class="territory-map-hint">
            Click any colored district to zoom in, or click a city dot directly
          </div>
        )}
        {activeDistrict && (
          <div class="territory-zoom-badge" style={{ borderColor: activeDistrict.accentHex }}>
            <span class="district-dot" style={{ background: activeDistrict.accentHex }} />
            <b>{activeDistrict.name}</b> — {getCitiesInDistrict(activeDistrict.id).length} Cities
          </div>
        )}
      </div>

      {/* Anchored Lower City Stats Drawer (NOT a center blocking popup) */}
      <div class="city-stats-drawer" data-testid="city-stats-drawer">
        <div class="drawer-head">
          <div class="drawer-title-group">
            <h3 class="drawer-city-name">
              {selectedCity.name}, {selectedCity.stateCode}
            </h3>
            <span
              class="drawer-district-badge"
              style={{
                background: `${selectedDistrict.colorHex}33`,
                borderColor: selectedDistrict.accentHex,
                color: selectedDistrict.accentHex
              }}
            >
              {selectedDistrict.name}
            </span>
            <span class="chip" style={{ fontSize: '10px' }}>IECC {selectedCity.ieccZone}</span>
            <span class="chip" style={{ fontSize: '10px' }}>{selectedCity.elevationFt.toLocaleString()} ft</span>
            {isCurrentBase && <span class="chip green" style={{ fontSize: '10px' }}>CURRENT BASE</span>}
            {activeWeather && (
              <span class={`chip ${weatherSurge.surgePct > 0 ? 'amber' : ''}`} style={{ fontSize: '10px' }}>
                {formatWeatherMoodLabel(activeWeather.weather)} • {activeWeather.ambientTempF}°F
                {weatherSurge.surgePct > 0 ? ` • +${weatherSurge.surgePct}% Surge` : ''}
              </span>
            )}
          </div>
          <div class="drawer-cta-wrap">
            {mode === 'new_career' && (
              <div class="career-seed-picker">
                <input
                  type="text"
                  data-testid="career-seed-input"
                  aria-label="Master Career Seed"
                  class="sandbox-seed-input"
                  style={{ width: '112px' }}
                  value={careerSeedInput}
                  onInput={(ev) => setCareerSeedInput((ev.target as HTMLInputElement).value)}
                />
                <button
                  type="button"
                  style={{ fontSize: '10px', padding: '5px 8px' }}
                  onClick={() => setCareerSeedInput(generateShareableSeed(selectedCity.stateCode))}
                >
                  Random
                </button>
              </div>
            )}
            <button
              type="button"
              data-testid="territory-cta-btn"
              disabled={ctaDisabled}
              class={ctaDisabled ? 'territory-cta locked' : 'primary territory-cta'}
              title={relocCheck.reason}
              onClick={handleConfirmCta}
            >
              {ctaLabel}
            </button>
          </div>
        </div>

        <div class="drawer-grid">
          {/* Seasonal Temps & Humidity */}
          <div class="drawer-panel">
            <div class="drawer-panel-label">Seasonal Temps (NOAA) &amp; Humidity</div>
            <div class="drawer-seasons">
              {(['winter', 'spring', 'summer', 'fall'] as const).map((s) => (
                <div class="season-mini" key={s}>
                  <span class="season-mini-name">{s.slice(0, 3).toUpperCase()}</span>
                  <b>{selectedCity.seasons[s].avgF}°F</b>
                  <span class="season-mini-rh">{selectedCity.seasons[s].humidityPct}% RH</span>
                </div>
              ))}
            </div>
            <div class="drawer-subline">
              Avg RH <b>{selectedCity.avgHumidityPct}%</b> • {selectedCity.commonWeatherSummary}
            </div>
          </div>

          {/* Economy & Real-World Difficulty */}
          <div class="drawer-panel">
            <div class="drawer-panel-label">Regional Pay (BLS) &amp; Real-World Difficulty</div>
            <div class="drawer-econ-row">
              <div class="econ-stat">
                <span>Wage Mult</span>
                <b style={{ color: '#6ee7b7' }}>{selectedCity.payMultiplier.toFixed(2)}×</b>
              </div>
              <div class="econ-stat">
                <span>Difficulty ({selectedCity.difficulty}/5)</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {renderDifficultyPips(selectedCity.difficulty, selectedDistrict.accentHex)}
                  <b>{selectedCity.difficultyLabel}</b>
                </div>
              </div>
            </div>
            <div class="drawer-subline">{selectedCity.difficultyReason}</div>
          </div>

          {/* Dominant Regional Faults */}
          <div class="drawer-panel">
            <div class="drawer-panel-label">Dominant Regional Faults</div>
            <div class="drawer-fault-pills">
              {selectedCity.dominantFaultLabels.map((lbl) => (
                <span key={lbl} class="drawer-fault-pill">{lbl}</span>
              ))}
            </div>
            <div class="drawer-subline">
              {feedbackMsg
                ? feedbackMsg
                : mode === 'relocate' && !isCurrentBase
                  ? relocCheck.reason
                  : 'Real weather & elevation physics only — zero stricter grading penalties.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (embedded) return body;

  return (
    <div class="modal-backdrop territory-backdrop" onClick={onClose}>
      {body}
    </div>
  );
}
