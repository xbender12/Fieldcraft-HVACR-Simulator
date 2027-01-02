export type PatchHighlightTag = 'NEW' | 'FIX' | 'PERF' | 'AUDIO' | '3D' | 'EDU';

export interface PatchNoteRelease {
  version: string;
  date: string;
  badge: string;
  title: string;
  summary: string;
  highlights: Array<{ tag: PatchHighlightTag; text: string }>;
}

/**
 * Single source of truth for the in-game version badge & Steam-style Patch Notes modal.
 * Keep in sync with `docs/CHANGELOG.md` on every milestone release (enforced by AGENTS.md).
 * Multi-pass features roll up into clean milestone cards rather than micro-patch sprawl.
 */
export const APP_VERSION = '0.16.0';

export const PATCH_NOTES: PatchNoteRelease[] = [
  {
    version: '0.16.0',
    date: '2027-01-01',
    badge: 'WALK-IN COOLER & ROOFTOPS',
    title: 'Commercial Walk-In Cooler, Multi-Refrigerant PT, Rooftop Layouts & Ladder Access',
    summary:
      'Ships FieldCraft 3D’s third complete appliance class across all three passes: 20 new Blender Meshopt GLBs (80/80 validated), R-448A/R-449A high-glide PT curves, 21 walk-in faults, a two-zone 208/240 VAC pump-down MNA solver, seeded restaurant & multi-unit rooftop layouts, van/fixed ladder access, Ground Floor/Roof 2D Property Maps, and full Career Dispatch integration.',
    highlights: [
      { tag: '3D', text: '20-Asset Walk-In Cooler & Rooftop Blender Kit (80/80 Validated GLBs): Adds walkin_box, walkin_evap, walkin_condenser, 10 swappable indoor/outdoor parts, 3 OSHA roof ladders, 3 rooftop decoy units (RTU & comfort condensers), and instanced roof_curb_exhaust curbs — all <= 45 draw calls.' },
      { tag: 'NEW', text: 'Multi-Refrigerant Engine & 21 Walk-In Faults: Least-squares Antoine Bubble/Dew curves for R-448A (~10.1°F glide) & R-449A (~9.1°F glide) plus R-404A and R-134a, Paragon 8145 off-cycle defrost, pump-down sequence, sight-glass flashing, filter-drier ΔT, two-zone 208/240 VAC MNA, 2-zone SVG ladder schematic, Cooler Pocket Card, and WIC-01–WIC-03 guided onboarding.' },
      { tag: 'NEW', text: 'Commercial Restaurant & Rooftop Seed Lots: Deterministic back-of-house kitchen + walk-in cooler placement, seed-driven Rooftop vs. Top-Mount condenser variants, Sandbox placement & ladder overrides, and strict indoor weather exclusion keeping rain/snow/dust strictly outdoors in the alley & on the roof.' },
      { tag: 'NEW', text: 'Fixed & Van Extension Ladder Access: Climb built-in exterior wall ladders or grab ext_ladder_stowed from the Service Van roof rack, carry & deploy it against the roofline, and climb onto the roof to unlock Roof / Cond & Elec Bay quick-jumps.' },
      { tag: 'NEW', text: 'Multi-Unit Rooftop Identification, Floor/Roof 2D Map & Career Dispatch: Distinguish the target condensing unit from 2–4 healthy decoy RTUs/ACs using brand/ID tags, line-set alignment over the dashed walk-in outline on the 2D Property Map (Ground Floor ↔ Roof toggle), and live probes; full Career Dispatch integration with climate-weighted faults across all 6 U.S. districts.' }
    ]
  },
  {
    version: '0.15.0',
    date: '2027-01-01',
    badge: 'PROCEDURAL LOTS & OBSTACLES',
    title: 'Modular Blender Prop Kit, Seeded Lots, Arrival Obstacles & 2D Property Map',
    summary:
      'Brings 16 new Blender-authored modular prop GLBs (49/49 validated) together with deterministic Master & shareable Property Seeds, a 3-layer Residential/Commercial lot generator, van-to-unit arrival gameplay, latched gates, numeric keypad doors, playfully floaty clutter bin physics, and a color-coded 2D Property Map.',
    highlights: [
      { tag: '3D', text: '16-Asset Modular Blender Prop Kit (`146.9 KB` Meshopt): Adds 3 fern variants, desert agave & lush yard shrubs, tintable canopy tree, slate/sandstone pavers, border brick, cedar plank, granite boulder, hinged side-yard gate, commercial steel door + numeric keypad box, tote/roll-cart clutter bins, and a roof-rack HVAC service van (all instanced under <= 45 draw calls).' },
      { tag: 'NEW', text: 'Master Career Seed & Shareable Property Seeds: Pick or randomize a Master Career Seed on New Career to drive deterministic daily calls, weather, and child Property Seeds (e.g. `PHX-8492`). Type any seed in Sandbox + `Apply Seed` to reproduce the exact lot, landscaping, access code, and fault identically.' },
      { tag: 'NEW', text: 'Smart 3-Layer Lot Generator: Rule-based lot grammar connects Street → Driveway+Van → Building → Path/Entry → Work Pad for Residential (Carrier AC) and Commercial (Pitco SG14 / Commercial AC), stamps brick/plank garden beds & alternating pavers via strict exclusion masks, and scatters biome-matched foliage with 2D value noise.' },
      { tag: 'NEW', text: 'Van Spawn, Gate/Keypad Obstacles & Floaty Clutter Bins: Non-tutorial jobs spawn beside your Service Van with top-bar quick-jumps locked until arrival (unlocks `Van` jump back). Unlatch side-yard gates (`yard_gate`), unlock commercial doors with a 4-digit PIN keypad, and kick/grab/toss playfully floaty (~63% gravity) storage totes & roll-carts.' },
      { tag: 'NEW', text: 'Color-Coded 2D Property Map (`Map [M]` & Tablet): Live SVG overhead lot map showing street, driveway, van, building, path, work pad, fence, gate/keypad door (with PIN badge), garden beds, foliage, clutter bins, live player position/heading arrow, and one-click Copy Seed.' }
    ]
  },
  {
    version: '0.14.0',
    date: '2027-01-01',
    badge: 'CLIMATE DISTRICTS & BIOMES',
    title: 'U.S. Climate Districts, 3D Outdoor Yard Biomes & Active Weather',
    summary:
      'Expands Career and Sandbox across 6 color-coded IECC U.S. climate districts and 18 NOAA/BLS-grounded cities with a zoomable U.S. territory map, rank-gated relocation, weather surge bonuses, code-driven 3D outdoor yard biomes, and lightweight active weather particles.',
    highlights: [
      { tag: 'NEW', text: 'Zoomable U.S. District Map & Lower City Stats Drawer: Explore 6 color-coded climate regions (Desert Southwest, Humid Gulf & South, Southeast Piedmont, Cold Northeast & Midwest, High-Altitude Rockies, Pacific Marine) and 18 major cities with IECC zones, elevations (3–5,310 ft), NOAA 4-season temps/RH, BLS wage multipliers (0.95×–1.30×), physical 1–5 difficulty ratings, and dominant regional faults.' },
      { tag: 'NEW', text: 'Territory Relocation & Weather Surge Economy: Choose any starting city on New Career and unlock relocation by rank (Journeyman same-district / Easy-Moderate, Lead Tech nationwide). Deterministic daily weather drives live Carrier AC ambient/elevation physics plus +15%–25% surge bonuses on rain, dust haze, cold snaps, heatwaves, and snow.' },
      { tag: '3D', text: 'Code-Driven 3D Outdoor Yard Biomes: Adapts Carrier AC ground, gravel/snowpack, foliage, siding tint, roughness, and sky lighting per district and season — Desert Southwest tan xeriscape & sage shrubs, Humid Gulf deep lush grass, Cold NE/Rockies winter snowdrifts, and Pacific Marine damp dark lawn — while keeping electrical stickers and multimeter LCD contrast crisp.' },
      { tag: '3D', text: 'Lightweight Active Weather System: Pooled, <= 1 DC falling rain streaks (damp concrete sheen), drifting snowflakes (winter frost ground), and warm windblown desert dust motes (FogExp2 horizon haze), scaled by Graphics/LOD presets, clipped away from close-up electrical bays, and strictly disabled indoors inside the Pitco SG14 kitchen.' },
      { tag: 'NEW', text: 'Sandbox Region / City Controls & Clean Milestone Notes: Pick any U.S. city, season, weather mode, and time of day live in Sandbox to watch biomes, particles, ambient temp, and PT Chart elevation update instantly. Historical micro-patches are now grouped into clean milestone release cards.' }
    ]
  },
  {
    version: '0.13',
    date: '2026-12-31',
    badge: 'CAREER LOOP & 3D SHOP',
    title: 'Career Economy, S/A/B/C Grading, 3D Studio Tool Shop & Live Perks',
    summary:
      'Consolidated milestone covering v0.13.0–v0.13.2: XP-gated tech ranks, balanced commissions, S/A/B/C Job Paystubs, calendar-synced Daily Dispatch & Return-Visit Follow-Ups, the dark brushed-metal 3D Studio Inspect Room Tool Shop, and live gameplay perks across upgraded tools.',
    highlights: [
      { tag: 'NEW', text: '4 XP Tech Ranks & Balanced Dispatch: Apprentice → Journeyman (600 XP) → Lead Tech (1,800 XP) → Master Tech (3,800 XP), 3-call Daily Dispatch Board, and hybrid Specialty Return Visits (+$45 trip fee & Follow-Up persistence until the required specialty tool is owned).' },
      { tag: 'NEW', text: 'S/A/B/C Job Grading & Paystub Debrief: First-Time Fix (+25% cash & XP), Safety & Craftsmanship scoring, itemized wholesale Parts-Cannon deductions, grade multipliers (S 1.25× to C 0.85×), and animated rolling cash/XP paystubs with zero overflow.' },
      { tag: '3D', text: '3D Studio Inspect Room Tool Shop: Pooled single-context WebGL turntable (zero context leaks across repeated opens) displaying 12 real-world priced tools across Common–Legendary rarity rim lighting, drag-to-rotate, scroll zoom, category filters, and instant Follow-Up unlock badges.' },
      { tag: 'FIX', text: 'Live Tool Perks & Playtest Polish: Faster screw drivers (0.75s / 0.35s), backlit anti-blowout SC680 LCD, Inrush/Wireless meter HUD, Pitco 4.00" W.C. Digital Manometer (`3: Manometer`), SM482V auto SH/SC HUD, Career FLIR camera unlock, and instant manometer UI flush.' }
    ]
  },
  {
    version: '0.12',
    date: '2026-12-30',
    badge: 'PITCO SWAP PARITY',
    title: 'Pitco SG14 Physical Part Swaps, NFPA 54 Soap Gate & Stabilization',
    summary:
      'Consolidated milestone covering v0.12.0–v0.12.1: full hands-on bag-staged drag-and-drop swap parity for all 5 Pitco SG14 components, mandatory NFPA 54 gas-valve soap-bubble leak verification, Hot-Side Pocket Reference Card, and playtest hitbox/hotkey stabilization.',
    highlights: [
      { tag: '3D', text: 'Shared Pitco Physical Swap Controller: All 5 swappable fryer parts stage into a grounded bag-side New Part Box beside the salvage mat with pulsing green Ghost Sockets, collider-clamped Hold-LMB drag-to-snap, gravity drop, and click-to-snap fallback.' },
      { tag: 'NEW', text: 'NFPA 54 Gas-Valve Soap-Check Gate: Disturbing gas fittings requires applying Tool [4] Big Blu Soap to the 3D gas_valve_union (rendering instanced soap bubbles) before signing off the work order.' },
      { tag: 'EDU', text: 'Hot-Side Pocket Reference Card: Quick-access modal and Tablet Pocket Card #6 synced directly from PITCO_DIAGNOSTIC_THRESHOLDS (550–750 mV OC, ≥ 325 mV loaded, 4.0" NG / 10.0" LP W.C., 450°F hi-limit).' },
      { tag: 'FIX', text: 'Hitboxes, Hotkeys & Perimeter Wiring: Fixed open-door raycast leak, hover clearing across cameras, direct [1]–[4] tool hotkey switching, multi-stage Van Parts Tablet flow, Pitco perimeter wire droop, ~20 mm terminal glow overlays, and Brown (BR) cover sticker wire.' }
    ]
  },
  {
    version: '0.11',
    date: '2026-12-30',
    badge: 'ENVIRONMENTS, WIRES & QA',
    title: 'Procedural Environments, Unified Part Swaps & Physical Bay Wiring',
    summary:
      'Consolidated milestone covering v0.11.0–v0.11.8: modular outdoor yard and commercial kitchen layouts, calendar-synced seasons & dusk/night lighting, full AC + Fryer tutorial tracks, unified Carrier physical part swaps, container-strict bay wiring, and playtest polish patches.',
    highlights: [
      { tag: '3D', text: 'Modular Yard & Kitchen Kits: 5-GLB residential yard (4 presets w/ flush Box3 cedar fences & driveway) and 5-GLB commercial kitchen (3 presets), Spring/Summer/Fall/Winter foliage tints, and Morning/Midday/Golden Hour/Dusk-Night lighting with porch sconces.' },
      { tag: '3D', text: 'Unified Carrier AC Part Swaps & Wire Physics: Bag-side New Part Box + salvage mat, collider-clamped drag-to-snap for 3A fuse / 45/5 µF cap / C25 contactor, container-strict bay wire containment, 3-grommet routing, tug/jiggle/tuckable leads, and COIL_B terminal fixes.' },
      { tag: 'FIX', text: 'Sign-Off Gate & Stabilization: Appliance-isolated Work-Order Sign-Off checklist preventing premature cash-outs, strict Calendar ↔ Season sync, Appliance Plugin Registry, leap-year calendar fix, PCFShadowMap migration (zero deprecation warnings), and flat GPU leak plateaus.' },
      { tag: 'EDU', text: 'Full AC & Fryer Training Tracks: Added FRY-01–FRY-03 hot-side onboarding, mandatory OB-03 dual-leg capacitor discharge, Disconnect Leads buttons, 8-way resizable pinned photos, Sandbox Environment Bar, and the visual Roadmap & Features tab.' }
    ]
  },
  {
    version: '0.10',
    date: '2026-12-26',
    badge: 'UNIT #2 — HOT SIDE',
    title: 'Pitco SG14 Standing-Pilot Commercial Gas Fryer & Kitchen Kit',
    summary:
      'Introduces FieldCraft 3D’s second complete appliance class inside a modular restaurant cookline with 7 new Blender Meshopt GLBs, a 9-node DC millivolt solver, oil-vat thermal runaway physics, 8 field faults, and a 2D millivolt ladder schematic.',
    highlights: [
      { tag: '3D', text: '7 New Blender Meshopt GLBs: pitco_sg14_shell, pitco_sg14_parts, and 5 modular commercial kitchen kit assets (floor tile, backsplash, Type I hood, gas drop, prep table) batched tightly under the 45-DC budget.' },
      { tag: 'NEW', text: '9-Node Millivolt & Oil Vat Physics: Standing-pilot thermopile OC/loaded mV drops, Robertshaw 7000MVRLC valve dropout, ±5°F operating thermostat cycling, 450°F manual-reset hi-limit lockout, oil smoke cues, and 2D millivolt ladder schematic with mV DC meter mode.' }
    ]
  },
  {
    version: '0.9',
    date: '2026-12-25',
    badge: 'BLENDER KITS & HARDENING',
    title: 'Blender OEM Asset Pipeline, Hero Realism, Audio Buses & Safety',
    summary:
      'Consolidated milestone covering v0.9.0–v0.9.23: transitioned core hardware/tools/van/props to 21 validated Blender Meshopt .glb assets, shipped 4-tier graphics presets, direct part-glow tutorials, session wiring camera, 3-strike shock safety, and upbeat Adventure menu music.',
    highlights: [
      { tag: '3D', text: 'Modular Blender OEM Kit & 2-Bucket Materials: Converted Eaton C25 contactor, dual-run cap, Copeland scroll compressor, NEMA 3R disconnect, Carrier WeatherArmor shell, Veto tool bag, meters, manifolds, pad rig, and Service Van to validated Meshopt GLBs with 2-bucket Metal/Matte batching.' },
      { tag: 'NEW', text: 'Hands-On UX, Photos & Safety: Added permanent open-top tool bag visibility, Stow All [X], direct per-part & batch fastener glow, Snap Photo [P] w/ pinned reference, 3-strike bare-hand 240V/charged-cap shock safety, persistent Reading Translator, and two-stage Rewards → Quiz debrief.' },
      { tag: 'AUDIO', text: '5-Bus Audio & Adventure Theme: Added dedicated Equipment and Wind buses with exact-zero disconnect silencing, drop-in audio override loader, upgraded cash/XP/shock SFX, and the upbeat Terraria-inspired Adventure menu soundtrack.' },
      { tag: 'PERF', text: '4-Tier Graphics Presets & E2E Rigor: Added Potato/Performance/Balanced/Max presets with PMREM IBL, procedural micro-roughness, solid-mesh raycast occlusion, PWA offline caching, and clean-slate ticket resets under 45 draw calls.' }
    ]
  },
  {
    version: '0.8',
    date: '2026-12-23',
    badge: 'TACTILE POLISH',
    title: 'Tactile Fastener Animations & Laminated Pocket Reference Cards',
    summary:
      'Added helical screw extraction/reinstall arcs into the magnetic tray, 2-stage electrical cover lift-and-lean animations, and 5 scannable Field Pocket Reference Cards inside the Service Tablet.',
    highlights: [
      { tag: '3D', text: 'Zero-GC helical screw removal/reinstall animations arcing into magnetic tray slots (1.2s manual / 0.35s impact) plus 2-stage electrical cover lift-and-lean with bolted rattle feedback.' },
      { tag: 'EDU', text: 'Added Pocket Cards tab (Ohm’s/Watt’s Law, C-S-R Winding Math, 4-3-2 Dual Cap Guide, SH/SC Dew vs Bubble Matrix, and NFPA 70E Live-Dead-Live steps).' }
    ]
  },
  {
    version: '0.7',
    date: '2026-12-22',
    badge: 'LEARNING & LOD',
    title: 'Patch Notes Hub, Hypothesis Checks, Mistake Labs & Hardware LODs',
    summary:
      'Consolidated milestone covering v0.7.0–v0.7.1: added the Steam-style Patch Notes modal, Split-the-System Hypothesis Checks, 4 zero-penalty Mistake Labs, Fading Scaffolds, and hardware-aware customizable LOD scaling.',
    highlights: [
      { tag: 'EDU', text: 'Added interactive Split-the-System Hypothesis Checks across OB-02–OB-04 and 4 zero-penalty Mistake Labs (Live-Ω fuse pop, L1+L2 clamp cancel, ghost voltage LoZ, unisolated cap bleed).' },
      { tag: 'PERF', text: 'Added automatic GPU/CPU/RAM hardware capability detection with persisted LOD mode presets and distance scaling (50%–200%) inside Settings.' }
    ]
  },
  {
    version: '0.6',
    date: '2026-12-21',
    badge: 'PERF & GUIDED COACH',
    title: 'Guided Tutorial v2, Loading Screen & Zero-Buzz Audio Fix',
    summary:
      'Lazy-loaded jobsite 3D actors behind a branded Loading Screen with shader warm-up, fixed the fan-modulator audio buzz leak, and upgraded TutorialCoach with 3D beacons, Show Me framing, Reading Translator, and glossary chips.',
    highlights: [
      { tag: 'PERF', text: 'Lazy jobsite init, shader pre-compilation, dirty-flag GPU updates, throttled Walk raycasting, and adaptive DPR safeguard.' },
      { tag: 'AUDIO', text: 'Fixed continuous fan modulator buzz leak so Main Menu and disconnected units sit at exact zero hum.' }
    ]
  },
  {
    version: '0.5',
    date: '2026-12-20',
    badge: 'OEM MODELS & SCHEMATICS',
    title: 'Open Top Shroud, 1-to-1 Ladder Schematics & Factory Wiring Pass',
    summary:
      'Consolidated milestone covering v0.5.0–v0.5.3: full multi-waypoint factory wiring harness, real circular-cutout open top fan shroud with complete 0-RPM coast-down, 1-to-1 ANSI/NEMA ladder schematic sticker, TutorialCoach v1, textured tool bag, and Horizon ambient menu music.',
    highlights: [
      { tag: '3D', text: 'Complete 13-conductor harness with ferrules, real ExtrudeGeometry top fan shroud exposing spinning 3-blade prop & compressor, and textured 1200D Cordura tool bag.' },
      { tag: 'AUDIO', text: 'Added 90 BPM cinematic Horizon ambient menu soundtrack alongside Goth House lo-fi selector.' }
    ]
  },
  {
    version: '0.1–0.4',
    date: '2026-12-18',
    badge: 'FOUNDATION',
    title: 'Core Solvers, Carrier 24SCA536 Slice, Diegetic Tools & Walk Mode',
    summary:
      'Consolidated foundation releases establishing FieldCraft 3D: headless Complex MNA & Antoine PT physics kernels, Carrier 24SCA536 3D unit, hybrid realistic audio, dedicated Main Menu workshop, Developer Debug Mode, full-screen diegetic 3D Multimeter/Manifold/Tablet, and FPS Walk ↔ Precision Work controls.',
    highlights: [
      { tag: 'NEW', text: 'Headless monorepo (@hvac/schema, sim-electrical, sim-thermo, sim-career, catalog) with Complex AC MNA solver, 6-refrigerant Antoine PT tables, and 2026 EPA/A2L compliance math.' },
      { tag: '3D', text: 'Full-screen diegetic 3D viewport with interactive Multimeter, Analog/Digital Manifold + Pad Rig, clickable cover wiring schematic pop-up, Rugged Field Service Tablet, FPS Walk Mode, and parked Service Van.' }
    ]
  }
];
