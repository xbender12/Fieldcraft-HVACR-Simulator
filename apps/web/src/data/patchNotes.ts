export const PATCH_NOTE_CATEGORY_ORDER = [
  'New Features',
  'Gameplay & Systems',
  'Visuals, 3D & Audio',
  'UI & Quality of Life',
  'Adjustments & Fixes'
] as const;

export type PatchNoteCategoryName = (typeof PATCH_NOTE_CATEGORY_ORDER)[number];

export interface PatchNoteCategoryGroup {
  category: PatchNoteCategoryName;
  items: string[];
}

export interface PatchNoteRelease {
  version: string;
  title: string;
  date: string;
  isMajor: boolean;
  categories: PatchNoteCategoryGroup[];
}

/**
 * Single source of truth for the in-game version badge & Software Inc.-style
 * collapsible Patch Notes history. Keep in sync with `docs/CHANGELOG.md` (AGENTS.md).
 */
export const APP_VERSION = '0.16.0';

export function compareSemverDesc(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function computeVersionQuickCounts(release: PatchNoteRelease): {
  newCount: number;
  updatesCount: number;
  fixesCount: number;
} {
  let newCount = 0;
  let updatesCount = 0;
  let fixesCount = 0;
  for (const grp of release.categories) {
    if (grp.category === 'New Features') {
      newCount += grp.items.length;
    } else if (grp.category === 'Adjustments & Fixes') {
      fixesCount += grp.items.length;
    } else {
      updatesCount += grp.items.length;
    }
  }
  return { newCount, updatesCount, fixesCount };
}

export function formatVersionQuickSummary(release: PatchNoteRelease): string {
  const { newCount, updatesCount, fixesCount } = computeVersionQuickCounts(release);
  const parts: string[] = [];
  if (newCount > 0) parts.push(`${newCount} new`);
  if (updatesCount > 0) parts.push(`${updatesCount} ${updatesCount === 1 ? 'update' : 'updates'}`);
  if (fixesCount > 0) parts.push(`${fixesCount} ${fixesCount === 1 ? 'fix' : 'fixes'}`);
  return parts.join(' · ');
}

export function filterPatchNotes(
  releases: readonly PatchNoteRelease[],
  majorOnly: boolean
): PatchNoteRelease[] {
  return majorOnly ? releases.filter((r) => r.isMajor) : [...releases];
}

export function toggleExpandedVersion(
  openVersions: ReadonlySet<string>,
  version: string
): Set<string> {
  const next = new Set(openVersions);
  if (next.has(version)) next.delete(version);
  else next.add(version);
  return next;
}

export const PATCH_NOTES: PatchNoteRelease[] = [
  {
    "version": "0.16.0",
    "title": "Commercial Walk-In Cooler, Multi-Refrigerant PT, Rooftop Layouts & Ladder Access",
    "date": "2027-01-01",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Multi-Refrigerant PT Curves (R-448A ~10.1°F glide, R-449A ~9.1°F glide) plus R-404A & R-134a with liquid-only charging warnings and altitude adjustment.",
          "21 Walk-In Cooler faults covering pump-down cycle, Paragon 8145 off-cycle defrost (360 min / 25 min), Johnson P70 LPC/HPC limits, sight-glass flashing, filter-drier ΔT (> 5°F), and FLIR surface temps.",
          "WIC-01–WIC-03 guided onboarding suite and WALKIN_SANDBOX_TICKET free-play refrigeration lab.",
          "Seeded commercial restaurant & rooftop lots with seed-driven Rooftop (65%) vs. Top-Mount (35%) placement, Fixed Roof Ladder vs. Van Extension Ladder access, and 3–5 rooftop units.",
          "Career Dispatch integration adding climate-weighted Walk-In Cooler calls across all 6 U.S. districts with BLS pay scaling and SM482V specialty calls."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Two-zone 208/240 VAC pump-down MNA electrical solver supporting live-Ω meter fuse blow, pitted contactor drop, cold Ω continuity, and LRA start kit amp draw.",
          "10 physical swappable Walk-In parts, Sign-Off Gate closeout, 240V live shock strike, and Filter-Drier replacement workflow (REPLACE_WALKIN_DRIER).",
          "GRAB_EXTENSION_LADDER, PLACE_EXTENSION_LADDER, CLIMB_TO_ROOF, and INSPECT_DECOY_UNIT commands with decoy probe/swap protection and clear-once Roof / Cond quick-jump unlocks."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "20-asset Walk-In Cooler & Rooftop Blender Meshopt kit (80/80 validated GLBs, ~271 KB total, 0 embedded images): walkin_box, walkin_evap, walkin_condenser, 10 swappable parts, 3 OSHA ladders, 3 decoy units (decoy_rtu, decoy_condenser_a/b), and instanced roof_curb_exhaust curbs.",
          "Strict indoor weather exclusion box keeping rain, snow, and dust_haze outdoors in the alley & on the roof without leaking inside the restaurant kitchen or walk-in box.",
          "Ironbow FLIR false-color thermal tinting across evaporator coil, frost blanket, condenser coil, compressor, contactor, and solenoid with exact base-color restoration when toggled off.",
          "Closed-enclosure culling and single-DC collapsing keeping multi-unit rooftop scenes strictly <= 45 draw calls."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Interactive 2-zone Walk-In SVG Ladder Schematic (Zone 1 condensing unit + Zone 2 indoor box/Paragon 8145 controls) with live terminal probing and quick-probe buttons.",
          "Responsive Med-Temp Walk-In Cooler Pocket Reference Card synced to live diagnostic thresholds and active refrigerant.",
          "Ground Floor ↔ Roof segmented layer toggle on the 2D Property Map showing dashed WALK-IN BELOW projection, line-set penetration, unit IDs, exhaust curbs, and ladder landing."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "#1 Aligned rooftop condensing unit internals (compressor, condenser fan, contactor, start kit, Johnson P70), ghost sockets, and terminal anchors dynamically with condenser placement and pointed Roof / Cond to compressor.",
          "#2 Prevented Walk-In commercial precision mode from hiding exterior walls/roof deck, reset stale culledForInterior & activeLadderState on applyLot(), and included condenserPlacement/ladderType in SceneManager.lastEnvKey.",
          "#3 Fixed ladder climb TypeError by capturing aimKind before onClickObject() cleared currentAim, guarded hit?.data in handlePointerUp(), unlocked arrival & Roof / Cond immediately on climb, and added full-frame zero-DC ladder hitboxes.",
          "#4 Added zero-DC suction/liquid service-valve hitboxes parented to condRootObj, solid chassis/meter/manifold raycast occlusion (stopping accidental 240V shock strikes), and Tablet hose-hookup fallback buttons resolving the WIC-03 Sign-Off soft-lock.",
          "#5 Excluded Walk-In kitchen/box interiors from foliage scatter, relocated comm_planter_a clear of ladderSpot, kept clutter bins clear of garden beds/ladder/spawn, added commercial ground apron & door threshold bar, and substepped FpsController sprint movement.",
          "#6 Added REPLACE_WALKIN_DRIER clearing wic_drier_restricted (ΔT < 1°F) and exposed Replace Liquid-Line Filter-Drier inside Walk-In Van Parts.",
          "#7 Converted WalkinLadderSchematic SVG props to kebab-case (text-anchor, etc.) for Preact centering and re-spaced all pill widths & probe pins.",
          "#8 Added Ironbow thermal tinting on Walk-In Cooler materials and ensured FLIR IR MAX badge toggles off cleanly.",
          "#9 Enabled [L] directly on Walk-In Cooler without Carrier bolt error, aligned WIC-01/WIC-02 step hints, set WIC-03 to denver_co / high_altitude_rockies (5,280 ft), and renamed Pro OFF → Guided OFF (Pro).",
          "#10 Fixed idle/pumped-down coilTempF & Cooler Card display (Live: Pumped Down/Off/Defrost), auto-synced PT Chart refrigerant, synced Walk-In Indoor Tstat label, showed Commercial Restaurant + Roof badge, moved ladder map label above marker, and added mobile tablet bottom clearance.",
          "#11 Handled walkin_door, walkin_panel, and fryer_door directly via [E] in Walk Mode and coalesced ResizeObserver callbacks in requestAnimationFrame."
        ]
      }
    ]
  },
  {
    "version": "0.15.2",
    "title": "Blender 3D Tool Pack — Shop & Equipped Visual Upgrade",
    "date": "2027-01-01",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored, thumbnail-verified, Meshopt-optimized, and validated 11 low-poly scalar-PBR Blender .glb tool models (60/60 GLBs total, < 1,500 tris each, centered turntable origin): driver_manual_516, driver_ratchet, driver_brushless_12v, meter_starter, meter_compact_clamp, meter_pro_inrush, meter_wireless_swivel, manifold_analog_2v, manometer_dual_port, manifold_smart_4port, and thermal_camera.",
          "Wired all 11 overrides into SHOP_TOOL_GLB_OVERRIDES with Box3 pedestal normalization, fallback disposal, and glbLoadedCount telemetry while keeping contextCreateCount === 1 (12 studio DC).",
          "Upgraded equipped in-scene visuals: manifoldActor loads single-DC manifold_smart_4port.glb with aligned SM482V LCD and clickable handwheels; meterActor tints vertex colors per equipped meter tier (0 extra DC)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Collapsed manifold_smart_4port.glb into a single vertex-colored mesh matching manifold_gauges so live gameplay stays strictly <= 45 draw calls."
        ]
      }
    ]
  },
  {
    "version": "0.15.1",
    "title": "Procedural Lots, Keypad & Arrival Playtest Bugfixes",
    "date": "2027-01-01",
    "isMajor": false,
    "categories": [
      {
        "category": "Adjustments & Fixes",
        "items": [
          "#1 KeypadModal: Added synchronous entryRef/statusRef, clearable statusTimerRef, capture-phase keydown stopPropagation(), and button .blur() so mixed mouse + keyboard entry + Enter after a wrong PIN always unlocks reliably.",
          "#2 Locked-Entry Guard: Added isEntryObstacleLocked() preventing interactAimedOrEnterWork() and enterWorkMode() from teleporting past a closed gate or locked commercial keypad door.",
          "#3 Sandbox Lot-Switch Reset: Gated top-bar camera quick-jumps strictly on !arrivalUnlocked and reset bagPlaced/bagOpen whenever SET_SANDBOX_ENVIRONMENT switches lot kind or seed.",
          "#4 Copy Seed Timer: Stored the 1600 ms \"Copied!\" feedback timer in a clearable useRef with safe clipboard error handling.",
          "#5 Pitco Interior Spawn: Spawned indoor Pitco kitchen jobs at the kitchen walk pose with arrivalReached = true so PITCO-01 never spawns behind an invisible exterior keypad door."
        ]
      }
    ]
  },
  {
    "version": "0.15.0",
    "title": "Modular Blender Prop Kit, Seeded Lots, Arrival Obstacles & 2D Property Map",
    "date": "2027-01-01",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Master Career Seed & Shareable Property Seeds: Mulberry32 + FNV-1a string hashing driving deterministic daily calls, weather, and child Property Seeds (e.g., PHX-8492), plus Sandbox Property Seed / Apply Seed / Randomize Seed / Lot Type controls.",
          "Smart 3-Layer Procedural Lot Generator: Connects Street → Driveway+Van → Building → Path/Entry → Work Pad for Residential and Commercial lots with exclusion masks, brick/plank garden beds, alternating pavers, and 2D value-noise scatter.",
          "Arrival Obstacles & Commercial PIN Entry: Interactive hinged yard_gate.glb and commercial_door_keypad.glb with deterministic 4-digit PIN and tactile 3×4 KeypadModal."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Floaty Clutter Bin Physics (ClutterBinPhysicsWorld): 3–6 instanced storage totes & roll-carts with g = -6.2 m/s² gravity, 2-substep bounce/tumble/sleep settling, walk-bump kicks, hold-LMB grab & toss momentum, and NaN guards.",
          "Van spawn arrival flow locking top-bar quick-jumps until reaching the unit or dropping the tool bag (unlocking a Van quick-jump button).",
          "Extended window.__SIM_DEBUG__ with getPropertyLotState(), unlockEntryObstacle(), openKeypadForActiveLot(), teleportToUnit(), simulateBinToss(), and getDrawCallBreakdown()."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "16-asset Modular Kitbashing Prop Pack (146.9 KB Meshopt, 49/49 validated GLBs, 0 embedded images): fern_a/b/c, shrub_desert, shrub_lush, tree_canopy, stepping_stone_a/b, landscape_brick, wood_plank, boulder_small, yard_gate, commercial_door_keypad, clutter_bin_a/b, and roof-rack service_van.glb.",
          "Registered all 16 props in headless MODULAR_PROP_REGISTRY while preserving ModelRegistry.SHARED_MODEL_URLS (33 entries).",
          "Synthesized gate_latch, keypad_beep, keypad_unlock, keypad_deny, and bin_clatter audio cues."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Color-coded 2D SVG Property Map (Map [M] & Tablet → Property Map) with legend, live player position/heading arrow, commercial PIN badge, and one-click Copy Seed."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed ProceduralLotRenderer GPU/scene-graph leak by calling lotGroup.clear() after disposeObjectSubtree() on seed/city switches (54 DC → 20–22 DC).",
          "Merged static lot slabs & props into ProceduralLotStatic_Matte, disabled redundant shadow casting on small sub-parts, and added eye-level interior occlusion keeping live scenes <= 45 DC.",
          "Preserved KHR_mesh_quantization root scales in collapseSceneToSingleMesh() (fixing KEYPAD_BOX 11.8× blow-up and DOOR_LEAF grounding), positioned keypad LED flush, and tightened scatter X margin to 1.25 m."
        ]
      }
    ]
  },
  {
    "version": "0.14.1",
    "title": "Territory Map Click-Through & Heatwave Contrast Fixes",
    "date": "2027-01-01",
    "isMajor": false,
    "categories": [
      {
        "category": "Adjustments & Fixes",
        "items": [
          "#1 City Label Click-Through (UsTerritoryMap.tsx): Removed pointer-events=\"none\" from zoomed city pill labels and added a generous transparent hit circle (r >= 14) so clicking either the pin dot or city name reliably selects the city.",
          "#2 Heatwave Decal & 3D LCD Anti-Blowout (atmosphereController.ts, meterActor.ts): Lowered heatwave sun/exposure (sunScale: 0.88, summerMiddayTrim: 0.82) and stopped MeterActor.applyGraphicsTier() from overriding calibrated backlit LCD emissiveIntensity (0.48 → 0.14, #72b4d0 tint, roughness: 0.96)."
        ]
      }
    ]
  },
  {
    "version": "0.14.0",
    "title": "U.S. Climate Districts, 3D Outdoor Yard Biomes & Active Weather",
    "date": "2027-01-01",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "6 color-coded IECC/ASHRAE 169 U.S. climate districts and 18 NOAA/BLS-grounded cities with elevations (3–5,310 ft), 4-season temps/RH, BLS wage multipliers (0.95×–1.30×), physical-only 1–5 difficulty ratings, and regional Carrier AC fault weights.",
          "Rank-gated Territory Relocation (Apprentice locked, Journeyman same-district / Easy-Moderate, Lead/Master nationwide) with legacy save migration to atlanta_ga.",
          "Deterministic daily weather rolls (rain, cold_snap, snow, dust_haze, heatwave) driving live ambient/elevation physics and +15%–25% Weather Surge Pay bonuses."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Extended SandboxEnvironmentPatch and Sandbox Environment Bar with grouped District / City selection (18 cities) auto-updating ambient temp, elevation, biome, particles, and PT Chart live."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Code-driven 3D Outdoor Yard Biomes via resolveYardBiomePalette() adapting ground, gravel/snowpack, foliage, siding tint, roughness, and sky lighting per district and season (<= 45 DC, winter YardSnowPatches +1 DC).",
          "Lightweight pooled OutdoorWeatherParticles (<= 1 active DC, 0 DC idle/indoors) for rain streaks, drifting snow, and windblown dust_haze with FogExp2 — clipped away from close-up electrical bays and disabled inside Pitco SG14 kitchen."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Zoomable color-coded U.S. SVG District Map with dynamic pill widths, smooth CSS zoom transitions, and anchored Lower City Stats Drawer (Main Menu New Career & Tablet → Territory).",
          "Consolidated release history into clean milestone cards and flipped U.S. Climate Districts / Biomes / Weather to Live in Roadmap & Features."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Decoupled fallbackLawnMesh from YardFoliage_Matte so desert gravel, snowpack, and wet marine lawn tint independently from shrubs.",
          "Included cityId & districtId in SceneManager.lastEnvKey so switching Sandbox cities immediately refreshes the 3D yard biome and lighting.",
          "Fixed SVG kebab-case text-anchoring on UsTerritoryMap labels and removed stray 0 rendered on non-surge Dispatch cards."
        ]
      }
    ]
  },
  {
    "version": "0.13.2",
    "title": "Career Loop & 3D Tool Shop Playtest Polish",
    "date": "2026-12-31",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Crisp Backlit SC680 LCD in Bright Kitchens: Calibrated backlit meter LCD tint (#8ecce8 / #030a12 ink) and emissiveIntensity (0.72 → 0.28, roughness 0.95) to eliminate ACES Filmic blowout inside bright Pitco kitchens while keeping dusk readability sharp.",
          "3D Inspect Room Headroom: Pulled default studio turntable camera distance from 1.02 → 1.18 (lookTarget.y: 0.28) so tall gear like the Legendary FLIR thermal camera frames cleanly on both 1280×800 and 390×844."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Instant Digital Manometer HUD Feedback: Added immediate snapshot flush (forceUiFlushRef) and tactile dial click SFX to TEST_GAS_MANIFOLD_WC, MARK_THERMAL_INSPECTED, and SYNC_TOOLS so clicking 3: Manometer updates the 4.00\" W.C. chip and toast immediately without waiting on the 190 ms passive throttle.",
          "Zero Paystub DOM Overflow: Clipped animated payout scale pop inside .rewards-hero-wide and .rewards-lines-wide (overflow: hidden) so .rewards-stage-body maintains exact rwDelta: 0 across desktop and mobile."
        ]
      }
    ]
  },
  {
    "version": "0.13.1",
    "title": "3D Studio Inspect Room Tool Shop, Live Tool Perks & Follow-Up Unlocks",
    "date": "2026-12-31",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Validated Buy, Slot Equip & Follow-Up Unlocks: Enforces cash balance, XP Rank gates, duplicate guards, and 1-active-tool-per-slot equip switching (starter gear stays owned & swappable anytime). Buying a specialty tool immediately flips matching saved Follow-Up calls to Ready to Complete."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Zero WebGL Context Leaks: Reuses a single pooled studio WebGLRenderer across unlimited Shop open/close cycles while pausing on hidden tabs and keeping main-scene draw calls ≤ 45."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "3D Studio Inspect Room Shop: Dark brushed-metal studio stage with rarity-colored rim lighting & pedestal underglow (Common Slate, Uncommon Emerald, Rare Cobalt, Epic Violet, Legendary Gold), pooled single-context WebGLRenderer, smooth drag-to-rotate / scroll zoom / idle spin, and category filter tabs (All, Drivers, Meters, Manifolds & Gas, Specialty)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Live In-Game Tool Perks: Ratcheting Flip-Bit (0.75s screw speed + rapid ratchet SFX) & 12V M12 Hex Driver (0.35s + impact SFX); Backlit Clamp LCD, Pro Inrush Amps HUD, and Wireless SC680 floating readout chip; Digital Manometer 4.0\" W.C. Pitco testing (`3: Manometer`); Smart 4-Port Auto SH/SC HUD strip; and Legendary FLIR thermal unlock with live peak hotspot readout."
        ]
      }
    ]
  },
  {
    "version": "0.13.0",
    "title": "Career Economy, S/A/B/C Job Grading, XP Ranks, Tool Catalog & Daily Dispatch + Follow-Ups",
    "date": "2026-12-31",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "S/A/B/C Job Grading & Paystub Debrief Card: First-Time Fix bonus (+25% cash & XP), Safety & Craftsmanship score (LOTO/LDL, capacitor discharge, NFPA 54 soap check, Before Photo, closeout, tools stowed), itemized wholesale Parts-Cannon deductions, grade multipliers (S 1.25×, A 1.10×, B 1.00×, C 0.85×), net rolling payout, and animated XP progress bar toward the next Rank.",
          "Daily Dispatch Board & Hybrid Return Visits: 3 deterministic calendar-synced calls per day mixing Carrier AC, Pitco SG14, and rotating specialty jobs (Dual-Port Digital Manometer / Handheld Thermal Camera). Inspecting a specialty job with starter gear unlocks Log Diagnosis & Schedule Return Visit (+$45 trip fee & +50 XP), saving it into Follow-Ups until you own the specialty tool."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "4 XP Ranks & Real-World Tool Catalog: Apprentice (0 XP) → Journeyman (600 XP) → Lead Tech (1,800 XP) → Master Tech (3,800 XP), persisted cleanly in IndexedDB with legacy save migration. Preview 12 curated Common–Legendary tools ($0–$950) with XP rank locks, Speed/Precision/Capability bars, and trade bios inside Tablet → Shop & Quiz (Pass-2 3D Studio Inspect Room teaser)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Balanced Tech Commission Economy: standard calls pay $75–$165 and specialty/complex calls pay $185–$260 while preserving 100% zero-lockout playability on all guided tutorials (OB-01–04, FRY-01–03) and standard daily calls."
        ]
      }
    ]
  },
  {
    "version": "0.12.1",
    "title": "Pitco SG14 Hitboxes, [1]–[4] Tool Hotkeys, Multi-Part Staging & Visual Fixes",
    "date": "2026-12-30",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Perimeter Wires, Natural Droop & Terminal Overlay Fix (#6, #7): Rerouted W_HL2_DRAIN1 (blue) and W_TSTAT2_TH (red) cleanly around the center burner/valve (zero diagonal X), added Pitco-scoped strongUprightDroop so detached bottom-anchored leads drape safely above the bottom steel sill, fixed resolveOverlayTarget() from a 1.55 m cube to a crisp ~20 mm rim hugging brass terminals (eliminating additive cyan wash), and prioritized matching Ghost Sockets over closer dangling wires."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Multi-Stage Van Parts Tablet, Swap Priority, Burners Gate & BR Sticker (#3, #4, #9–#11): Kept Tablet open on part staging with live STAGED IN BOX badges + Escape guard against opening Settings, prioritized unplug/pull warnings on staged Operating Thermostats instead of turning the dial, redirected closed-door Burners clicks to Control Bay with handle beacon (zero bag_ring bleed), updated Carrier 3D cover sticker OFM S → FAN 5µF to Brown (BR), and labeled commercial kitchen dispatch CTAs Accept Call ($...)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Direct [1]–[4] Tool Hotkey Switching (#2): Pressing [4] while 2: Meter is active immediately equips 4: Soap (leak_big_blu) with a 350 ms optimistic tool window and clean dock active state, so clicking gas_valve_union sprays Big Blu Soap on the first try.",
          "Pitco Door Hitbox, Hover Clear & Label De-Collision (#1, #8): Restricted open fryer_door raycasts strictly to the swung-out left panel, moved drain_handle projection to its Box3 blade center, cleared hover state on every camera switch/modal open/pointerleave, and vertically separated .hover-pill cleanly above .target-micro-label."
        ]
      }
    ]
  },
  {
    "version": "0.12.0",
    "title": "Pitco SG14 Physical Part Swaps, NFPA 54 Soap-Check Gate & Hot-Side Pocket Card",
    "date": "2026-12-30",
    "isMajor": true,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Shared PhysicalPartSwapController & PitcoPartSwapController: all 5 Pitco SG14 components stage into a grounded bag-side New Part Box beside the amber Old Parts Salvage Mat (1-DC merged PITCO_SWAP_TRAYS_MERGED), reveal pulsing green Ghost Sockets when pulled, and support collider-clamped Hold-LMB drag-to-snap, gravity drop, and click-to-snap fallback.",
          "Pitco Millivolt Wire Physics & Interactive Drag-to-Snap: upgraded all 6 Pitco millivolt VerletCable leads with strict fryer control-bay bounds, solid gas-valve/control colliders, always-visible dangling insulated female spades, drag-to-connect & loose tucking, wrong-terminal feedback, and getBayWireAudit() zero-violation checks."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "NFPA 54 Gas-Valve Soap-Check Gate: disturbing the gas valve sets gasFittingsDisturbed and requires applying Tool [4] Big Blu Soap onto the clickable 3D gas_valve_union (rendering 14 instanced soap bubbles) before Complete & Sign Off Work Order unlocks, surfaced via amber reminders in HUD, Work Order, and Van Parts.",
          "Hot-Side Pocket Reference Card & Upgraded FRY-03: added a quick-pop Hot Card toolbar modal (and matching Tablet Pocket Card #6) driven 100% by PITCO_DIAGNOSTIC_THRESHOLDS (550–750 mV OC, ≥ 325 mV loaded, 4.0\" NG / 10.0\" LP W.C., 450°F / < 405°F Hi-Limit) plus full physical swap coaching and Staged in Box / Pulled / Installed Van Parts badges in FRY-03."
        ]
      }
    ]
  },
  {
    "version": "0.11.8",
    "title": "Playtest Polish Patches A–C: Sign-Off Gate, Grounding, Midday Contrast & Pitco Wiring",
    "date": "2026-12-30",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Yard Grounding, Van Driveway & Bag Beacon (#8–#10): Expanded concrete kneeling apron under the rubber work mat, replaced overlapping edging with flush non-overlapping rails, added foundation skirt and return cedar fences, added concrete driveway beneath service_van (tires flush off grass & clear of shrubs), and immediately hide bag_ring + green beacon cone on bag placement.",
          "Midday Contrast, Olive 3D Meter LCD & OB-04 Manifold (#11–#12): Scoped Summer Midday glare trim on siding/NFPA sticker/LOTO hasp, upgraded 3D multimeter LCD to crisp anti-glare olive-green ink readable from Elec Bay, routed OB-04 yellow charging hose clear of the 7/8\" suction valve, and trimmed/capped the thin hanger rod.",
          "Pitco SG14 Wiring, Drain Bracket, Door Hitbox & Burners Preset (#13, #15–#16): Routed all 6 millivolt wires cleanly around the Robertshaw gas valve perimeter (zero diagonal X), seated the red drain-switch arm onto a grounded steel/brass DrainSwitchBracket, guarded the swung-open door hitbox away from the bay/drain, and made Burners camera respect manual door-open onboarding."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Sandbox Environment Bar, BR Ladder & HUD Polish (#2–#3, #6–#7, #14, #18–#19): Added live Sandbox Environment Bar (Seed/Season/Dusk-Night/Weather/Layout/Ambient Temp) for both Carrier & Pitco, Walk Mode pointer-lock reminder pill & fallback E zone entry, BR label on OFM S → FAN 5µF (and hid Ghost Node on OB-01), micro-label clamping away from compact TutorialCoach, OB/FRY Dispatch badges, and distinct active vs. pulsing cam-rail buttons."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Work-Order Sign-Off Gate (#1): Complete & Sign Off Work Order now disables with a live Sign-Off Readiness Checklist (✓/○) and worker enforcement blocking premature sign-off across guided tutorials and active faults, with strictly appliance-isolated Carrier AC vs. Pitco SG14 closeout rules.",
          "Calendar ↔ Season Sync (#4) & Zero PCFSoftShadowMap Warnings (#5): Single-source-of-truth date-to-season sync across Career, Daily, Random, and Sandbox calls (never pairing Jun 16 with Fall); migrated shadow maps to THREE.PCFShadowMap with tuned sun.shadow.radius and reclaimed invisible hitbox draw calls (<= 45 DC)."
        ]
      }
    ]
  },
  {
    "version": "0.11.7",
    "title": "Contactor COIL B Fix, Drag-and-Drop Tuckable Wires & Rubber Grommet Routing",
    "date": "2026-12-29",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Added interactive drag-and-drop wire snapping: hold Left-Click on any dangling wire spade to drag inside the bay (OrbitControls paused), watch valid terminals highlight green within snap range, and release to click-seat with SFX (or release anywhere else to tuck aside with gentle spring settling). Connected wires support mid-span slack nudging with flexible jiggle."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Rerouted fan motor leads (W_T1_FANC, W_CAPC_FANR, W_FAN_FANS) cleanly through the upper-left black rubber grommet, thermostat W_Y_HPS through the lower-right black rubber grommet, and W_HPS_LPS through the lower-left black rubber grommet — zero wires pierce bare sheet metal. Added grommetViolationCount to getBayWireAudit()."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Renamed contactor right-side coil pin primary ID to COIL_B (preserving SEC_C anchor alias), enlarged coil/lug hitboxes, added resolveContactorTerminal() raycast priority so the contactor body never blocks COIL B, and audited all two-ended wires so TutorialCoach always highlights the unconnected end."
        ]
      }
    ]
  },
  {
    "version": "0.11.6",
    "title": "Strict Bay Wire Containment, Clean Disconnect Whip & OB-03 Cap Reconnect Fix",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Fixed collapsed 3-point whip spine sampling and rerouted the gray liquid-tight disconnect whip cleanly outside the left louvered wall into a 90° lower-left cabinet knockout fitting with 20 dense conductor centerline points."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Unified Carrier OEM capacitor wire colors (Red → C, Black → C, Yellow → HERM, Brown → FAN), added high-contrast HERM (3) • C (4) • FAN (2) sidewall header & top dome labels, fixed setDynamicEndpoints() to preserve exterior whip spines, and added explicit Wrong Terminal warnings + one-click lift-and-move inside OB-03."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Container-first wire collision solver: wireBayBounds now ends at z = 0.377 (>= 6 mm behind closed PANEL_ELEC inner plane), cylinder/AABB pushes redirect laterally instead of toward the door, clampPointToBounds() always runs last (including in rebuildGeometry()), and reconnect lifts stay strictly in-bay.",
          "Upgraded getBayWireAudit() to enforce doorPokeCount === 0, bayOutOfBoundsCount === 0, capPenetrationCount === 0, and whipEscapeCount === 0 across connected, dangling, and reconnecting wires."
        ]
      }
    ]
  },
  {
    "version": "0.11.5",
    "title": "Physical Non-Clipping Wires, Disconnect Leads, Resizable Photos & OB-03 Fixes",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Upgraded pinned wiring photos to smooth 8-direction Windows-style resizable frames (edges + aspect-locked corners, min/max & viewport bounds, crisp object-fit: contain, full OrbitControls/raycast input isolation while dragging or resizing)."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Upgraded VerletCable with explicit +4 mm collider safety margin, lower grommet AABBs, segment-midpoint push-out on connected/dangling/reconnecting wires, split chassis+bay sampling, and always-visible dangling insulated female quick-connect spade tips merged into the 1-DC wire batch when settled.",
          "Added smooth 0.34 s lifted outward reconnecting arcs around the capacitor and contactor with continuous PBD node + midpoint push-out so wires never slice straight through solid components."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Added Disconnect Leads buttons directly on the Schematic Mini-Meter (replacing Clear Leads) and the active bottom meter dock whenever test leads are attached — detaching both probes without stowing the meter."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed OB-03 premature checklist completion when new parts have missing/miswired leads, added explicit Photos (N) dock button & Pin Reference instructions, cleared stale LIVE READING TRANSLATOR / wire toast hints on step advance, turned TutorialCoach into a flex column with internal scroll (zero top clipping), and shortened Top Fan camera labels to eliminate header overlap."
        ]
      }
    ]
  },
  {
    "version": "0.11.4",
    "title": "Standard Camera Controls, Smooth Capacitor Wire Pulling & Solid Wire Draping",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Fixed all 7 reversed Verlet cable routes, pinned chassis/grommet nodes cleanly, added outward peel + gravity draping, and enforced solid cylinder/AABB collision against the dual-run capacitor canister, contactor, fuse holder, and bay backplate so detached leads hang cleanly outside and below the capacitor."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Updated OB-03 to verify 0 VAC across L1 ↔ L2 (verify_dead_0v) and require discharging BOTH capacitor legs (C ↔ HERM, then C ↔ FAN) with the insulated driver [1] (or Meter [BLD]) with a pinned safety explanation before unplugging wires or removing the capacitor."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Removed the 3× magnifying loupe (desktop Hold-RMB logic, overlay, render target, touch trigger, and HUD/Settings/Roadmap hints) and restored standard OrbitControls bindings: Left-Drag / MMB orbit, Right-Drag pan, Scroll zoom.",
          "Fixed OB-03 capacitor wire pulling on C, HERM, and FAN spades: enlarged terminal hitboxes, prioritized terminals/mount screws over the capacitor canister body, added top-deck terminal resolution, cleared hover tooltips on detach, and made clicking seated wires detach smoothly on the first click without accidentally picking up a floating wire."
        ]
      }
    ]
  },
  {
    "version": "0.11.3",
    "title": "Unified Carrier AC Part Swap: Bag-Side Staging, Drag Collision & Ghost Sockets",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "One shared CarrierPartSwapController powers the 3A ATC fuse, 45/5 µF dual-run capacitor, and Eaton C25 contactor: hold Left-Click to drag with ground & solid-collider sliding (cabinet, bay backplate, leaning cover, bag, wall), release near the matching green Ghost Socket to snap in with click SFX, or release anywhere else for a kinematic gravity drop back to the New Part Box (zero floating). Click-then-click fallback supported for quick clicks and mobile."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Maintains <= 45 draw calls, zero THREE.Clock usage, zero per-frame allocations, and clean workspace resets across all Carrier AC tickets."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Grounded New Part Box and distinct charcoal/amber Old Parts Salvage Mat sit flush on the Rubber Work Mat beside the Tool Bag (inside bag_drop_zone, never inside the control panel). Removed old parts animate out and arc onto the salvage mat while pulsing green Ghost Sockets mark exact mounting spots."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Upgraded OB-02 (3A fuse) and split OB-03 into dedicated cap_swapped & contactor_swapped steps with batch wire-terminal highlights, mount-screw batching, Wires-First click-to-unplug/reconnect, Before Wiring Photo [P] guidance, and crisp OB-04 closeout copy."
        ]
      }
    ]
  },
  {
    "version": "0.11.2",
    "title": "Hold-RMB 3× Magnify, Ghost-Socket Fuse Swap, Flush Yard Seams & Roadmap Tab",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Dynamically measured yard_fence_panel.glb via THREE.Box3 so adjacent segments and 90° corners interlock flush with zero gaps across OB-01–04 and all 4 procedural yard layouts; separated ground lawn, gravel bed, edging, pebbles, pad skirt, concrete apron, and shrub river stones onto strictly monotonic elevations with pebble overlap culling (zero z-fighting or stone clipping)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Hold Right Mouse Button (RMB) in Precision Work Mode to smoothly engage the 3× magnifying loupe (cancels context menu, releases safely on pointerup/pointercancel/window blur). Moved camera pan to Middle-Click / Shift+Left-Drag while keeping mobile touch long-press intact.",
          "Rebuilt OB-02 3A ATC Fuse swap into a crisp 3-step flow: pull blown fuse to reveal a pulsing green Ghost Socket → Grab New 3A Fuse from Van Parts (\"Holding: New 3A Fuse — Click glowing socket to install\" HUD chip, zero loose staging box) → click glowing socket to snap in with click SFX.",
          "Added a visual Roadmap & Features tab inside Patch Notes featuring the 5-stage development bar (highlighting Production) and categorized Live / In Progress / Planned feature list across Appliances, Physics & Diagnostics, Environments & Seasons, Career & Progression, and Polish & Optimization."
        ]
      }
    ]
  },
  {
    "version": "0.11.1",
    "title": "Stabilization, Appliance Plugin Registry, Leak/Audio Hardening & Full-Game QA",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Thin Appliance Plugin Registry (packages/catalog/src/applianceRegistry.ts, WorkerApplianceAdapter, RenderApplianceAdapter) and centralized disposeObjectSubtree() helper with real-time glbFallbackCount, glbFallbackReasons, activeAmbientLoops, and accurate 33-GLB summary telemetry in window.__SIM_DEBUG__ and DevDebugPanel."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Repositioned right_breezeway_shrubs shrub_step_2 clear of gauges/valves sightlines, clamped FPS Walk Mode spawn & bounds strictly inside every Yard/Kitchen preset, fixed Pitco macro/micro highlight anchors (incl. bag_tool_meter above-tool label), and added Pitco 2D Ladder pulsing probe rings & Oil temp badge.",
          "Refactored ProceduralAudioEngine ambient loop lifecycle with explicit stop/disconnect teardown across menu/yard/kitchen switches (0 menu, 2 suburban yard, 3 rooftop/workshop, 1 kitchen) and verified flat GPU geometry/texture plateaus across consecutive Carrier ↔ Pitco switches."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed leap-year Feb 29 season boundary bug in career calendar, closed symmetric cross-appliance wire/node/command isolation gaps in simEngine.ts, added NaN input guards across worker & vapor-cycle physics, and added hydrateLegacyCareerProfile() so pre-v0.11.0 saves migrate cleanly with all 5 Pitco SKUs and baseline tools intact."
        ]
      }
    ]
  },
  {
    "version": "0.11.0",
    "title": "Procedural Environments, Modular Outdoor Yard Kit, Calendar Seasons & Full Fryer Tutorial Suite",
    "date": "2026-12-26",
    "isMajor": true,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored 5 new Meshopt-compressed Modular Outdoor Residential Yard .glb assets (78.0 KB total, 2,486 tris, 0 Khronos errors, 33/33 total validated GLBs): yard_house_wall, yard_house_accents (with independently emissive PORCH_SCONCE_LAMP), yard_fence_panel, yard_ground_pad, and seasonally tintable yard_shrub_cluster.",
          "Added 4 outdoor Yard layout presets (Open Patio, Side-Yard Alley, Left Corner Alcove, Right Breezeway Shrubs) & 3 commercial Kitchen presets (Wide Chain Cookline, Tight Diner Corner, Cluttered Prep Alcove) batched to <= 45 draw calls with zero clearance violations across all presets and zero WebGL buffer leaks across switches."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Live Career Calendar & Atmosphere Engine (AtmosphereController, climateProfiles, scenarioGenerator): advances in-game dates & seasons (Spring / Summer / Fall / Winter) across Career calls, drives seasonal ambient temps (coupled into both Carrier vapor-cycle and Pitco oil vat physics), seasonal foliage/sky/lighting & Dusk/Night sconce/bay illumination, weather-coupled wind & evening cricket audio, and a responsive Calendar/Atmosphere HUD pill.",
          "Shipped the complete Hot-Side Pitco SG14 Fryer Guided Tutorial Suite (FRY-01 Safety & OC vs. Load mV → FRY-02 2D Millivolt Ladder, Series Drops & Photo Swap → FRY-03 Weak Thermopile, Runaway 450°F Hi-Limit & Safe Relight) with Training Track Selector (Cold-Side: AC vs. Hot-Side: Fryer), Hypothesis Checks, Tablet button highlights, and Sandbox Environment Controls (Seed, Season, Time of Day, Layout, Ambient Temp)."
        ]
      }
    ]
  },
  {
    "version": "0.10.0",
    "title": "Unit #2 — Pitco SG14 Standing-Pilot Commercial Gas Fryer & Modular Kitchen Kit",
    "date": "2026-12-26",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "9-node DC Millivolt MNA solver (pitcoCircuit.ts) & 45 lb Oil Vat thermal model (oilVatModel.ts): reproduces authentic 720 mV OC vs. 331 mV loaded thermopile voltage, weak thermopile pilot-hold / load-collapse (< 200 mV), >100 mV corroded spade drops across HL/TSTAT, ±5°F operating cycling, >375°F smoking oil runaway → 450°F PP10084 hi-limit trip requiring <405°F cooldown reset, and FLIR Ironbow surface temps.",
          "Full Pitco SG14 catalog & dispatch: 8 non-spoiler kitchen-manager faults, 3 dispatch tickets (PITCO-01..03) + Open Kitchen Sandbox, 6 new hot_side_mv quiz items (30 total), 5 Pitco van stock SKUs, mV DC (VDC_2000MV) multimeter dial detent, Pitco 2D ANSI/NEMA Millivolt Ladder, NFPA 54 soap-bubble union check, and synthesized pilot/burner/oil-sizzle/hood audio."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored 7 new Meshopt-compressed Blender .glb assets (191.1 KB total, 11,188 tris, 15 SOCK_* empties, 0 Khronos errors): pitco_sg14_shell, pitco_sg14_parts, kitchen_floor_tile, kitchen_wall_backsplash, kitchen_hood_type1, kitchen_gas_drop (mating flush at rear 3/4\" inlet), and kitchen_prop_prep_table (28/28 total GLBs)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Clean multi-appliance scene & worker isolation switching between Carrier 24SCA536 (residential backyard) and Pitco SG14 (commercial kitchen) with solid-door raycast occlusion, zero bleed-over, and <= 45 draw calls verified on desktop & 390×844 mobile."
        ]
      }
    ]
  },
  {
    "version": "0.9.23",
    "title": "Permanent Open-Top Tool Bag Fix & Multi-Track Hardening Sweep",
    "date": "2026-12-26",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Permanent Open-Top Tool Bag Visibility Invariant: all 4 stowed pocket tools stay visible inside the open-top bag cavity whenever bagPlaced is true (hiding individually ONLY when equipped or deployed and reappearing immediately on Stow All [X]), with fixed GLB BAG_FLAP pivot alignment (zero clipping) and closed-bag clicks opening the flap cleanly.",
          "Hardened Tutorials, Mobile 390×844 CSS & Web Audio: fixed JobCompleteModal Fast-Forward » timer cancellation, fixed TutorialCoach Hooks ordering & replay hypothesis resets, corrected LAB-01/OB-03/OB-04 glow targets, eliminated mobile DEV/held-wire/Settings overlaps, and added tab-suspend scheduler & SPA HTML-fallback audio guards."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Hardened 3D & WebGL raycasting/resets: fixed Disconnect LOAD L1/L2 probing when electrical cover is closed, registered lazy 3D staging holder inside raycastPool, aligned SM482V digital manifold handwheels, eliminated manifold geometry leaks on refrigerant switch, and cleared staging state cleanly across ticket switches.",
          "Hardened MNA, Thermo & Worker physics: extracted headless SimEngine (49/49 Vitest torture tests), fixed open 24V contactor coil pulling in, preserved true miswired branch currents, tuned 34 oz undercharge SH/SC benchmarks, enabled fan motor wire-for-wire staging, blocked closeout with stranded STAGE_* wires, and froze job mutations after Strike 3."
        ]
      }
    ]
  },
  {
    "version": "0.9.22",
    "title": "Upbeat Adventure Menu Theme, Richer SFX & Payout Pacing, and Reworked Tutorials",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "New default 124 BPM G-Major / C-Lydian Adventure Main Menu theme (warm marimba/square-triangle lead, bouncy syncopated bassline, sparkling arpeggios, light acoustic shaker/kick groove). Horizon and Goth House remain selectable in Settings → Audio.",
          "Drop-in AudioOverrideLoader (/audio/overrides.json) supporting optional custom .ogg/.mp3 SFX & music replacements with zero 404s when empty, plus upgraded brass Cash Register “Cha-Ching!”, rising pentatonic XP harp ticks, warm Level-Up chord bloom, and 3-formant vocal “Ouch!” + 5-swell heavy breathing shock sequence."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Choreographed Stage 1 Work Order Complete sequence: 350 ms card enter → staggered row pop-ins (420 ms apart) with floating +$ badges & coin ticks → 1.35 s rolling cash counter hitting “Cha-Ching!” lock-in → 1.55 s rising XP bar fill with Rank Up overflow burst, plus a Fast-Forward » button.",
          "Reworked OB-01–OB-04 around real field habits: OB-02 explicitly guides Pull Out Meter [2] inside the 2D ladder and hands-on 3A fuse staging; OB-03 adds a mandatory Before Wiring Photo [P] step (pulsing dock button + MARK_PHOTO_TAKEN) before pulling wires and swapping the capacitor/contactor; OB-04 pairs PT Chart Dew/Bubble reading with liquid-only charging and full closeout."
        ]
      }
    ]
  },
  {
    "version": "0.9.21",
    "title": "Hands-On Physical Part Swaps, Wiring Camera, 3-Strike Safety & Smart Mini-Meter",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Hands-on physical part swaps for the 3A ATC Fuse, 45/5 µF Dual-Run Capacitor, Eaton C25 Contactor, and 1/5 HP PSC Fan Motor: Van Parts stages the fresh part beside the unit in a 3D Staging Holder so players can transfer wires lead-for-lead or strip, unbolt mounting screws, swap, and re-land directly into the live MNA solver (real stalls/failures on miswiring!)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Tablet Session Wiring Camera (Photo [P] + Tablet → Photos): captures crisp viewport snapshots stored in current-session memory (cleared on new ticket/reset), thumbnail grid with timestamps, click-to-zoom lightbox, and a draggable collapsible Pin Reference overlay.",
          "3-Strike Electrical & Capacitor Safety System: bare-handing live 240V or unbled capacitor terminals triggers arc flash crackle, synthesized vocal “Ouch!”, 10-second decelerating heartbeat & heavy breathing SFX, pulsing red radial vignette, and Safety Strike 1/3–2/3 warning banners. Strike 3 triggers Safety Incident — Job Terminated with Retry Job & Main Menu.",
          "Smart 2D Ladder Mini-Meter Toggle: SchematicModal displays the live Mini-Meter immediately when deployed, or a clean Pull Out Meter [2] card when stowed so players can pull out the meter without leaving the schematic."
        ]
      }
    ]
  },
  {
    "version": "0.9.20",
    "title": "Persistent Explanation Readout & Tablet Tutorial Highlighting",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Moved translateLiveReading() into shared tutorialGuidance.ts and pinned the latest reading explanation / completed step reason in both TutorialCoach and SchematicModal (above the 2D ladder) until manually dismissed with Got It."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Kept TutorialCoach mounted, visible, and interactive in the top-left corner alongside ServiceTabletModal on desktop (≥ 960 px), centering ServiceTabletModal in the remaining viewport (padding-left: 340 px) with zero overlap.",
          "Added getTabletTutorialTarget() highlighting the exact required ServiceTabletModal tab and action button (Van Parts, Work Order, Swap 3A ATC Fuse, Replace Schrader Core, repair actions, Disconnect/LOTO toggles, and Sign Off) using --glow-color / --glow-bright plus a compact Click Here pulse badge."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Removed the 1.25 s auto-dismiss timer on Split-the-System Hypothesis Checks in TutorialCoach — correct feedback stays pinned with disabled choices until the player clicks Got It / Next →."
        ]
      }
    ]
  },
  {
    "version": "0.9.19",
    "title": "Centered Desktop SchematicModal Layout & Collapsed-Coach Adaptation",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Synced TutorialCoach minimized state to App.tsx so collapsing the coach (or playing without guided onboarding) dead-centers SchematicModal across the full viewport."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Replaced justify-content: flex-end on .modal-backdrop.schematic-backdrop.with-coach with centered flexbox layout using a tight 18 px gutter (340 px left padding beside the 312 px coach card at left: 10 px).",
          "Widened desktop SchematicModal footprint (up to 1040 px, max-height min(820 px, 100vh - 96 px)) with height-capped SVG ladder scaling (zero clipped rungs/footer) and 264 px Mini-Meter column at >= 1280 px while preserving 390×844 mobile layout."
        ]
      }
    ]
  },
  {
    "version": "0.9.18",
    "title": "Stow All Fix, Two-Stage Rewards & Quiz Flow, and Direct Next Job Button",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Split JobCompleteModal into two spacious animated stages: Stage 1 (Work Order Complete: rolling cash counter, staggered +$ pop-up badges, reward chime SFX, glowing XP bar & RANK UP! banner, zero quiz clutter) → Stage 2 (dedicated Post-Call Debrief Quiz with progress pips, feedback, citation badges & score summary)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Added a dedicated Stow All [X] button right on the main bottom Tool Dock whenever any tool is out (plus [X] hotkey and smart click-open-bag stowing), and updated OB-01–OB-04 & TutorialCoach pack-up checklists to spell out exact stowing and zip-up steps.",
          "Added a direct Next Tutorial: OB-XX → / Next Career Call → button right after finishing the debrief quiz (alongside Main Menu) to launch the next call immediately with a clean workspace reset."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed Stow All across sim.worker.ts, MeterActor, ManifoldActor, ToolBagActor, and SceneManager — clears activeToolId, detaches red/black probes & amp clamp, disconnects hoses, unmounts both 3D instruments, and returns their pocket meshes visibly inside the bag. Closeout integrity now catches lingering probes or connected hoses too."
        ]
      }
    ]
  },
  {
    "version": "0.9.17",
    "title": "Restored Tutorial Glow, Persistent Schematic Coach, Debug Toggle & Full Career Reset",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Audited & repaired GLB glow bindings: expanded open-bag tool visibility range, collected all tool sub-materials with immediate live highlight color/brightness updates, added pooled box overlay glow for the merged 60A disconnect LOTO hasp, linked Dual-Run Cap lid glow, and raised elec_cover daylight emissive visibility."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Kept the top-left TutorialCoach mounted, visible, and interactive side-by-side beside SchematicModal on desktop (≥ 960 px) with zero overlap, while keeping the compact collapsible Objective Strip on mobile.",
          "Added 2-click confirmed Reset All Progress (Start Over) in both Settings → Save & Data and DevDebugPanel → QA (wipes IndexedDB fieldcraft_hvacr_db and returns cleanly to fresh Day 1 / OB-01 on Main Menu) plus Full Factory Reset (Progress + Settings) clearing all localStorage preferences."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Kept direct 3D part glow, micro-labels & micro-steps ON by default across OB-01–OB-04 & LAB-01–LAB-04 whenever Guided ON is active. Moved Fading Scaffolds (OB-02–04) to an optional off-by-default toggle in Settings → Tutorial & Display.",
          "Fixed Debug Mode persistence so turning Developer / Debug Mode OFF via ×, F9, or Settings → Save & Data writes hvac_dev = \"0\" and stays OFF even on ?debug=1 reloads."
        ]
      }
    ]
  },
  {
    "version": "0.9.16",
    "title": "11-Class Diagnostic Cue Reference, FLIR Calibration & 2026 U.S. Code Audit",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Added synthesized 60 Hz contactor_chatter mechanical buzz cue in synthEngine.ts triggered when the 24V contactor enters chatter state."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Extracted all 11 equipment classes, 12 tables, 2026 U.S. Code Appendix, and Works Cited verbatim into docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md and registered it as the single source of truth in AGENTS.md, README.md, and docs/ADDING_CONTENT_GUIDE.md.",
          "Aligned SPLIT_AC_FAULTS (Class 1 Rows 1–6 homeowner complaints, FLIR cues, cut-out-never-unsweat drier rule, 150–375 psig N₂ test), OB-04 CGA 164/166 LH valve spec, Tablet Pocket Cards (>1.5 VAC drop, Art. 120.6(7), OSHA 1910.147(e)), and QUIZ_BANK (24 items incl. new EPA 608 / ESCO 10th Ed. Aug 2026 recovery item + 40 CFR 84.106(a)(3)(ii) residential/light-commercial exemption)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Tuned Carrier 24SCA536 FLIR surface temps (pitted 1.8 Ω contactor >180°F, stalled fan motor >180°F, thermal-overload compressor dome >165°F) and fixed inverted FLIR drier Ironbow tinting so restricted filter driers render visibly cold."
        ]
      }
    ]
  },
  {
    "version": "0.9.15",
    "title": "Clean Ticket Resets, Interactive Wire Physics, Tabbed Settings & Dopamine Closeout",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Bold JobCompleteModal featuring a rolling $0 → Total payout counter, staggered line-item pop-ins, animated Career XP progress bar with level-up banner & SFX, and a spacious animated Quiz UI with progress pips, shake/glow feedback, and authoritative code citations."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Top-edge micro-label anchoring puts tool grab labels cleanly above the target tool, synced pocket tool flap-seal visibility, unrestricted OrbitControls zoom (0.05 m – 30 m), world-space non-clipping meter leads wrapping around the Carrier cabinet to DL1/DL2, and damped spring-jiggle wire physics (hover & click) at +0 idle DC.",
          "Added authentic fault cues: stalled condenser fan motor hum/wobble while compressor runs and head pressure surges, head-pressure-modulated compressor pitch, metallic overload_click, suction frost crust mesh, and reward/quiz audio cues."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Full-screen 5-tab no-scroll Settings modal (Audio, Graphics & LOD, Controls & Camera, Tutorial & Display, Save & Data) fits cleanly on 1280×800 without vertical scrolling.",
          "Enforced Return-to-Service closeout on OB-01 (remove LOTO padlock, push disconnect ON, close box door), rewrote homeowner-voiced customer complaints across OB-01–OB-04 & all 12 faults, aligned post-call debrief quizzes strictly with linkedConceptIds, and audited QUIZ_BANK/Pocket Cards against 2026 standards (CGA 164/670 A2L LH, R-290 304 g/494 g, NFPA 70E 2024 Art. 120.6, OSHA 1910.147, 40 CFR 84.106)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Clean-slate ticket resets across Web Worker and all 3D actors (ToolBagActor, MeterActor, ManifoldActor, CarrierSplitAcRig) — switching from OB-01 to Daily Call/Career/Sandbox resets bag, tools, 3D meter, manifold, probes, hoses, and screws cleanly. Left-behind tools are enforced strictly at closeout."
        ]
      }
    ]
  },
  {
    "version": "0.9.14",
    "title": "Sealed Carrier Cabinet, Raycast Occlusion, Disconnect Door, Panel Fix & Tool Glow",
    "date": "2026-12-25",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Rebuilt carrier_24sca536_shell.glb in Blender with 4 full-height stamped steel corner posts, flush wraparound louvered panels sealing the front-right gap, an enclosed internal electrical-bay bulkhead, and a tight lower-right valve cutout (57.2 KB, 3,344 tris). Added mandatory OEM manual & exploded-diagram verification rules to AGENTS.md and blender-gltf-pipeline/SKILL.md."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Kept pocket tools strictly hidden & non-clickable when the bag is closed, added direct highlight glow + micro-label onto the exact required tool inside the open bag (plus matching .dock-btn-pulse), and reframed cameraPresets.gauges."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed collapseGlbNodeToTwoBucketMeshes leaf-mesh fast path so single-primitive GLB nodes (PANEL_ELEC, DISC_HANDLE) register cleanly in raycastTargets and paint/glow material lists. Removing all 4/4 screws and clicking PANEL_ELEC now cleanly lifts and flips the cover (with direct emissive surface glow instead of a floating beacon oval).",
          "Re-aligned the hinged DISC_DOOR pivot in nema3r_disconnect_60a.glb so the front door starts closed flush over the dead-front, lugs, and T-handle, and tucked the red wire sliver completely inside the bottom liquid-tight conduit connector.",
          "Added true solid-mesh raycast occlusion & authoritative worker state guards so players can never click/hover interior parts through cabinet walls, louvers, a closed cover, closed disconnect door, or closed tool bag."
        ]
      }
    ]
  },
  {
    "version": "0.9.13",
    "title": "Bag Hitbox, Analog/Digital Manifold Separation, <=45 DC Budget & One-Click Launcher",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Added Play-FieldCraft.bat and npm run play (vite --open --host) for one-click PC browser & local Wi-Fi phone playtesting."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Collapsed non-hero GLB sub-nodes to 1 DC, culled interior disconnect/cover decals when closed, hid empty magnetic tray mesh & far/closed bag pocket tools, converted the remaining 8 v0.9.11 Blender assets to true linear RGB, lowered outdoor ACES exposure, and rerouted whip/fan wires cleanly along the conduit centerline and shroud rim (<=45 DC everywhere)."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Strictly separated the round Analog Yellow Jacket 42004 gauge housing from the rectangular Digital Fieldpiece SM482V chassis (zero overlap/clipping) and routed unhooked blue/red hoses into smooth downward hanging U-loops parked on rear hose stubs."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Added a filled invisible interior click disc inside the blue tool bag placement ring so clicking anywhere ON or INSIDE the circle immediately places the bag, and reframed the Bag camera preset so the bag, magnetic tray, and entire 3D Field Service Tablet sit cleanly above the bottom HUD on desktop & mobile."
        ]
      }
    ]
  },
  {
    "version": "0.9.12",
    "title": "Blender Tools, Service Van & Upgraded Residential Jobsite Environment",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored 5 reusable Blender tool GLBs under assets/blender/tools/ (veto_tool_bag w/ hinged BAG_FLAP + 4 individual pocket tools, field_tablet keeping live OS screen, multimeter_clamp w/ continuous swept curved split jaws & rotating dial, manifold_gauges w/ 5-lobe star handwheels, and pad_service_rig w/ recovery/vacuum/micron/scale/domed cylinder).",
          "Authored 4 reusable prop GLBs under assets/blender/props/ (service_van.glb w/ sloped hood, grille, rounded wheel arches, smooth tires, alloy hubcaps & roof ladder rack; electric_meter_base.glb; outdoor_hose_spigot.glb; instanced foundation_shrub.glb).",
          "Upgraded residential house exterior (layered lap siding, corner trim boards, foundation curb & vents, roof fascia/gutter/downspout/splash block, framed window w/ sloped sill & mullions, chamfered concrete pad & stepping stones, staggered-rail privacy fence) wired directly into jobsiteVariation.ts."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Polished shared/atc_fuse_holder.glb so the translucent purple 3A ATC blade fuse sits proudly visible inside the electrical bay; fixed WHEEL_LOBE_GEO quantization scale inversion (manifoldActor.ts), Int16Array clamping >1.0 m in mergeVertexColoredParts (meshBatcher.ts), sRGB-to-linear material colors across all 9 new GLBs, SM482V text spacing, and deterministic closed-bay occlusion culling (carrierSplitAc.ts)."
        ]
      }
    ]
  },
  {
    "version": "0.9.11",
    "title": "Modular Shared OEM Blender Kit, 2-Bucket Materials & Seeded RNG Variation",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Added 2-bucket material batcher (Matte/Dielectric vs Satin/Polished Metal) inside gltfLoader.ts, cached ModelRegistry (modelRegistry.ts), instanced hardware mini-kit pools, and closed-panel electrical bay occlusion culling to keep draw calls <= 45."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored 11 reusable shared OEM assets under assets/blender/shared/ (Eaton C25 contactor, 45/5 µF dual cap, 60A NEMA 3R disconnect, LOTO padlock, 3A ATC fuse holder, hex screw, 0.250\" spade boot, winged wire nut, ground lug, Copeland scroll compressor, brass service valves + Sporlan drier) plus carrier_24sca536_shell.glb (12/12 passing Khronos gltf-validator with 0 errors)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Added deterministic generateJobsiteVariation(seed) (@hvac/sim-career) varying cabinet finish/patina, time-of-day lighting mood, house siding/fence palette, and wire-nut colors with zero extra GLB cost — plus live Seed readout & Randomize Visual Seed button in DevDebugPanel (QA tab)."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Reduced bayLight intensity (0.55 -> 0.28) and tuned capSideDecal roughness so the white 45/5 µF ±5% decal stays crisp and never blows out under ACES Filmic tone mapping."
        ]
      }
    ]
  },
  {
    "version": "0.9.10",
    "title": "First Blender-Authored OEM Hero Asset — Eaton C25CNB130T Contactor",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Compressed to 29.5 KB (-63.3%) with EXT_meshopt_compression passing Khronos gltf-validator (0 errors, 1,348 tris). Collapsed multi-material primitives per animated node into 2 vertex-colored draw calls at runtime (net +0 DC vs procedural), preserving FLIR Ironbow tinting, tutorial glow, probe raycasting, and silent procedural fallback."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Authored eaton_c25_contactor.blend (81×50×59 mm, origin bottom-back-center) with matte charcoal-black phenolic housing, inter-pole arc barriers, slotted hex lug screws, solid copper L2–T2 shunt bar, 24V coil bobbins with 0.250\" brass spade tabs, separate PLUNGER_ARMATURE child (4.5 mm pull-in), and 6 SOCK_TERM_CON1_* empties."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Made audio settings sync immediately inside updateSettings so toggling Wind / Outdoor Breeze mute updates live audio diagnostics before the next render frame."
        ]
      }
    ]
  },
  {
    "version": "0.9.9",
    "title": "Antigravity Hooks, On-Demand Skills & Runtime GLB Asset Pipeline",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Added .agents/hooks.json with PreToolUse destructive-command guardrails (blocking rm -rf, git push --force, git reset --hard) and PostToolUse incremental typecheck on .ts/.tsx edits.",
          "Added 3 concise on-demand skills under .agents/skills/: blender-gltf-pipeline, threejs-webgl-hygiene, and mna-thermo-physics."
        ]
      },
      {
        "category": "Gameplay & Systems",
        "items": [
          "Added npm run optimize:assets (gltf-transform dedup/prune/quantize/meshopt) and npm run validate:assets (Khronos gltf-validator rejecting Severity 0 errors, non-KTX2 textures, or > 25,000 tris/appliance)."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Added runtime GlbAssetLoader (apps/web/src/render/gltfLoader.ts) wired with MeshoptDecoder + KTX2Loader (offline /basis/ transcoders), automatic SOCK_* empty binding into socketAnchors/terminalAnchors, explicit KTX2 worker disposal, and silent procedural fallback when a .glb is missing."
        ]
      }
    ]
  },
  {
    "version": "0.9.8",
    "title": "Batch Fastener Glow & Universal Panel/Fastener Reinstall Fix",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Extracted reusable ApplianceDef-driven FastenerMountManager (apps/web/src/render/fastenerMount.ts) and pure headless fastenerState helpers (@hvac/sim-career) validated by an automated round-trip catalog test covering every removable assembly in APPLIANCE_CATALOG."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Upgraded PartHighlightOverlay to a pooled InstancedMesh (capacity 16, strictly +1 DC active / 0 DC idle) so every remaining cover screw or empty hole glows simultaneously with a single concise group micro-label (e.g., 4× 5/16\" Screws — Remove / Reinstall). Non-fastener steps stay single-target."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Fixed cover screw reinstallation: reinstalled panels now expose forgiving proud empty-hole raycast hitboxes prioritized over the panel surface, plus clickable loose screws in the magnetic tray that arc straight back into their matching holes. Wrong-tool clicks clearly prompt to equip the Nut Driver."
        ]
      }
    ]
  },
  {
    "version": "0.9.7",
    "title": "Direct Part-Glow Tutorial System & Custom Highlight Settings",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Split macro beacons (Tool Bag ring/body, whole access cover, tablet, pad rig) from direct micro-part glows (individual 5/16\" hex screws, terminal pins/lugs, LOTO door/T-handle/hasp, contactor, cap, fuse, valves, handwheels, meter dial) using a reusable 1-DC Fresnel PartHighlightOverlay that preserves InstancedMesh batching."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Added Tutorial Highlight Glow controls in Settings (native RGB color picker, hex readout, 5 high-contrast presets: Cyan, Neon Lime, Amber, Magenta, White, Reset, and 25%–200% brightness slider with live preview pill) persisted in localStorage and synced live across 3D glows, macro beacons, and 2D schematic rings.",
          "Added click-through screen-projected 3D target micro-labels (e.g., L1 • RED, 5/16\" Screw #1, LOTO Hasp) and automatic pulsing borders on off-screen top camera-rail preset buttons so beginners always know where to look next."
        ]
      }
    ]
  },
  {
    "version": "0.9.6",
    "title": "In-Schematic Mini-Meter, Click-Through Fix & Beginner Guidance",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "UI & Quality of Life",
        "items": [
          "Docked interactive Mini-Meter inside SchematicModal (sage-green backlit LCD, LIVE/GHOST/LoZ/FUSE flags, 1-click mode selector synced with 3D dial, RED/BLK toggle, Clear Leads, CHK/BLD/ISO/Replace Fuse) plus pinned Active Objective Strip.",
          "Per-substep 3D beacon & highlight progression on 60A disconnect LOTO (Door → T-Handle → bottom steel padlock hasp) with enlarged hasp hitbox and ghost red padlock hover cue.",
          "Auto-advancing RED → BLK probe lead placement, synced 3D + 2D pulsing NEXT terminal tags, plain-English hover tooltips, and amber wrong-meter-dial alerts on both the 3D dial and Mini-Meter."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "180 ms modal-exit world-click cooldown plus strict Walk Mode lock-acquisition click consumption so closing Settings/Tablet/Schematic or clicking to look never opens Van Parts or triggers unintended 3D clicks."
        ]
      }
    ]
  },
  {
    "version": "0.9.5",
    "title": "Lighting Upgrade, Camera Feel, Wind Audio & Pre-Playtest Polish",
    "date": "2026-12-24",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Precision Work Mode now supports camera-relative WASD/Arrow panning, Middle-Mouse rotate (autoscroll suppressed), Left-Click micro-jitter camera restore (<= 6 px), and a 0.3×–2.5× Mouse Sensitivity slider."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Added 4-tier Graphics Quality presets (Auto → Potato / Performance / Balanced / Max) with lazy RoomEnvironment PMREM IBL, procedural brushed-metal/powder-coat/concrete micro-roughness maps, soft radial contact shadows, and ACES filmic exposure contrast.",
          "Isolated outdoor breeze onto its own Wind / Outdoor Breeze mixer bus (default 15%, 260 Hz BP + 520 Hz LP softening high-frequency hiss) with inline quick-mute toggle and instant exact-0 silence when fan RPM < 5 or muted."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Walk Mode requests Pointer Lock immediately on first desktop yard click (with instant drag-look fallback) and guards Escape against exiting pointer lock into Settings simultaneously (260 ms race window).",
          "Pinned .app-shell, .viewport-pane, .canvas-mount, and top/bottom HUD regions strictly to 100vw × 100dvh so Three.js canvas sizing can never clip camera rail buttons, utility toggles, TutorialCoach, or the Tool Dock."
        ]
      }
    ]
  },
  {
    "version": "0.9.0",
    "title": "Pre-Playtest Hero Realism & Equipment Audio Pass",
    "date": "2026-12-24",
    "isMajor": true,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Added lightweight Cache-First PWA Service Worker (public/sw.js) precaching app shell & all 14 SFX clips with LRU runtime cap (<= 60 entries) and persistent storage request."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Upgraded Eaton C25 1P+shunt contactor (DIN baseplate, arc barriers, recessed hex box lugs, copper shunt bar, amber 24V coil bobbin, beveled test plunger), brushed 45/5 µF dual-run cap with curved sidewall rating decal & 4-3-2 brass blades, and NEMA 3R disconnect hood, dead-front, padlock hasp & liquid-tight conduit connector.",
          "Authentic 10/12/18 AWG conductor gauges, 0.250\" female quick-connect crimp boots, weatherproof inline purple 3A ATC blade fuse holder, properly oriented winged wire nuts, galvanized grounding lug, tapered split True-RMS clamp jaws, smoothed Service Van tires, and elevated disconnect beacon.",
          "Added 5th mixer bus (equipmentGain — \"Unit / Fan Noise\", default 35%) with inline quick-mute toggle in Settings, softened fan airflow EQ (290 Hz BP + 950 Hz LP roll-off), and live Equip Bus / Live Fan Gain diagnostics in DevDebugPanel."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Refactored floating top/bottom HUD rails so TutorialCoach and Precision Work hint pills stay cleanly clear of wrapped camera/tool rows across 1280×800, narrow ~800px desktop (including Tap: RED & LOTO badge), and 390×844 mobile."
        ]
      }
    ]
  },
  {
    "version": "0.8.0",
    "title": "Tactile Fasteners, 3× Magnifying Loupe & Pocket Cards",
    "date": "2026-12-24",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Touch-first 3× Magnifying Loupe: long-press (> 180 ms) in Work Mode with probes, driver, or pliers to project a 128×128 px reticle loupe 72 px above your pointer/thumb using a reusable 256×256 WebGLRenderTarget."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Helical screw spin + axial extraction (1.2 s manual / 0.35 s M12 impact driver) arcing smoothly into the exact open magnetic tray slot — zero extra draw calls or duplicate screws.",
          "2-stage electrical access cover lift-and-lean transition (clear of flange tabs, then flip face-up) plus damped rattle feedback when clicking a bolted panel."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Added 5 laminated Pocket Reference Cards in Service Tablet → Pocket Cards (Ohm's/Watt's Law, C-S-R Winding Math, 4-3-2 Dual-Run Cap, Superheat/Subcooling Dew vs. Bubble Matrix, NFPA 70E Live-Dead-Live). Respects examConstraints.disableCheatSheet."
        ]
      }
    ]
  },
  {
    "version": "0.7.1",
    "title": "Hardware-Aware Auto-Detect & Customizable LOD",
    "date": "2026-12-22",
    "isMajor": false,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Automatic GPU/CPU/RAM hardware profiler (Low / Medium / High / Ultra) selects the ideal default LOD scale."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Ultra (200%) disables all interior distance culling; Low toggles distant condenser fins, tiny tray screws, and menu bokeh dust cleanly."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Customizable LOD Detail Presets (Auto, Low, Medium, High, Ultra) and 50%–200% Distance Slider in Settings."
        ]
      }
    ]
  },
  {
    "version": "0.7.0",
    "title": "Diagnostic Learning Lab & Steam-Style Release Hub",
    "date": "2026-12-22",
    "isMajor": true,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "4 Zero-Penalty Safe Mistake Labs (LAB-01 to LAB-04) in Tablet → Dispatch / Sandbox: Live-Ω fuse pop, L1+L2 clamp flux cancellation, Ghost Voltage LoZ trap, and unisolated cap skew.",
          "Fading Scaffolds automatically step help back across tickets (OB-01 Full → OB-02 Assisted → OB-03 Light → OB-04 Solo Prep)."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Split-the-System Hypothesis Checks ask quick diagnostic reasoning questions right after key measurements before repairs.",
          "Main Menu version badge (v0.7.0) with Steam-inspired Update & Patch Notes history hub."
        ]
      }
    ]
  },
  {
    "version": "0.6.0",
    "title": "Performance Overhaul, Zero-Buzz Audio & Guided Tutorial v2",
    "date": "2026-12-22",
    "isMajor": true,
    "categories": [
      {
        "category": "Gameplay & Systems",
        "items": [
          "Lazy jobsite initialization + shader compile warm-up behind a branded Loading Screen, Graphics Quality presets (Auto/Low/Medium/High), LOD culling, and dirty-flag GPU uploads.",
          "Updated 5-stage academy roadmap starting with a dedicated Stage 0 Shop Electrical Training Bench."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Fixed fanModGain modulator leak that caused buzzing on the Main Menu and after pulling the 60A disconnect."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Guided Tutorial v2: pulsing 3D Target Beacons, single-action live micro-steps, one-click Show Me camera framing, Live Reading Translator, and 14-term glossary chips."
        ]
      }
    ]
  },
  {
    "version": "0.5.3",
    "title": "Grounded Service Rig & Hose-Coupled 3D Gauges",
    "date": "2026-12-22",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Added clickable blue/red quick-couplers directly on the manifold flare ports; needles rest at 0 psig until hoses connect and sweep live."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Repositioned Digital Charging Scale + Tank, Vacuum Pump, and Recovery Machine onto a grounded rubber mat clear of the house wall and flipped cover."
        ]
      }
    ]
  },
  {
    "version": "0.5.2",
    "title": "Horizon Main Menu Soundtrack",
    "date": "2026-12-22",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "New default Horizon soundtrack: 4.2 s concert hall reverb, swelling strings, felt piano melody, pulsing arpeggio, and French horn counter-melody."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Live Menu Soundtrack switcher in Settings (Horizon Sim / Goth House Alt)."
        ]
      }
    ]
  },
  {
    "version": "0.5.1",
    "title": "Open Fan Shroud, Dead-Stop Physics & Textured Tool Bag",
    "date": "2026-12-22",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Cut a real circular ExtrudeGeometry fan opening and arranged 36 fins as a hollow U-coil so blades, motor & scroll compressor show through the grille rings.",
          "Redrew the cover wiring sticker (768×960) and 2D Ladder Schematic (460×350) to match 1-to-1 with real Carrier 24SCA536 ANSI/NEMA layout.",
          "Hollow 1200D Cordura tool bag with amber stitching, zipper, FieldCraft badge, 4 distinct low-poly tools, and powered-on 3D OS tablet screen."
        ]
      },
      {
        "category": "Adjustments & Fixes",
        "items": [
          "Bearing-friction coast-down brings the condenser fan to an exact 0 RPM dead stop within ~2.3 s after pulling the disconnect."
        ]
      }
    ]
  },
  {
    "version": "0.5.0",
    "title": "OEM 3D Model & Complete Factory Harness Upgrade",
    "date": "2026-12-21",
    "isMajor": true,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Multi-waypoint spline Verlet cables with tangent-aligned heat-shrink ferrules and split socket/probe anchors.",
          "Louvered ribs, Eaton C25 contactor shunt bar, dual-cap strap & bosses, HPS/LPS switches, split-jaw multimeter, and 5-lobe manifold star-wheels."
        ]
      }
    ]
  },
  {
    "version": "0.4.0",
    "title": "Hybrid FPS Walk Mode & FieldCraft Service Van",
    "date": "2026-12-21",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "WASD/Arrows + Shift + C crouch (1.62 m ↔ 0.88 m), Pointer Lock + drag-look fallback, sliding collisions, and grass/concrete footsteps."
        ]
      },
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Expanded backyard lawn, cedar fence, driveway, and white FieldCraft HVAC/R Service Van with clickable sliding cargo door."
        ]
      }
    ]
  },
  {
    "version": "0.3.0",
    "title": "Full-Screen Diegetic 3D World Overhaul",
    "date": "2026-12-21",
    "isMajor": true,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "In-world 3D True-RMS Multimeter and Yellow Jacket / SM482V Manifold Gauges with sweeping needles & rotating dials."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Clickable OEM cover schematic pops up the live 2D Ladder (L); Rugged Service Tablet (T) houses Work Order, Van Parts, PT Chart & Dispatch."
        ]
      }
    ]
  },
  {
    "version": "0.2.2",
    "title": "Dedicated Nocturnal Workshop Main Menu",
    "date": "2026-12-21",
    "isMajor": false,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Late-night shop bay with BAY 04 LED board, crimson tool chest, lit multimeter/gauges, copper coils, and bokeh dust motes."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "items": [
          "Minimal streamlined menu card and Escape-key Settings modal."
        ]
      }
    ]
  },
  {
    "version": "0.2.1",
    "title": "Developer / Debug QA Inspector",
    "date": "2026-12-21",
    "isMajor": false,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Perf, Physics, QA, and Log ring-buffer tabs plus one-click bay/fault/Black Box helpers."
        ]
      }
    ]
  },
  {
    "version": "0.2.0",
    "title": "Hybrid Sample & Physical Acoustics Audio Engine",
    "date": "2026-12-21",
    "isMajor": true,
    "categories": [
      {
        "category": "Visuals, 3D & Audio",
        "items": [
          "Multi-sample mechanical clicks, latches, switches, cloth zip, 60/120/180 Hz scroll hum, and 3-blade BPF fan airflow."
        ]
      }
    ]
  },
  {
    "version": "0.1.0",
    "title": "FieldCraft 3D Foundation & Carrier 24SCA536 Vertical Slice",
    "date": "2026-12-21",
    "isMajor": true,
    "categories": [
      {
        "category": "New Features",
        "items": [
          "Monorepo isolating pure physics kernels (@hvac/sim-*) from Three.js/Preact UI with 25 automated Vitest benchmarks."
        ]
      }
    ]
  }
];
