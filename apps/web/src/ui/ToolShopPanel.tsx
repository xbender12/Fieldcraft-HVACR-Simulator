import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CareerProfile, CAREER_RANK_THRESHOLDS, ToolDef } from '@hvac/schema';
import { getShopCatalogTools } from '@hvac/catalog';
import {
  getShopCategoryForTool,
  meetsRankRequirement,
  SHOP_CATEGORY_LABELS,
  ShopCategoryFilter,
  TOOL_PERK_SUMMARIES
} from '@hvac/sim-career';
import { getToolShopStage } from '../render/toolShopStage.js';

interface Props {
  profile: CareerProfile;
  onBuyTool: (toolId: string) => void;
  onEquipTool: (toolId: string) => void;
  onAudioCue?: (cue: 'shop_buy' | 'shop_equip') => void;
}

const FILTER_TABS: ShopCategoryFilter[] = ['all', 'drivers', 'meters', 'manifolds', 'specialty'];

function rankMinXp(rankName: string): number {
  return CAREER_RANK_THRESHOLDS.find((r) => r.rank === rankName)?.minXp ?? 0;
}

export function ToolShopPanel({ profile, onBuyTool, onEquipTool, onAudioCue }: Props) {
  const showcaseTools = useMemo(() => getShopCatalogTools(), []);
  const [category, setCategory] = useState<ShopCategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(showcaseTools[0]?.id ?? 'driver_manual_5_16');
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const filteredTools = useMemo(() => {
    if (category === 'all') return showcaseTools;
    return showcaseTools.filter((t) => getShopCategoryForTool(t) === category);
  }, [category, showcaseTools]);

  const selectedTool: ToolDef | undefined = useMemo(() => {
    return (
      filteredTools.find((t) => t.id === selectedId) ??
      showcaseTools.find((t) => t.id === selectedId) ??
      filteredTools[0] ??
      showcaseTools[0]
    );
  }, [filteredTools, selectedId, showcaseTools]);

  // Mount singleton pooled 3D Studio turntable renderer once per Shop view open (zero WebGL leaks!)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !selectedTool) return;
    const stage = getToolShopStage();
    stage.attach(el, selectedTool.id, selectedTool.rarity ?? 'common');
    return () => {
      stage.detach();
    };
  }, []);

  // Swap visible cached tool mesh & rarity rim lighting smoothly on selection change
  useEffect(() => {
    if (!selectedTool) return;
    getToolShopStage().setTool(selectedTool.id, selectedTool.rarity ?? 'common');
  }, [selectedTool]);

  if (!selectedTool) return null;

  const rarity = selectedTool.rarity ?? 'common';
  const owned = profile.ownedToolIds.includes(selectedTool.id);
  const equipped = profile.equippedToolsByCategory[selectedTool.category] === selectedTool.id;
  const reqRank = selectedTool.requiredRank ?? 'Apprentice';
  const rankMet = meetsRankRequirement(profile.xp, reqRank);
  const canAfford = profile.cashUsd >= selectedTool.priceUsd;
  const stats = selectedTool.stats ?? { speed: 50, precision: 50, capability: 50 };
  const perkSummary = TOOL_PERK_SUMMARIES[selectedTool.id] ?? selectedTool.summary;
  const followUpsNeedingSelected = profile.followUpTickets.filter(
    (fu) => fu.requiredSpecialtyToolId === selectedTool.id
  );

  let ctaLabel = '';
  let ctaClass = 'shop-cta-btn ';
  let ctaDisabled = false;
  let ctaAction: (() => void) | null = null;

  if (equipped) {
    ctaLabel = 'Equipped ✓';
    ctaClass += 'equipped';
    ctaDisabled = true;
  } else if (owned) {
    ctaLabel = 'Equip';
    ctaClass += 'equip';
    ctaAction = () => {
      onEquipTool(selectedTool.id);
      onAudioCue?.('shop_equip');
    };
  } else if (!rankMet) {
    ctaLabel = `Requires ${reqRank} (${rankMinXp(reqRank).toLocaleString()} XP)`;
    ctaClass += 'locked';
    ctaDisabled = true;
  } else if (!canAfford) {
    ctaLabel = `Need $${(selectedTool.priceUsd - profile.cashUsd).toLocaleString()} More`;
    ctaClass += 'locked';
    ctaDisabled = true;
  } else {
    ctaLabel = `Buy ($${selectedTool.priceUsd.toLocaleString()})`;
    ctaClass += `buy rarity-${rarity}`;
    ctaAction = () => {
      onBuyTool(selectedTool.id);
      onAudioCue?.('shop_buy');
    };
  }

  return (
    <div class="shop-studio-shell" data-testid="tool-shop-studio">
      {/* Category Filter Tabs */}
      <div class="shop-cat-tabs" role="tablist" aria-label="Tool Shop Categories" data-testid="shop-category-tabs">
        {FILTER_TABS.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            data-testid={`shop-cat-${cat}`}
            class={`shop-cat-tab ${category === cat ? 'active' : ''}`}
            onClick={() => {
              setCategory(cat);
              const nextList = cat === 'all' ? showcaseTools : showcaseTools.filter((t) => getShopCategoryForTool(t) === cat);
              if (nextList.length > 0 && !nextList.some((t) => t.id === selectedId)) {
                setSelectedId(nextList[0].id);
              }
            }}
          >
            {SHOP_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Main Split Layout: Left 3D Turntable + Right Inspector Bio Card */}
      <div class="shop-studio-grid">
        <div class={`shop-viewport-frame rarity-${rarity}`}>
          <div class="shop-turntable-viewport" ref={viewportRef} data-testid="shop-turntable-viewport" />
          <div class="shop-viewport-overlay-top">
            <span class={`rarity-badge rarity-${rarity}`}>{rarity.toUpperCase()}</span>
            <button
              type="button"
              class="shop-reset-view-btn"
              onClick={() => getToolShopStage().resetView()}
              title="Reset turntable angle"
            >
              Reset View
            </button>
          </div>
          <div class="shop-viewport-overlay-bottom">
            Drag to rotate • Scroll to zoom
          </div>
        </div>

        <aside class={`shop-inspector-card rarity-${rarity}`} data-testid="shop-inspector-card">
          <div class="row-between" style={{ gap: '8px', alignItems: 'center' }}>
            <span class={`rarity-badge rarity-${rarity}`}>{rarity.toUpperCase()}</span>
            <span class="shop-inspector-price">
              {selectedTool.priceUsd === 0 ? 'STARTER • $0' : `$${selectedTool.priceUsd.toLocaleString()}`}
            </span>
          </div>

          <h3 class="shop-inspector-title">{selectedTool.name}</h3>
          <div class="shop-inspector-sub">
            <span>{selectedTool.brand}</span>
            <span class={`shop-rank-pill ${rankMet || owned ? 'ok' : 'locked'}`}>
              {owned ? '✓ Owned' : rankMet ? `✓ ${reqRank}` : `🔒 Requires ${reqRank}`}
            </span>
          </div>

          <div class="shop-stat-rows shop-inspector-stats">
            <div class="shop-stat-row">
              <span>Speed</span>
              <div class="shop-stat-track"><div class="shop-stat-fill speed" style={{ width: `${stats.speed}%` }} /></div>
              <b>{stats.speed}</b>
            </div>
            <div class="shop-stat-row">
              <span>Prec.</span>
              <div class="shop-stat-track"><div class="shop-stat-fill precision" style={{ width: `${stats.precision}%` }} /></div>
              <b>{stats.precision}</b>
            </div>
            <div class="shop-stat-row">
              <span>Cap.</span>
              <div class="shop-stat-track"><div class="shop-stat-fill capability" style={{ width: `${stats.capability}%` }} /></div>
              <b>{stats.capability}</b>
            </div>
          </div>

          <div class="shop-perk-callout">
            <span class="shop-perk-label">Active In-Game Perk</span>
            <p>{perkSummary}</p>
          </div>

          <p class="shop-inspector-bio">{selectedTool.tradeBio ?? selectedTool.summary}</p>

          {followUpsNeedingSelected.length > 0 && !owned && (
            <div class="shop-followup-alert" data-testid="shop-followup-unlock-hint">
              ★ Unlocks <b>{followUpsNeedingSelected.length}</b> saved Follow-Up call{followUpsNeedingSelected.length > 1 ? 's' : ''} immediately on purchase!
            </div>
          )}

          <button
            type="button"
            data-testid="shop-primary-cta"
            class={ctaClass}
            disabled={ctaDisabled}
            onClick={() => ctaAction?.()}
          >
            {ctaLabel}
          </button>
        </aside>
      </div>

      {/* Compact Tool Selector Shelf */}
      <div class="shop-catalog-grid shop-shelf-grid" data-testid="shop-catalog-grid">
        {filteredTools.map((tool) => {
          const tRarity = tool.rarity ?? 'common';
          const tOwned = profile.ownedToolIds.includes(tool.id);
          const tEquipped = profile.equippedToolsByCategory[tool.category] === tool.id;
          const tRankMet = meetsRankRequirement(profile.xp, tool.requiredRank);
          const tSelected = tool.id === selectedTool.id;
          const neededForFollowUp = !tOwned && profile.followUpTickets.some((fu) => fu.requiredSpecialtyToolId === tool.id);

          return (
            <button
              key={tool.id}
              type="button"
              data-testid={`shop-tool-card-${tool.id}`}
              class={`card shop-tool-card shop-shelf-card rarity-${tRarity} ${tSelected ? 'selected' : ''}`}
              onClick={() => setSelectedId(tool.id)}
            >
              <div class="row-between" style={{ gap: '4px', width: '100%' }}>
                <span class={`rarity-badge rarity-${tRarity}`}>{tRarity.toUpperCase()}</span>
                <span class="shop-tool-price">
                  {tEquipped ? 'EQUIPPED' : tOwned ? 'OWNED' : tool.priceUsd === 0 ? 'FREE' : `$${tool.priceUsd}`}
                </span>
              </div>
              <div class="shop-shelf-name">{tool.name}</div>
              <div class="shop-shelf-meta">
                {neededForFollowUp ? (
                  <span style={{ color: '#fde68a', fontWeight: 700 }}>★ Needed: Follow-Up</span>
                ) : !tRankMet && !tOwned ? (
                  <span>🔒 {tool.requiredRank}</span>
                ) : (
                  <span>{tool.brand}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
