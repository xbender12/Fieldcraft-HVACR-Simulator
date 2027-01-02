export type RoadmapStageId = 'prototype' | 'vertical_slice' | 'production' | 'beta' | 'release';
export type RoadmapStatus = 'live' | 'in_progress' | 'planned';

export interface RoadmapStage {
  id: RoadmapStageId;
  label: string;
  subtitle: string;
  state: 'done' | 'current' | 'upcoming';
}

export interface RoadmapFeatureItem {
  name: string;
  detail: string;
  status: RoadmapStatus;
}

export interface RoadmapCategory {
  id: string;
  title: string;
  summary: string;
  items: RoadmapFeatureItem[];
}

/**
 * Single source of truth for the Patch Notes modal "Roadmap & Features" tab.
 * Mirrors docs/ROADMAP_AND_STATUS.md — keep statuses honest and synced on releases.
 */
export const ROADMAP_STAGES: readonly RoadmapStage[] = [
  { id: 'prototype', label: 'Prototype', subtitle: 'Core solvers & 3D rig', state: 'done' },
  { id: 'vertical_slice', label: 'Vertical Slice', subtitle: 'Carrier 24SCA536 loop', state: 'done' },
  { id: 'production', label: 'Production', subtitle: 'Multi-unit expansion', state: 'current' },
  { id: 'beta', label: 'Beta', subtitle: 'Full curriculum & exams', state: 'upcoming' },
  { id: 'release', label: 'Release', subtitle: 'Public 1.0 launch', state: 'upcoming' }
];

export const ROADMAP_CATEGORIES: readonly RoadmapCategory[] = [
  {
    id: 'appliances',
    title: 'Appliances',
    summary: 'Real-dimension OEM equipment built from manuals and exploded diagrams.',
    items: [
      { name: 'Carrier 24SCA536 Split AC', detail: '3-ton R-454B / R-410A condenser with 1P+shunt contactor, dual cap, scroll comp & 60A disconnect.', status: 'live' },
      { name: 'Pitco SG14 Commercial Gas Fryer', detail: 'Standing-pilot 110k BTU tube-fired fryer with Robertshaw 7000MVRLC valve & oil vat physics.', status: 'live' },
      { name: 'Thin Appliance Plugin Registry', detail: 'Unified worker & 3D render adapters for adding new equipment classes cleanly.', status: 'live' },
      { name: 'Walk-In Cooler / Freezer', detail: 'Two-zone pump-down cooler, R-404A/R-448A/R-449A/R-134a, 21 faults, rooftop decoys, ladders & 20 new GLBs.', status: 'live' },
      { name: 'Reach-In Coolers & R-290 Units', detail: 'Delfield-class freezer, SNAP Rule 26 R-290 reach-in & refrigerated prep table.', status: 'planned' },
      { name: 'Ice Machine, Furnace & 460V RTU', detail: 'Wave 2–3 commercial ice maker, gas furnace IFC/flame rod, 3-phase RTU, electric fryer & patio heater.', status: 'planned' }
    ]
  },
  {
    id: 'physics',
    title: 'Physics & Diagnostics',
    summary: 'Readings emerge directly from mathematical solvers — zero scripted fake triggers.',
    items: [
      { name: 'Complex AC/DC MNA Solver', detail: '1P+shunt live legs, C-S-R windings, ghost V vs LoZ, live-Ω fuse pop & paired-wire clamp cancel.', status: 'live' },
      { name: '9-Node Millivolt & Oil Vat Kernels', detail: 'OC vs loaded mV drops, corroded spades, ±5°F cycling & 450°F PP10084 hi-limit lockout.', status: 'live' },
      { name: 'Antoine PT & 2026 Compliance', detail: '6 refrigerants (Bubble/Dew glide), altitude shifts, FLIR Ironbow & EPA/UL/SNAP rules.', status: 'live' },
      { name: '3D Multimeter, Manifold & Ladder', detail: 'Rotary dial, mV DC mode, analog/digital gauges & live 2D schematics.', status: 'live' },
      { name: 'Hands-On Part Swaps & Ghost Sockets', detail: 'Click-to-pull blown fuse → green ghost socket snap-in, plus physical cap/contactor/fan swaps.', status: 'live' },
      { name: 'Brazing & Sealed-System Workflow', detail: 'Nitrogen purge, oxy-acetylene brazing & TXV/filter-drier replacement physics.', status: 'planned' }
    ]
  },
  {
    id: 'environments',
    title: 'Environments & Seasons',
    summary: 'Modular Blender GLB jobsite kits arranged with zero-clipping clearance bounds.',
    items: [
      { name: 'Modular Residential Yard Kit', detail: '5 GLBs across 4 presets (Open Patio, Side Alley, Corner Alcove, Breezeway) with flush Box3 fences.', status: 'live' },
      { name: 'Modular Commercial Kitchen Kit', detail: '5 GLBs across 3 presets (Wide Cookline, Tight Diner Corner, Prep Alcove) batched to 2 static DC.', status: 'live' },
      { name: 'Calendar Seasons & Atmosphere', detail: 'Spring/Summer/Fall/Winter foliage & temps, Morning/Midday/Golden Hour/Dusk lighting & sconces.', status: 'live' },
      { name: 'U.S. Climate Districts, 3D Biomes & Weather', detail: '6 IECC districts, 18 NOAA/BLS cities, zoomable U.S. map, relocation, 3D yard biomes & active rain/snow/dust.', status: 'live' },
      { name: 'Seeded Property Lots, Obstacles & 2D Map', detail: 'Shareable Property Seeds, 3-layer Residential/Commercial lots, van spawn, latched gates, PIN keypads, floaty bins & live 2D Property Map.', status: 'live' },
      { name: 'Dedicated Shop Electrical Bench', detail: 'Stage 0 interactive trainer board for meter modes, voltage drops & ladder practice.', status: 'planned' }
    ]
  },
  {
    id: 'career',
    title: 'Career & Progression',
    summary: 'Structured onboarding tracks, realistic work orders & long-term shop growth.',
    items: [
      { name: 'AC & Fryer Guided Tutorials', detail: 'OB-01–04 (Cold-Side) and FRY-01–03 (Hot-Side) with Hypothesis Checks & 4 safe Mistake Labs.', status: 'live' },
      { name: 'Career Calendar, Payouts & FSRS', detail: 'IndexedDB save migration, choreographed cash/XP closeout, Daily Calls & spaced-repetition quizzes.', status: 'live' },
      { name: '3-Strike Safety & OSHA Closeout', detail: 'Live 240V/charged-cap shock feedback, LOTO enforcement, Stow All [X] & session wiring photos.', status: 'live' },
      { name: 'Zero-Lockout Tool Economy', detail: 'Every fault stays 100% solvable with baseline tools; upgrades unlock speed & convenience.', status: 'live' },
      { name: 'Expanded 40+ Question Exam Bank', detail: 'Full EPA 608 Core/Type I/II/III, A2L/R-290 & timed practical certification exams.', status: 'in_progress' }
    ]
  },
  {
    id: 'polish',
    title: 'Polish & Optimization',
    summary: 'Smooth mobile-first WebGL 2 performance, realistic sound & accessibility.',
    items: [
      { name: '80/80 Validated Meshopt GLBs', detail: '33 OEM/unit/tool/kit + 16 modular prop kit + 11 tool pack + 20 walk-in/rooftop GLBs, instanced rendering & <= 45 draw calls.', status: 'live' },
      { name: '4-Tier Graphics, LOD & Leak Guards', detail: 'Auto/Potato/Performance/Balanced/Max presets, centralized disposal & flat GPU memory plateaus.', status: 'live' },
      { name: 'Hybrid Realistic Audio Engine', detail: '5 mixer buses, Adventure/Horizon/Goth House menu music & zero-stacking ambient teardown.', status: 'live' },
      { name: 'PWA Offline Cache & CVD Mode', detail: 'Service Worker asset caching, Okabe-Ito colorblind encoding & mobile 390×844 layout.', status: 'live' },
      { name: 'Keybind Remapping & WebGPU Path', detail: 'Rebindable controls, invert-Y, hold/toggle crouch & optional WebGPU backend.', status: 'planned' }
    ]
  }
];
