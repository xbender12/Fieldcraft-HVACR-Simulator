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
 * Keep in sync with `docs/CHANGELOG.md` on every notable release (enforced by AGENTS.md).
 */
export const APP_VERSION = '0.13.2';

export const PATCH_NOTES: PatchNoteRelease[] = [
  {
    version: '0.13.2',
    date: '2026-12-31',
    badge: 'PLAYTEST BUGFIX PASS',
    title: 'Career Loop & 3D Tool Shop Playtest Polish',
    summary:
      'Fixes every confirmed visual, contrast, and HUD responsiveness glitch caught during our full end-to-end human playtest of v0.13.0 and v0.13.1 (zero console warnings, zero WebGL context leaks, zero overflow across desktop & mobile).',
    highlights: [
      { tag: 'FIX', text: 'Instant Digital Manometer HUD Feedback: Added immediate snapshot flush (forceUiFlushRef) and tactile dial click SFX to TEST_GAS_MANIFOLD_WC, MARK_THERMAL_INSPECTED, and SYNC_TOOLS so clicking 3: Manometer updates the 4.00" W.C. chip and toast immediately without waiting on the 190 ms passive throttle.' },
      { tag: '3D', text: 'Crisp Backlit SC680 LCD in Bright Kitchens: Calibrated backlit meter LCD tint (#8ecce8 / #030a12 ink) and emissiveIntensity (0.72 → 0.28, roughness 0.95) to eliminate ACES Filmic blowout inside bright Pitco kitchens while keeping dusk readability sharp.' },
      { tag: '3D', text: '3D Inspect Room Headroom: Pulled default studio turntable camera distance from 1.02 → 1.18 (lookTarget.y: 0.28) so tall gear like the Legendary FLIR thermal camera frames cleanly on both 1280×800 and 390×844.' },
      { tag: 'FIX', text: 'Zero Paystub DOM Overflow: Clipped animated payout scale pop inside .rewards-hero-wide and .rewards-lines-wide (overflow: hidden) so .rewards-stage-body maintains exact rwDelta: 0 across desktop and mobile.' }
    ]
  },
  {
    version: '0.13.1',
    date: '2026-12-31',
    badge: 'CAREER LOOP PASS 2',
    title: '3D Studio Inspect Room Tool Shop, Live Tool Perks & Follow-Up Unlocks',
    summary:
      'Replaces the Pass-1 Tool Shop teaser with a dark studio 3D Inspect Room turntable viewer (rarity rim lighting, drag-to-rotate, scroll zoom, zero WebGL context leaks), validated buy/equip slot logic persisted in IndexedDB, instant Specialty Follow-Up unlocking on purchase, and tangible live in-game perks across every upgraded driver, meter, manifold, manometer, and the Legendary FLIR thermal camera.',
    highlights: [
      { tag: '3D', text: '3D Studio Inspect Room Shop: Dark brushed-metal studio stage with rarity-colored rim lighting & pedestal underglow (Common Slate, Uncommon Emerald, Rare Cobalt, Epic Violet, Legendary Gold), pooled single-context WebGLRenderer, smooth drag-to-rotate / scroll zoom / idle spin, and category filter tabs (All, Drivers, Meters, Manifolds & Gas, Specialty).' },
      { tag: 'NEW', text: 'Validated Buy, Slot Equip & Follow-Up Unlocks: Enforces cash balance, XP Rank gates, duplicate guards, and 1-active-tool-per-slot equip switching (starter gear stays owned & swappable anytime). Buying a specialty tool immediately flips matching saved Follow-Up calls to Ready to Complete.' },
      { tag: 'NEW', text: 'Live In-Game Tool Perks: Ratcheting Flip-Bit (0.75s screw speed + rapid ratchet SFX) & 12V M12 Hex Driver (0.35s + impact SFX); Backlit Clamp LCD, Pro Inrush Amps HUD, and Wireless SC680 floating readout chip; Digital Manometer 4.0" W.C. Pitco testing (`3: Manometer`); Smart 4-Port Auto SH/SC HUD strip; and Legendary FLIR thermal unlock with live peak hotspot readout.' },
      { tag: 'PERF', text: 'Zero WebGL Context Leaks: Reuses a single pooled studio WebGLRenderer across unlimited Shop open/close cycles while pausing on hidden tabs and keeping main-scene draw calls ≤ 45.' }
    ]
  },
  {
    version: '0.13.0',
    date: '2026-12-31',
    badge: 'CAREER LOOP PASS 1',
    title: 'Career Economy, S/A/B/C Job Grading, XP Ranks, Tool Catalog & Daily Dispatch + Follow-Ups',
    summary:
      'Launches Career Loop Pass 1: 4 XP-gated tech ranks (Apprentice → Journeyman → Lead Tech → Master Tech), a curated 12-tool real-world priced catalog across 5 rarities (Common → Legendary) with trade bios and Speed/Precision/Capability bars (preview ready for Pass 2’s 3D Inspect Shop), balanced tech commission payouts, S/A/B/C job grading with an animated Job Paystub & Grade Card, First-Time Fix (+25%) bonuses vs. itemized Parts-Cannon wholesale deductions, a 3-call calendar-synced Daily Dispatch Board, and hybrid Specialty Return Visit Follow-Ups.',
    highlights: [
      { tag: 'NEW', text: '4 XP Ranks & Real-World Tool Catalog: Apprentice (0 XP) → Journeyman (600 XP) → Lead Tech (1,800 XP) → Master Tech (3,800 XP), persisted cleanly in IndexedDB with legacy save migration. Preview 12 curated Common–Legendary tools ($0–$950) with XP rank locks, Speed/Precision/Capability bars, and trade bios inside Tablet → Shop & Quiz (Pass-2 3D Studio Inspect Room teaser).' },
      { tag: 'NEW', text: 'S/A/B/C Job Grading & Paystub Debrief Card: First-Time Fix bonus (+25% cash & XP), Safety & Craftsmanship score (LOTO/LDL, capacitor discharge, NFPA 54 soap check, Before Photo, closeout, tools stowed), itemized wholesale Parts-Cannon deductions, grade multipliers (S 1.25×, A 1.10×, B 1.00×, C 0.85×), net rolling payout, and animated XP progress bar toward the next Rank.' },
      { tag: 'NEW', text: 'Daily Dispatch Board & Hybrid Return Visits: 3 deterministic calendar-synced calls per day mixing Carrier AC, Pitco SG14, and rotating specialty jobs (Dual-Port Digital Manometer / Handheld Thermal Camera). Inspecting a specialty job with starter gear unlocks Log Diagnosis & Schedule Return Visit (+$45 trip fee & +50 XP), saving it into Follow-Ups until you own the specialty tool.' },
      { tag: 'FIX', text: 'Balanced Tech Commission Economy: standard calls pay $75–$165 and specialty/complex calls pay $185–$260 while preserving 100% zero-lockout playability on all guided tutorials (OB-01–04, FRY-01–03) and standard daily calls.' }
    ]
  },
  {
    version: '0.12.1',
    date: '2026-12-30',
    badge: 'PITCO & HOTKEY STABILIZATION',
    title: 'Pitco SG14 Hitboxes, [1]–[4] Tool Hotkeys, Multi-Part Staging & Visual Fixes',
    summary:
      'Resolves every bug and friction item from the v0.12.0 human playtest (#1–#11): tightens Pitco open-door raycasting and hover clearing across cameras, restores direct [1]–[4] tool hotkey switching, keeps Field Service Tablet open for multi-part staging without Escape-to-Settings traps, protects staged Operating Thermostats from accidental dial turns, routes Pitco millivolt wires cleanly along the bay perimeter with natural downward droop, fixes the 1.55 m Pitco terminal highlight overlay scale, de-collides hover pills vs. terminal micro-labels, and switches Carrier cover sticker OFM S → FAN 5µF to Brown (BR).',
    highlights: [
      { tag: 'FIX', text: 'Direct [1]–[4] Tool Hotkey Switching (#2): Pressing [4] while 2: Meter is active immediately equips 4: Soap (leak_big_blu) with a 350 ms optimistic tool window and clean dock active state, so clicking gas_valve_union sprays Big Blu Soap on the first try.' },
      { tag: 'FIX', text: 'Pitco Door Hitbox, Hover Clear & Label De-Collision (#1, #8): Restricted open fryer_door raycasts strictly to the swung-out left panel, moved drain_handle projection to its Box3 blade center, cleared hover state on every camera switch/modal open/pointerleave, and vertically separated .hover-pill cleanly above .target-micro-label.' },
      { tag: '3D', text: 'Perimeter Wires, Natural Droop & Terminal Overlay Fix (#6, #7): Rerouted W_HL2_DRAIN1 (blue) and W_TSTAT2_TH (red) cleanly around the center burner/valve (zero diagonal X), added Pitco-scoped strongUprightDroop so detached bottom-anchored leads drape safely above the bottom steel sill, fixed resolveOverlayTarget() from a 1.55 m cube to a crisp ~20 mm rim hugging brass terminals (eliminating additive cyan wash), and prioritized matching Ghost Sockets over closer dangling wires.' },
      { tag: 'NEW', text: 'Multi-Stage Van Parts Tablet, Swap Priority, Burners Gate & BR Sticker (#3, #4, #9–#11): Kept Tablet open on part staging with live STAGED IN BOX badges + Escape guard against opening Settings, prioritized unplug/pull warnings on staged Operating Thermostats instead of turning the dial, redirected closed-door Burners clicks to Control Bay with handle beacon (zero bag_ring bleed), updated Carrier 3D cover sticker OFM S → FAN 5µF to Brown (BR), and labeled commercial kitchen dispatch CTAs Accept Call ($...).' }
    ]
  },
  {
    version: '0.12.0',
    date: '2026-12-30',
    badge: 'PITCO SWAP PARITY & HOT CARD',
    title: 'Pitco SG14 Physical Part Swaps, NFPA 54 Soap-Check Gate & Hot-Side Pocket Card',
    summary:
      'Brings full Carrier-grade hands-on physical part-swap parity to all 5 swappable Pitco SG14 commercial gas fryer components (Thermopile, 450°F Hi-Limit, Operating Thermostat, Robertshaw 7000MVRLC Gas Valve, and Drain Safety Switch), enforces the NFPA 54 soap-bubble leak test gate whenever gas fittings are disturbed, and adds an always-available Hot-Side Pocket Reference Card synced 100% from shared schema thresholds.',
    highlights: [
      { tag: '3D', text: 'Shared PhysicalPartSwapController & PitcoPartSwapController: all 5 Pitco SG14 components stage into a grounded bag-side New Part Box beside the amber Old Parts Salvage Mat (1-DC merged PITCO_SWAP_TRAYS_MERGED), reveal pulsing green Ghost Sockets when pulled, and support collider-clamped Hold-LMB drag-to-snap, gravity drop, and click-to-snap fallback.' },
      { tag: '3D', text: 'Pitco Millivolt Wire Physics & Interactive Drag-to-Snap: upgraded all 6 Pitco millivolt VerletCable leads with strict fryer control-bay bounds, solid gas-valve/control colliders, always-visible dangling insulated female spades, drag-to-connect & loose tucking, wrong-terminal feedback, and getBayWireAudit() zero-violation checks.' },
      { tag: 'NEW', text: 'NFPA 54 Gas-Valve Soap-Check Gate: disturbing the gas valve sets gasFittingsDisturbed and requires applying Tool [4] Big Blu Soap onto the clickable 3D gas_valve_union (rendering 14 instanced soap bubbles) before Complete & Sign Off Work Order unlocks, surfaced via amber reminders in HUD, Work Order, and Van Parts.' },
      { tag: 'EDU', text: 'Hot-Side Pocket Reference Card & Upgraded FRY-03: added a quick-pop Hot Card toolbar modal (and matching Tablet Pocket Card #6) driven 100% by PITCO_DIAGNOSTIC_THRESHOLDS (550–750 mV OC, ≥ 325 mV loaded, 4.0" NG / 10.0" LP W.C., 450°F / < 405°F Hi-Limit) plus full physical swap coaching and Staged in Box / Pulled / Installed Van Parts badges in FRY-03.' }
    ]
  },
  {
    version: '0.11.8',
    date: '2026-12-30',
    badge: 'PLAYTEST POLISH A-C',
    title: 'Playtest Polish Patches A–C: Sign-Off Gate, Grounding, Midday Contrast & Pitco Wiring',
    summary:
      'Hardens the work-order sign-off checklist across Carrier AC and Pitco SG14, syncs calendar dates with seasons everywhere, eliminates Three.js PCFSoftShadowMap deprecation warnings, grounds the residential yard apron, driveway, cedar fences, and service van, improves Summer Midday contrast and 3D multimeter LCD legibility, fixes OB-04 manifold hose/hanger clearances, cleans up Pitco millivolt perimeter wiring and open-door hitboxes, and adds an always-visible Sandbox Environment Bar.',
    highlights: [
      { tag: 'FIX', text: 'Work-Order Sign-Off Gate (#1): Complete & Sign Off Work Order now disables with a live Sign-Off Readiness Checklist (✓/○) and worker enforcement blocking premature sign-off across guided tutorials and active faults, with strictly appliance-isolated Carrier AC vs. Pitco SG14 closeout rules.' },
      { tag: 'FIX', text: 'Calendar ↔ Season Sync (#4) & Zero PCFSoftShadowMap Warnings (#5): Single-source-of-truth date-to-season sync across Career, Daily, Random, and Sandbox calls (never pairing Jun 16 with Fall); migrated shadow maps to THREE.PCFShadowMap with tuned sun.shadow.radius and reclaimed invisible hitbox draw calls (<= 45 DC).' },
      { tag: '3D', text: 'Yard Grounding, Van Driveway & Bag Beacon (#8–#10): Expanded concrete kneeling apron under the rubber work mat, replaced overlapping edging with flush non-overlapping rails, added foundation skirt and return cedar fences, added concrete driveway beneath service_van (tires flush off grass & clear of shrubs), and immediately hide bag_ring + green beacon cone on bag placement.' },
      { tag: '3D', text: 'Midday Contrast, Olive 3D Meter LCD & OB-04 Manifold (#11–#12): Scoped Summer Midday glare trim on siding/NFPA sticker/LOTO hasp, upgraded 3D multimeter LCD to crisp anti-glare olive-green ink readable from Elec Bay, routed OB-04 yellow charging hose clear of the 7/8" suction valve, and trimmed/capped the thin hanger rod.' },
      { tag: '3D', text: 'Pitco SG14 Wiring, Drain Bracket, Door Hitbox & Burners Preset (#13, #15–#16): Routed all 6 millivolt wires cleanly around the Robertshaw gas valve perimeter (zero diagonal X), seated the red drain-switch arm onto a grounded steel/brass DrainSwitchBracket, guarded the swung-open door hitbox away from the bay/drain, and made Burners camera respect manual door-open onboarding.' },
      { tag: 'NEW', text: 'Sandbox Environment Bar, BR Ladder & HUD Polish (#2–#3, #6–#7, #14, #18–#19): Added live Sandbox Environment Bar (Seed/Season/Dusk-Night/Weather/Layout/Ambient Temp) for both Carrier & Pitco, Walk Mode pointer-lock reminder pill & fallback E zone entry, BR label on OFM S → FAN 5µF (and hid Ghost Node on OB-01), micro-label clamping away from compact TutorialCoach, OB/FRY Dispatch badges, and distinct active vs. pulsing cam-rail buttons.' }
    ]
  },
  {
    version: '0.11.7',
    date: '2026-12-29',
    badge: 'COIL B, DRAG WIRES & GROMMETS',
    title: 'Contactor COIL B Fix, Drag-and-Drop Tuckable Wires & Rubber Grommet Routing',
    summary:
      'Fixes the W_COIL_C tutorial target mismatch so Brown (COIL B) highlights and connects cleanly to the right-side COIL B spade on the Eaton C25 contactor, adds tactile drag-and-drop wire snapping with green terminal highlights and push/tuck spring jiggle inside the bay, and routes every exiting control-bay wire cleanly through the 3 black rubber grommets.',
    highlights: [
      { tag: 'FIX', text: 'Renamed contactor right-side coil pin primary ID to COIL_B (preserving SEC_C anchor alias), enlarged coil/lug hitboxes, added resolveContactorTerminal() raycast priority so the contactor body never blocks COIL B, and audited all two-ended wires so TutorialCoach always highlights the unconnected end.' },
      { tag: 'NEW', text: 'Added interactive drag-and-drop wire snapping: hold Left-Click on any dangling wire spade to drag inside the bay (OrbitControls paused), watch valid terminals highlight green within snap range, and release to click-seat with SFX (or release anywhere else to tuck aside with gentle spring settling). Connected wires support mid-span slack nudging with flexible jiggle.' },
      { tag: '3D', text: 'Rerouted fan motor leads (W_T1_FANC, W_CAPC_FANR, W_FAN_FANS) cleanly through the upper-left black rubber grommet, thermostat W_Y_HPS through the lower-right black rubber grommet, and W_HPS_LPS through the lower-left black rubber grommet — zero wires pierce bare sheet metal. Added grommetViolationCount to getBayWireAudit().' }
    ]
  },
  {
    version: '0.11.6',
    date: '2026-12-26',
    badge: 'WIRE CONTAINMENT & OB-03 FIX',
    title: 'Strict Bay Wire Containment, Clean Disconnect Whip & OB-03 Cap Reconnect Fix',
    summary:
      'Traps every Carrier 24SCA536 control-bay wire strictly inside the interior sheet-metal cavity (at least 6 mm behind the closed access door), reroutes the 240V disconnect whip cleanly outside the left louvers with dense conductor sampling, unifies OEM capacitor wire colors & C/HERM/FAN terminal labels, and adds explicit wrong-terminal feedback with one-click lift-to-fix in OB-03.',
    highlights: [
      { tag: 'FIX', text: 'Container-first wire collision solver: wireBayBounds now ends at z = 0.377 (>= 6 mm behind closed PANEL_ELEC inner plane), cylinder/AABB pushes redirect laterally instead of toward the door, clampPointToBounds() always runs last (including in rebuildGeometry()), and reconnect lifts stay strictly in-bay.' },
      { tag: '3D', text: 'Fixed collapsed 3-point whip spine sampling and rerouted the gray liquid-tight disconnect whip cleanly outside the left louvered wall into a 90° lower-left cabinet knockout fitting with 20 dense conductor centerline points.' },
      { tag: 'EDU', text: 'Unified Carrier OEM capacitor wire colors (Red → C, Black → C, Yellow → HERM, Brown → FAN), added high-contrast HERM (3) • C (4) • FAN (2) sidewall header & top dome labels, fixed setDynamicEndpoints() to preserve exterior whip spines, and added explicit Wrong Terminal warnings + one-click lift-and-move inside OB-03.' },
      { tag: 'FIX', text: 'Upgraded getBayWireAudit() to enforce doorPokeCount === 0, bayOutOfBoundsCount === 0, capPenetrationCount === 0, and whipEscapeCount === 0 across connected, dangling, and reconnecting wires.' }
    ]
  },
  {
    version: '0.11.5',
    date: '2026-12-26',
    badge: 'WIRE PHYSICS & UX POLISH',
    title: 'Physical Non-Clipping Wires, Disconnect Leads, Resizable Photos & OB-03 Fixes',
    summary:
      'Keeps unplugged control-bay wires and insulated female spade connectors visibly dangling with multi-iteration segment-midpoint PBD collision (`wireRadius + 4 mm`) and outward reconnecting arcs, adds a one-click Disconnect Leads button on both meters, upgrades pinned wiring photos to smooth 8-direction Windows-style resizable frames, and fixes OB-03 tutorial checklist/HUD bugs.',
    highlights: [
      { tag: '3D', text: 'Upgraded VerletCable with explicit +4 mm collider safety margin, lower grommet AABBs, segment-midpoint push-out on connected/dangling/reconnecting wires, split chassis+bay sampling, and always-visible dangling insulated female quick-connect spade tips merged into the 1-DC wire batch when settled.' },
      { tag: '3D', text: 'Added smooth 0.34 s lifted outward reconnecting arcs around the capacitor and contactor with continuous PBD node + midpoint push-out so wires never slice straight through solid components.' },
      { tag: 'NEW', text: 'Added Disconnect Leads buttons directly on the Schematic Mini-Meter (replacing Clear Leads) and the active bottom meter dock whenever test leads are attached — detaching both probes without stowing the meter.' },
      { tag: 'NEW', text: 'Upgraded pinned wiring photos to smooth 8-direction Windows-style resizable frames (edges + aspect-locked corners, min/max & viewport bounds, crisp object-fit: contain, full OrbitControls/raycast input isolation while dragging or resizing).' },
      { tag: 'FIX', text: 'Fixed OB-03 premature checklist completion when new parts have missing/miswired leads, added explicit Photos (N) dock button & Pin Reference instructions, cleared stale LIVE READING TRANSLATOR / wire toast hints on step advance, turned TutorialCoach into a flex column with internal scroll (zero top clipping), and shortened Top Fan camera labels to eliminate header overlap.' }
    ]
  },
  {
    version: '0.11.4',
    date: '2026-12-26',
    badge: 'CAMERA, WIRES & SAFETY',
    title: 'Standard Camera Controls, Smooth Capacitor Wire Pulling & Solid Wire Draping',
    summary:
      'Removes the 3× magnifying loupe to restore natural Left-Drag orbit / Right-Drag pan / Scroll zoom camera controls, eliminates OB-03 capacitor spade wire-pulling glitches, adds solid cylinder/AABB wire collision physics so pulled leads drape cleanly beside the capacitor without clipping, and adds a mandatory 0V check + dual-leg capacitor discharge step (C ↔ HERM, C ↔ FAN) before wire removal in OB-03.',
    highlights: [
      { tag: 'FIX', text: 'Removed the 3× magnifying loupe (desktop Hold-RMB logic, overlay, render target, touch trigger, and HUD/Settings/Roadmap hints) and restored standard OrbitControls bindings: Left-Drag / MMB orbit, Right-Drag pan, Scroll zoom.' },
      { tag: 'FIX', text: 'Fixed OB-03 capacitor wire pulling on C, HERM, and FAN spades: enlarged terminal hitboxes, prioritized terminals/mount screws over the capacitor canister body, added top-deck terminal resolution, cleared hover tooltips on detach, and made clicking seated wires detach smoothly on the first click without accidentally picking up a floating wire.' },
      { tag: '3D', text: 'Fixed all 7 reversed Verlet cable routes, pinned chassis/grommet nodes cleanly, added outward peel + gravity draping, and enforced solid cylinder/AABB collision against the dual-run capacitor canister, contactor, fuse holder, and bay backplate so detached leads hang cleanly outside and below the capacitor.' },
      { tag: 'EDU', text: 'Updated OB-03 to verify 0 VAC across L1 ↔ L2 (verify_dead_0v) and require discharging BOTH capacitor legs (C ↔ HERM, then C ↔ FAN) with the insulated driver [1] (or Meter [BLD]) with a pinned safety explanation before unplugging wires or removing the capacitor.' }
    ]
  },
  {
    version: '0.11.3',
    date: '2026-12-26',
    badge: 'CARRIER AC SWAP UX',
    title: 'Unified Carrier AC Part Swap: Bag-Side Staging, Drag Collision & Ghost Sockets',
    summary:
      'Focuses exclusively on the Carrier 24SCA536 AC unit and OB-02–OB-04 tutorials: orders replacement parts (3A fuse, 45/5 µF capacitor, Eaton C25 contactor) into a grounded New Part Box beside the Tool Bag, animates removed old parts onto an amber-bordered salvage mat, adds collider-clamped drag-and-drop with gravity drop and green Ghost Socket snapping (plus click fallback), and teaches the exact multi-step swap flow.',
    highlights: [
      { tag: '3D', text: 'Grounded New Part Box and distinct charcoal/amber Old Parts Salvage Mat sit flush on the Rubber Work Mat beside the Tool Bag (inside bag_drop_zone, never inside the control panel). Removed old parts animate out and arc onto the salvage mat while pulsing green Ghost Sockets mark exact mounting spots.' },
      { tag: 'NEW', text: 'One shared CarrierPartSwapController powers the 3A ATC fuse, 45/5 µF dual-run capacitor, and Eaton C25 contactor: hold Left-Click to drag with ground & solid-collider sliding (cabinet, bay backplate, leaning cover, bag, wall), release near the matching green Ghost Socket to snap in with click SFX, or release anywhere else for a kinematic gravity drop back to the New Part Box (zero floating). Click-then-click fallback supported for quick clicks and mobile.' },
      { tag: 'EDU', text: 'Upgraded OB-02 (3A fuse) and split OB-03 into dedicated cap_swapped & contactor_swapped steps with batch wire-terminal highlights, mount-screw batching, Wires-First click-to-unplug/reconnect, Before Wiring Photo [P] guidance, and crisp OB-04 closeout copy.' },
      { tag: 'PERF', text: 'Maintains <= 45 draw calls, zero THREE.Clock usage, zero per-frame allocations, and clean workspace resets across all Carrier AC tickets.' }
    ]
  },
  {
    version: '0.11.2',
    date: '2026-12-26',
    badge: 'CONTROLS, UX & ROADMAP',
    title: 'Hold-RMB 3× Magnify, Ghost-Socket Fuse Swap, Flush Yard Seams & Roadmap Tab',
    summary:
      'Refines desktop precision controls with instant Hold Right-Click 3× magnification, replaces the loose 3D fuse staging box with an intuitive 3-step Click-to-Pull → Part-in-Hand → Click-to-Snap green Ghost Socket flow in OB-02, snaps modular yard fences and ground slabs/pebbles flush with zero gaps or clipping, and adds a visual Roadmap & Features tab inside Patch Notes.',
    highlights: [
      { tag: 'NEW', text: 'Hold Right Mouse Button (RMB) in Precision Work Mode to smoothly engage the 3× magnifying loupe (cancels context menu, releases safely on pointerup/pointercancel/window blur). Moved camera pan to Middle-Click / Shift+Left-Drag while keeping mobile touch long-press intact.' },
      { tag: 'EDU', text: 'Rebuilt OB-02 3A ATC Fuse swap into a crisp 3-step flow: pull blown fuse to reveal a pulsing green Ghost Socket → Grab New 3A Fuse from Van Parts ("Holding: New 3A Fuse — Click glowing socket to install" HUD chip, zero loose staging box) → click glowing socket to snap in with click SFX.' },
      { tag: '3D', text: 'Dynamically measured yard_fence_panel.glb via THREE.Box3 so adjacent segments and 90° corners interlock flush with zero gaps across OB-01–04 and all 4 procedural yard layouts; separated ground lawn, gravel bed, edging, pebbles, pad skirt, concrete apron, and shrub river stones onto strictly monotonic elevations with pebble overlap culling (zero z-fighting or stone clipping).' },
      { tag: 'NEW', text: 'Added a visual Roadmap & Features tab inside Patch Notes featuring the 5-stage development bar (highlighting Production) and categorized Live / In Progress / Planned feature list across Appliances, Physics & Diagnostics, Environments & Seasons, Career & Progression, and Polish & Optimization.' }
    ]
  },
  {
    version: '0.11.1',
    date: '2026-12-26',
    badge: 'STABILIZATION & QA',
    title: 'Stabilization, Appliance Plugin Registry, Leak/Audio Hardening & Full-Game QA',
    summary:
      'Hardens FieldCraft 3D across architecture, physics, rendering, audio, tutorials, and saves: introduces a thin Appliance Plugin Registry across catalog/worker/render, centralized WebGL disposal with warmup-plateau leak verification, leap-year calendar & cross-appliance isolation fixes, Pitco 2D ladder probe rings & sightline clearance, clean ambient audio teardown, legacy save migration, and expanded automated test coverage.',
    highlights: [
      { tag: 'PERF', text: 'Thin Appliance Plugin Registry (packages/catalog/src/applianceRegistry.ts, WorkerApplianceAdapter, RenderApplianceAdapter) and centralized disposeObjectSubtree() helper with real-time glbFallbackCount, glbFallbackReasons, activeAmbientLoops, and accurate 33-GLB summary telemetry in window.__SIM_DEBUG__ and DevDebugPanel.' },
      { tag: 'FIX', text: 'Fixed leap-year Feb 29 season boundary bug in career calendar, closed symmetric cross-appliance wire/node/command isolation gaps in simEngine.ts, added NaN input guards across worker & vapor-cycle physics, and added hydrateLegacyCareerProfile() so pre-v0.11.0 saves migrate cleanly with all 5 Pitco SKUs and baseline tools intact.' },
      { tag: '3D', text: 'Repositioned right_breezeway_shrubs shrub_step_2 clear of gauges/valves sightlines, clamped FPS Walk Mode spawn & bounds strictly inside every Yard/Kitchen preset, fixed Pitco macro/micro highlight anchors (incl. bag_tool_meter above-tool label), and added Pitco 2D Ladder pulsing probe rings & Oil temp badge.' },
      { tag: 'AUDIO', text: 'Refactored ProceduralAudioEngine ambient loop lifecycle with explicit stop/disconnect teardown across menu/yard/kitchen switches (0 menu, 2 suburban yard, 3 rooftop/workshop, 1 kitchen) and verified flat GPU geometry/texture plateaus across consecutive Carrier ↔ Pitco switches.' }
    ]
  },
  {
    version: '0.11.0',
    date: '2026-12-26',
    badge: 'ENVIRONMENTS & FRYER ACADEMY',
    title: 'Procedural Environments, Modular Outdoor Yard Kit, Calendar Seasons & Full Fryer Tutorial Suite',
    summary:
      'Brings every residential AC call and commercial kitchen call to life with a 5-asset Modular Outdoor Yard GLB kit (33/33 validated GLBs), 4 Yard & 3 Kitchen spatial layout presets with guaranteed zero-clipping clearance bounds, a live Career Calendar with 4 seasons & time-of-day atmosphere (including glowing Dusk/Night porch lighting), a 3-ticket Hot-Side Fryer Guided Tutorial campaign (FRY-01–FRY-03) with a Training Track Selector, and full Sandbox Environment Controls.',
    highlights: [
      { tag: '3D', text: 'Authored 5 new Meshopt-compressed Modular Outdoor Residential Yard .glb assets (78.0 KB total, 2,486 tris, 0 Khronos errors, 33/33 total validated GLBs): yard_house_wall, yard_house_accents (with independently emissive PORCH_SCONCE_LAMP), yard_fence_panel, yard_ground_pad, and seasonally tintable yard_shrub_cluster.' },
      { tag: '3D', text: 'Added 4 outdoor Yard layout presets (Open Patio, Side-Yard Alley, Left Corner Alcove, Right Breezeway Shrubs) & 3 commercial Kitchen presets (Wide Chain Cookline, Tight Diner Corner, Cluttered Prep Alcove) batched to <= 45 draw calls with zero clearance violations across all presets and zero WebGL buffer leaks across switches.' },
      { tag: 'NEW', text: 'Live Career Calendar & Atmosphere Engine (AtmosphereController, climateProfiles, scenarioGenerator): advances in-game dates & seasons (Spring / Summer / Fall / Winter) across Career calls, drives seasonal ambient temps (coupled into both Carrier vapor-cycle and Pitco oil vat physics), seasonal foliage/sky/lighting & Dusk/Night sconce/bay illumination, weather-coupled wind & evening cricket audio, and a responsive Calendar/Atmosphere HUD pill.' },
      { tag: 'EDU', text: 'Shipped the complete Hot-Side Pitco SG14 Fryer Guided Tutorial Suite (FRY-01 Safety & OC vs. Load mV → FRY-02 2D Millivolt Ladder, Series Drops & Photo Swap → FRY-03 Weak Thermopile, Runaway 450°F Hi-Limit & Safe Relight) with Training Track Selector (Cold-Side: AC vs. Hot-Side: Fryer), Hypothesis Checks, Tablet button highlights, and Sandbox Environment Controls (Seed, Season, Time of Day, Layout, Ambient Temp).' }
    ]
  },
  {
    version: '0.10.0',
    date: '2026-12-26',
    badge: 'UNIT #2 — PITCO SG14',
    title: 'Unit #2 — Pitco SG14 Standing-Pilot Commercial Gas Fryer & Modular Kitchen Kit',
    summary:
      'Ships FieldCraft 3D’s second complete appliance class and multi-appliance architecture: the Pitco SG14 110,000 BTU tube-fired standing-pilot commercial gas fryer inside a flush-snapped modular commercial kitchen cookline, backed by a full 9-node DC millivolt MNA solver, 45 lb oil vat thermal/runaway model, 7 new Blender Meshopt GLB assets (28/28 passing Khronos validation), 8 non-spoiler commercial kitchen faults, interactive 2D ANSI/NEMA millivolt ladder schematic, and zero regressions on Carrier 24SCA536.',
    highlights: [
      { tag: '3D', text: 'Authored 7 new Meshopt-compressed Blender .glb assets (191.1 KB total, 11,188 tris, 15 SOCK_* empties, 0 Khronos errors): pitco_sg14_shell, pitco_sg14_parts, kitchen_floor_tile, kitchen_wall_backsplash, kitchen_hood_type1, kitchen_gas_drop (mating flush at rear 3/4" inlet), and kitchen_prop_prep_table (28/28 total GLBs).' },
      { tag: 'NEW', text: '9-node DC Millivolt MNA solver (pitcoCircuit.ts) & 45 lb Oil Vat thermal model (oilVatModel.ts): reproduces authentic 720 mV OC vs. 331 mV loaded thermopile voltage, weak thermopile pilot-hold / load-collapse (< 200 mV), >100 mV corroded spade drops across HL/TSTAT, ±5°F operating cycling, >375°F smoking oil runaway → 450°F PP10084 hi-limit trip requiring <405°F cooldown reset, and FLIR Ironbow surface temps.' },
      { tag: 'NEW', text: 'Full Pitco SG14 catalog & dispatch: 8 non-spoiler kitchen-manager faults, 3 dispatch tickets (PITCO-01..03) + Open Kitchen Sandbox, 6 new hot_side_mv quiz items (30 total), 5 Pitco van stock SKUs, mV DC (VDC_2000MV) multimeter dial detent, Pitco 2D ANSI/NEMA Millivolt Ladder, NFPA 54 soap-bubble union check, and synthesized pilot/burner/oil-sizzle/hood audio.' },
      { tag: 'FIX', text: 'Clean multi-appliance scene & worker isolation switching between Carrier 24SCA536 (residential backyard) and Pitco SG14 (commercial kitchen) with solid-door raycast occlusion, zero bleed-over, and <= 45 draw calls verified on desktop & 390×844 mobile.' }
    ]
  },
  {
    version: '0.9.23',
    date: '2026-12-26',
    badge: 'HARDENING & 3D FIX',
    title: 'Permanent Open-Top Tool Bag Fix & Multi-Track Hardening Sweep',
    summary:
      'Permanently keeps stowed pocket tools visibly seated inside the open-top Veto tool bag whether the front flap is open or closed (gating clickability strictly on bagOpen), aligns the GLB front flap pivot cleanly, fixes critical MNA/thermo/worker edge cases (open 24V contactor coil, fan motor wire-for-wire staging, stranded staging wires, undercharge SH/SC calibration), hardens all 4 tutorials, Mistake Labs, mobile 390×844 layout, and Web Audio engines, and expands Vitest + real-click Playwright E2E coverage.',
    highlights: [
      { tag: '3D', text: 'Permanent Open-Top Tool Bag Visibility Invariant: all 4 stowed pocket tools stay visible inside the open-top bag cavity whenever bagPlaced is true (hiding individually ONLY when equipped or deployed and reappearing immediately on Stow All [X]), with fixed GLB BAG_FLAP pivot alignment (zero clipping) and closed-bag clicks opening the flap cleanly.' },
      { tag: 'FIX', text: 'Hardened 3D & WebGL raycasting/resets: fixed Disconnect LOAD L1/L2 probing when electrical cover is closed, registered lazy 3D staging holder inside raycastPool, aligned SM482V digital manifold handwheels, eliminated manifold geometry leaks on refrigerant switch, and cleared staging state cleanly across ticket switches.' },
      { tag: 'FIX', text: 'Hardened MNA, Thermo & Worker physics: extracted headless SimEngine (49/49 Vitest torture tests), fixed open 24V contactor coil pulling in, preserved true miswired branch currents, tuned 34 oz undercharge SH/SC benchmarks, enabled fan motor wire-for-wire staging, blocked closeout with stranded STAGE_* wires, and froze job mutations after Strike 3.' },
      { tag: 'AUDIO', text: 'Hardened Tutorials, Mobile 390×844 CSS & Web Audio: fixed JobCompleteModal Fast-Forward » timer cancellation, fixed TutorialCoach Hooks ordering & replay hypothesis resets, corrected LAB-01/OB-03/OB-04 glow targets, eliminated mobile DEV/held-wire/Settings overlaps, and added tab-suspend scheduler & SPA HTML-fallback audio guards.' }
    ]
  },
  {
    version: '0.9.22',
    date: '2026-12-25',
    badge: 'AUDIO & ONBOARDING',
    title: 'Upbeat Adventure Menu Theme, Richer SFX & Payout Pacing, and Reworked Tutorials',
    summary:
      'Replaces the calm default Main Menu soundtrack with a bright, upbeat 124 BPM Terraria-inspired melodic adventure loop (keeping Horizon and Goth House selectable in Settings), adds a zero-404 drop-in audio override loader, upgrades procedural Cash Register, XP, Level-Up, and Shock SFX, slows and choreographs the Stage 1 payout & XP animation with a Fast-Forward button, and reworks OB-01–OB-04 around hands-on wiring photos and physical staging swaps.',
    highlights: [
      { tag: 'AUDIO', text: 'New default 124 BPM G-Major / C-Lydian Adventure Main Menu theme (warm marimba/square-triangle lead, bouncy syncopated bassline, sparkling arpeggios, light acoustic shaker/kick groove). Horizon and Goth House remain selectable in Settings → Audio.' },
      { tag: 'AUDIO', text: 'Drop-in AudioOverrideLoader (/audio/overrides.json) supporting optional custom .ogg/.mp3 SFX & music replacements with zero 404s when empty, plus upgraded brass Cash Register “Cha-Ching!”, rising pentatonic XP harp ticks, warm Level-Up chord bloom, and 3-formant vocal “Ouch!” + 5-swell heavy breathing shock sequence.' },
      { tag: 'NEW', text: 'Choreographed Stage 1 Work Order Complete sequence: 350 ms card enter → staggered row pop-ins (420 ms apart) with floating +$ badges & coin ticks → 1.35 s rolling cash counter hitting “Cha-Ching!” lock-in → 1.55 s rising XP bar fill with Rank Up overflow burst, plus a Fast-Forward » button.' },
      { tag: 'EDU', text: 'Reworked OB-01–OB-04 around real field habits: OB-02 explicitly guides Pull Out Meter [2] inside the 2D ladder and hands-on 3A fuse staging; OB-03 adds a mandatory Before Wiring Photo [P] step (pulsing dock button + MARK_PHOTO_TAKEN) before pulling wires and swapping the capacitor/contactor; OB-04 pairs PT Chart Dew/Bubble reading with liquid-only charging and full closeout.' }
    ]
  },
  {
    version: '0.9.21',
    date: '2026-12-25',
    badge: 'REALISM & SAFETY',
    title: 'Hands-On Physical Part Swaps, Wiring Camera, 3-Strike Safety & Smart Mini-Meter',
    summary:
      'Replaces instant one-click electrical swaps with physical 3D staging and pullable/landable wires wired directly into the Complex MNA solver, adds a session wiring camera with pinnable draggable reference photos, introduces a 3-strike live-240V / charged-capacitor shock safety system with 10-second vignette and adrenaline audio, and adds a smart Pull Out Meter [2] toggle inside SchematicModal.',
    highlights: [
      { tag: 'NEW', text: 'Tablet Session Wiring Camera (Photo [P] + Tablet → Photos): captures crisp viewport snapshots stored in current-session memory (cleared on new ticket/reset), thumbnail grid with timestamps, click-to-zoom lightbox, and a draggable collapsible Pin Reference overlay.' },
      { tag: '3D', text: 'Hands-on physical part swaps for the 3A ATC Fuse, 45/5 µF Dual-Run Capacitor, Eaton C25 Contactor, and 1/5 HP PSC Fan Motor: Van Parts stages the fresh part beside the unit in a 3D Staging Holder so players can transfer wires lead-for-lead or strip, unbolt mounting screws, swap, and re-land directly into the live MNA solver (real stalls/failures on miswiring!).' },
      { tag: 'NEW', text: '3-Strike Electrical & Capacitor Safety System: bare-handing live 240V or unbled capacitor terminals triggers arc flash crackle, synthesized vocal “Ouch!”, 10-second decelerating heartbeat & heavy breathing SFX, pulsing red radial vignette, and Safety Strike 1/3–2/3 warning banners. Strike 3 triggers Safety Incident — Job Terminated with Retry Job & Main Menu.' },
      { tag: 'NEW', text: 'Smart 2D Ladder Mini-Meter Toggle: SchematicModal displays the live Mini-Meter immediately when deployed, or a clean Pull Out Meter [2] card when stowed so players can pull out the meter without leaving the schematic.' }
    ]
  },
  {
    version: '0.9.20',
    date: '2026-12-25',
    badge: 'UX & COACH',
    title: 'Persistent Explanation Readout & Tablet Tutorial Highlighting',
    summary:
      'Stops live reading explanations, step reasons, and Split-the-System Hypothesis Check feedback from disappearing automatically, adds explicit Got It / Next controls inside both TutorialCoach and SchematicModal, keeps TutorialCoach docked cleanly beside ServiceTabletModal on desktop, and highlights exact target Tablet tabs and action buttons with the user’s highlight glow color and a Click Here badge.',
    highlights: [
      { tag: 'FIX', text: 'Removed the 1.25 s auto-dismiss timer on Split-the-System Hypothesis Checks in TutorialCoach — correct feedback stays pinned with disabled choices until the player clicks Got It / Next →.' },
      { tag: 'NEW', text: 'Moved translateLiveReading() into shared tutorialGuidance.ts and pinned the latest reading explanation / completed step reason in both TutorialCoach and SchematicModal (above the 2D ladder) until manually dismissed with Got It.' },
      { tag: 'EDU', text: 'Kept TutorialCoach mounted, visible, and interactive in the top-left corner alongside ServiceTabletModal on desktop (≥ 960 px), centering ServiceTabletModal in the remaining viewport (padding-left: 340 px) with zero overlap.' },
      { tag: 'NEW', text: 'Added getTabletTutorialTarget() highlighting the exact required ServiceTabletModal tab and action button (Van Parts, Work Order, Swap 3A ATC Fuse, Replace Schrader Core, repair actions, Disconnect/LOTO toggles, and Sign Off) using --glow-color / --glow-bright plus a compact Click Here pulse badge.' }
    ]
  },
  {
    version: '0.9.19',
    date: '2026-12-25',
    badge: 'UI FIX',
    title: 'Centered Desktop SchematicModal Layout & Collapsed-Coach Adaptation',
    summary:
      'Centers SchematicModal cleanly horizontally and vertically on desktop instead of hugging the right edge, tracks TutorialCoach minimized state so collapsing the coach dead-centers the modal across the full viewport, and gives the ANSI/NEMA 2D ladder + Mini-Meter a wider, balanced footprint at 1280×800 and 1920×1080.',
    highlights: [
      { tag: 'FIX', text: 'Replaced justify-content: flex-end on .modal-backdrop.schematic-backdrop.with-coach with centered flexbox layout using a tight 18 px gutter (340 px left padding beside the 312 px coach card at left: 10 px).' },
      { tag: 'NEW', text: 'Synced TutorialCoach minimized state to App.tsx so collapsing the coach (or playing without guided onboarding) dead-centers SchematicModal across the full viewport.' },
      { tag: 'FIX', text: 'Widened desktop SchematicModal footprint (up to 1040 px, max-height min(820 px, 100vh - 96 px)) with height-capped SVG ladder scaling (zero clipped rungs/footer) and 264 px Mini-Meter column at >= 1280 px while preserving 390×844 mobile layout.' }
    ]
  },
  {
    version: '0.9.18',
    date: '2026-12-25',
    badge: 'UX & FLOW',
    title: 'Stow All Fix, Two-Stage Rewards & Quiz Flow, and Direct Next Job Button',
    summary:
      'Fixes Stow All so every active tool, test lead, amp clamp, 3D Multimeter, and 3D Manifold completely unmounts back into the tool bag, adds a dedicated Stow All [X] dock button and hotkey with clearer pack-up tutorial steps, separates Work Order Complete into two spacious animated menus (Stage 1 Rewards/XP → Stage 2 Debrief Quiz), and adds a direct Next Tutorial / Next Career Call handoff button.',
    highlights: [
      { tag: 'FIX', text: 'Fixed Stow All across sim.worker.ts, MeterActor, ManifoldActor, ToolBagActor, and SceneManager — clears activeToolId, detaches red/black probes & amp clamp, disconnects hoses, unmounts both 3D instruments, and returns their pocket meshes visibly inside the bag. Closeout integrity now catches lingering probes or connected hoses too.' },
      { tag: 'NEW', text: 'Added a dedicated Stow All [X] button right on the main bottom Tool Dock whenever any tool is out (plus [X] hotkey and smart click-open-bag stowing), and updated OB-01–OB-04 & TutorialCoach pack-up checklists to spell out exact stowing and zip-up steps.' },
      { tag: 'NEW', text: 'Split JobCompleteModal into two spacious animated stages: Stage 1 (Work Order Complete: rolling cash counter, staggered +$ pop-up badges, reward chime SFX, glowing XP bar & RANK UP! banner, zero quiz clutter) → Stage 2 (dedicated Post-Call Debrief Quiz with progress pips, feedback, citation badges & score summary).' },
      { tag: 'NEW', text: 'Added a direct Next Tutorial: OB-XX → / Next Career Call → button right after finishing the debrief quiz (alongside Main Menu) to launch the next call immediately with a clean workspace reset.' }
    ]
  },
  {
    version: '0.9.17',
    date: '2026-12-25',
    badge: 'UX & RESET',
    title: 'Restored Tutorial Glow, Persistent Schematic Coach, Debug Toggle & Full Career Reset',
    summary:
      'Keeps direct 3D part glow and micro-labels active across all onboarding tickets & Mistake Labs by default (moving Fading Scaffolds to an optional off-by-default Settings toggle), fixes GLB pocket-tool, cap-lid & LOTO hasp glow bindings, keeps the top-left Guided Tutorial card visibly docked beside the 2D Ladder Schematic on desktop, ensures Developer / Debug Mode cleanly toggles ON/OFF and persists across reloads, and adds 2-click confirmed Reset All Progress & Full Factory Reset controls.',
    highlights: [
      { tag: 'FIX', text: 'Kept direct 3D part glow, micro-labels & micro-steps ON by default across OB-01–OB-04 & LAB-01–LAB-04 whenever Guided ON is active. Moved Fading Scaffolds (OB-02–04) to an optional off-by-default toggle in Settings → Tutorial & Display.' },
      { tag: '3D', text: 'Audited & repaired GLB glow bindings: expanded open-bag tool visibility range, collected all tool sub-materials with immediate live highlight color/brightness updates, added pooled box overlay glow for the merged 60A disconnect LOTO hasp, linked Dual-Run Cap lid glow, and raised elec_cover daylight emissive visibility.' },
      { tag: 'EDU', text: 'Kept the top-left TutorialCoach mounted, visible, and interactive side-by-side beside SchematicModal on desktop (≥ 960 px) with zero overlap, while keeping the compact collapsible Objective Strip on mobile.' },
      { tag: 'FIX', text: 'Fixed Debug Mode persistence so turning Developer / Debug Mode OFF via ×, F9, or Settings → Save & Data writes hvac_dev = "0" and stays OFF even on ?debug=1 reloads.' },
      { tag: 'NEW', text: 'Added 2-click confirmed Reset All Progress (Start Over) in both Settings → Save & Data and DevDebugPanel → QA (wipes IndexedDB fieldcraft_hvacr_db and returns cleanly to fresh Day 1 / OB-01 on Main Menu) plus Full Factory Reset (Progress + Settings) clearing all localStorage preferences.' }
    ]
  },
  {
    version: '0.9.16',
    date: '2026-12-25',
    badge: 'FIELD BIBLE & 2026',
    title: '11-Class Diagnostic Cue Reference, FLIR Calibration & 2026 U.S. Code Audit',
    summary:
      'Integrates the full verbatim HVACR_Diagnostic_Cues_and_2026_Standards.docx.docx reference (all 11 equipment classes, 78 failure modes, and the late-2026 U.S. Code Appendix) as docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md, tunes Carrier 24SCA536 FLIR surface temps, contactor chatter audio, and fault text to match it, and aligns every quiz item & Pocket Card with late-2026 OSHA/NFPA/EPA/UL/SNAP standards.',
    highlights: [
      { tag: 'EDU', text: 'Extracted all 11 equipment classes, 12 tables, 2026 U.S. Code Appendix, and Works Cited verbatim into docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md and registered it as the single source of truth in AGENTS.md, README.md, and docs/ADDING_CONTENT_GUIDE.md.' },
      { tag: 'FIX', text: 'Tuned Carrier 24SCA536 FLIR surface temps (pitted 1.8 Ω contactor >180°F, stalled fan motor >180°F, thermal-overload compressor dome >165°F) and fixed inverted FLIR drier Ironbow tinting so restricted filter driers render visibly cold.' },
      { tag: 'AUDIO', text: 'Added synthesized 60 Hz contactor_chatter mechanical buzz cue in synthEngine.ts triggered when the 24V contactor enters chatter state.' },
      { tag: 'EDU', text: 'Aligned SPLIT_AC_FAULTS (Class 1 Rows 1–6 homeowner complaints, FLIR cues, cut-out-never-unsweat drier rule, 150–375 psig N₂ test), OB-04 CGA 164/166 LH valve spec, Tablet Pocket Cards (>1.5 VAC drop, Art. 120.6(7), OSHA 1910.147(e)), and QUIZ_BANK (24 items incl. new EPA 608 / ESCO 10th Ed. Aug 2026 recovery item + 40 CFR 84.106(a)(3)(ii) residential/light-commercial exemption).' }
    ]
  },
  {
    version: '0.9.15',
    date: '2026-12-25',
    badge: 'UX & PHYSICS',
    title: 'Clean Ticket Resets, Interactive Wire Physics, Tabbed Settings & Dopamine Closeout',
    summary:
      'Overhauls playtest flow across the entire service call: guarantees clean-slate workspace resets between tickets, anchors tool micro-labels cleanly above the target tool, unlocks unrestricted OrbitControls zoom (0.05–30 m), routes meter leads around the cabinet exterior with damped spring-jiggle wire physics, introduces a full-screen 5-tab no-scroll Settings menu, a bold animated Job Complete & XP payout screen with spacious animated Quiz cards, enforces OSHA 1910.147 Return-to-Service closeout, adds authentic homeowner complaints & stalled-fan fault cues, and aligns post-call quizzes strictly with 2026 HVAC/R standards.',
    highlights: [
      { tag: 'FIX', text: 'Clean-slate ticket resets across Web Worker and all 3D actors (ToolBagActor, MeterActor, ManifoldActor, CarrierSplitAcRig) — switching from OB-01 to Daily Call/Career/Sandbox resets bag, tools, 3D meter, manifold, probes, hoses, and screws cleanly. Left-behind tools are enforced strictly at closeout.' },
      { tag: '3D', text: 'Top-edge micro-label anchoring puts tool grab labels cleanly above the target tool, synced pocket tool flap-seal visibility, unrestricted OrbitControls zoom (0.05 m – 30 m), world-space non-clipping meter leads wrapping around the Carrier cabinet to DL1/DL2, and damped spring-jiggle wire physics (hover & click) at +0 idle DC.' },
      { tag: 'NEW', text: 'Full-screen 5-tab no-scroll Settings modal (Audio, Graphics & LOD, Controls & Camera, Tutorial & Display, Save & Data) fits cleanly on 1280×800 without vertical scrolling.' },
      { tag: 'NEW', text: 'Bold JobCompleteModal featuring a rolling $0 → Total payout counter, staggered line-item pop-ins, animated Career XP progress bar with level-up banner & SFX, and a spacious animated Quiz UI with progress pips, shake/glow feedback, and authoritative code citations.' },
      { tag: 'EDU', text: 'Enforced Return-to-Service closeout on OB-01 (remove LOTO padlock, push disconnect ON, close box door), rewrote homeowner-voiced customer complaints across OB-01–OB-04 & all 12 faults, aligned post-call debrief quizzes strictly with linkedConceptIds, and audited QUIZ_BANK/Pocket Cards against 2026 standards (CGA 164/670 A2L LH, R-290 304 g/494 g, NFPA 70E 2024 Art. 120.6, OSHA 1910.147, 40 CFR 84.106).' },
      { tag: 'AUDIO', text: 'Added authentic fault cues: stalled condenser fan motor hum/wobble while compressor runs and head pressure surges, head-pressure-modulated compressor pitch, metallic overload_click, suction frost crust mesh, and reward/quiz audio cues.' }
    ]
  },
  {
    version: '0.9.14',
    date: '2026-12-25',
    badge: 'OEM & RAYCAST',
    title: 'Sealed Carrier Cabinet, Raycast Occlusion, Disconnect Door, Panel Fix & Tool Glow',
    summary:
      'Seals the Carrier 24SCA536 cabinet to real WeatherArmor™ construction, enforces true solid-mesh raycast occlusion & authoritative worker guards, restores the flush hinged 60A NEMA 3R disconnect door, fixes leaf-mesh GLB registration for PANEL_ELEC & DISC_HANDLE, hides pocket tools while the bag is closed, highlights the exact required tool inside the open bag, and adds a full real-click walkthrough E2E.',
    highlights: [
      { tag: '3D', text: 'Rebuilt carrier_24sca536_shell.glb in Blender with 4 full-height stamped steel corner posts, flush wraparound louvered panels sealing the front-right gap, an enclosed internal electrical-bay bulkhead, and a tight lower-right valve cutout (57.2 KB, 3,344 tris). Added mandatory OEM manual & exploded-diagram verification rules to AGENTS.md and blender-gltf-pipeline/SKILL.md.' },
      { tag: 'FIX', text: 'Fixed collapseGlbNodeToTwoBucketMeshes leaf-mesh fast path so single-primitive GLB nodes (PANEL_ELEC, DISC_HANDLE) register cleanly in raycastTargets and paint/glow material lists. Removing all 4/4 screws and clicking PANEL_ELEC now cleanly lifts and flips the cover (with direct emissive surface glow instead of a floating beacon oval).' },
      { tag: 'FIX', text: 'Re-aligned the hinged DISC_DOOR pivot in nema3r_disconnect_60a.glb so the front door starts closed flush over the dead-front, lugs, and T-handle, and tucked the red wire sliver completely inside the bottom liquid-tight conduit connector.' },
      { tag: 'FIX', text: 'Added true solid-mesh raycast occlusion & authoritative worker state guards so players can never click/hover interior parts through cabinet walls, louvers, a closed cover, closed disconnect door, or closed tool bag.' },
      { tag: 'EDU', text: 'Kept pocket tools strictly hidden & non-clickable when the bag is closed, added direct highlight glow + micro-label onto the exact required tool inside the open bag (plus matching .dock-btn-pulse), and reframed cameraPresets.gauges.' }
    ]
  },
  {
    version: '0.9.13',
    date: '2026-12-24',
    badge: 'PLAYTEST POLISH',
    title: 'Bag Hitbox, Analog/Digital Manifold Separation, <=45 DC Budget & One-Click Launcher',
    summary:
      'Fixes every pre-playtest visual inspection item: clickable filled bag ring interior, reframed Bag camera keeping the 3D tablet clear of the bottom HUD, mutually exclusive Analog Yellow Jacket vs. Digital SM482V manifold housings with natural downward hose loops, grounded linear-RGB lighting/contrast, stray whip/fan wire routing, <=45 draw calls across every view, and one-click Play-FieldCraft.bat.',
    highlights: [
      { tag: 'FIX', text: 'Added a filled invisible interior click disc inside the blue tool bag placement ring so clicking anywhere ON or INSIDE the circle immediately places the bag, and reframed the Bag camera preset so the bag, magnetic tray, and entire 3D Field Service Tablet sit cleanly above the bottom HUD on desktop & mobile.' },
      { tag: '3D', text: 'Strictly separated the round Analog Yellow Jacket 42004 gauge housing from the rectangular Digital Fieldpiece SM482V chassis (zero overlap/clipping) and routed unhooked blue/red hoses into smooth downward hanging U-loops parked on rear hose stubs.' },
      { tag: 'PERF', text: 'Collapsed non-hero GLB sub-nodes to 1 DC, culled interior disconnect/cover decals when closed, hid empty magnetic tray mesh & far/closed bag pocket tools, converted the remaining 8 v0.9.11 Blender assets to true linear RGB, lowered outdoor ACES exposure, and rerouted whip/fan wires cleanly along the conduit centerline and shroud rim (<=45 DC everywhere).' },
      { tag: 'NEW', text: 'Added Play-FieldCraft.bat and npm run play (vite --open --host) for one-click PC browser & local Wi-Fi phone playtesting.' }
    ]
  },
  {
    version: '0.9.12',
    date: '2026-12-24',
    badge: 'TOOLS & JOBSITE',
    title: 'Blender Tools, Service Van & Upgraded Residential Jobsite Environment',
    summary:
      'Completes the full 21-asset Blender Meshopt GLB suite (449.0 KB total, 0 Khronos errors) by adding reusable 3D field tools, commercial HVAC service van, electric meter base, outdoor hose spigot, instanced shrubs, proud purple 3A ATC blade fuse, and an upgraded residential house exterior — plus critical quantized-mesh Float32, linear-RGB, clamp-jaw, and occlusion-culling fixes.',
    highlights: [
      { tag: '3D', text: 'Authored 5 reusable Blender tool GLBs under assets/blender/tools/ (veto_tool_bag w/ hinged BAG_FLAP + 4 individual pocket tools, field_tablet keeping live OS screen, multimeter_clamp w/ continuous swept curved split jaws & rotating dial, manifold_gauges w/ 5-lobe star handwheels, and pad_service_rig w/ recovery/vacuum/micron/scale/domed cylinder).' },
      { tag: '3D', text: 'Authored 4 reusable prop GLBs under assets/blender/props/ (service_van.glb w/ sloped hood, grille, rounded wheel arches, smooth tires, alloy hubcaps & roof ladder rack; electric_meter_base.glb; outdoor_hose_spigot.glb; instanced foundation_shrub.glb).' },
      { tag: '3D', text: 'Upgraded residential house exterior (layered lap siding, corner trim boards, foundation curb & vents, roof fascia/gutter/downspout/splash block, framed window w/ sloped sill & mullions, chamfered concrete pad & stepping stones, staggered-rail privacy fence) wired directly into jobsiteVariation.ts.' },
      { tag: 'FIX', text: 'Polished shared/atc_fuse_holder.glb so the translucent purple 3A ATC blade fuse sits proudly visible inside the electrical bay; fixed WHEEL_LOBE_GEO quantization scale inversion (manifoldActor.ts), Int16Array clamping >1.0 m in mergeVertexColoredParts (meshBatcher.ts), sRGB-to-linear material colors across all 9 new GLBs, SM482V text spacing, and deterministic closed-bay occlusion culling (carrierSplitAc.ts).' }
    ]
  },
  {
    version: '0.9.11',
    date: '2026-12-24',
    badge: '3D KIT & RNG',
    title: 'Modular Shared OEM Blender Kit, 2-Bucket Materials & Seeded RNG Variation',
    summary:
      'Upgrades the entire Carrier 24SCA536 vertical slice to 12 reusable Meshopt-compressed Blender OEM assets (213.1 KB total, 11,984 tris, 43 SOCK_* empties), restores crisp metallic vs. matte contrast with 2-bucket material batching, eliminates capacitor decal blowout, adds electrical-bay occlusion culling, and introduces deterministic Mulberry32 jobsite variation.',
    highlights: [
      { tag: '3D', text: 'Authored 11 reusable shared OEM assets under assets/blender/shared/ (Eaton C25 contactor, 45/5 µF dual cap, 60A NEMA 3R disconnect, LOTO padlock, 3A ATC fuse holder, hex screw, 0.250" spade boot, winged wire nut, ground lug, Copeland scroll compressor, brass service valves + Sporlan drier) plus carrier_24sca536_shell.glb (12/12 passing Khronos gltf-validator with 0 errors).' },
      { tag: 'PERF', text: 'Added 2-bucket material batcher (Matte/Dielectric vs Satin/Polished Metal) inside gltfLoader.ts, cached ModelRegistry (modelRegistry.ts), instanced hardware mini-kit pools, and closed-panel electrical bay occlusion culling to keep draw calls <= 45.' },
      { tag: 'FIX', text: 'Reduced bayLight intensity (0.55 -> 0.28) and tuned capSideDecal roughness so the white 45/5 µF ±5% decal stays crisp and never blows out under ACES Filmic tone mapping.' },
      { tag: 'NEW', text: 'Added deterministic generateJobsiteVariation(seed) (@hvac/sim-career) varying cabinet finish/patina, time-of-day lighting mood, house siding/fence palette, and wire-nut colors with zero extra GLB cost — plus live Seed readout & Randomize Visual Seed button in DevDebugPanel (QA tab).' }
    ]
  },
  {
    version: '0.9.10',
    date: '2026-12-24',
    badge: '3D HERO ASSET',
    title: 'First Blender-Authored OEM Hero Asset — Eaton C25CNB130T Contactor',
    summary:
      'Replaces the procedural Carrier 24SCA536 contactor with a millimeter-accurate Blender-authored Meshopt GLB (1,348 tris, 29.5 KB) featuring DIN baseplate ears, arc barriers, recessed brass box lugs, copper shunt bar, coil bobbins, and an animated 4.5 mm pull-in armature while keeping draw calls batched and procedural fallback intact.',
    highlights: [
      { tag: '3D', text: 'Authored eaton_c25_contactor.blend (81×50×59 mm, origin bottom-back-center) with matte charcoal-black phenolic housing, inter-pole arc barriers, slotted hex lug screws, solid copper L2–T2 shunt bar, 24V coil bobbins with 0.250" brass spade tabs, separate PLUNGER_ARMATURE child (4.5 mm pull-in), and 6 SOCK_TERM_CON1_* empties.' },
      { tag: 'PERF', text: 'Compressed to 29.5 KB (-63.3%) with EXT_meshopt_compression passing Khronos gltf-validator (0 errors, 1,348 tris). Collapsed multi-material primitives per animated node into 2 vertex-colored draw calls at runtime (net +0 DC vs procedural), preserving FLIR Ironbow tinting, tutorial glow, probe raycasting, and silent procedural fallback.' },
      { tag: 'FIX', text: 'Made audio settings sync immediately inside updateSettings so toggling Wind / Outdoor Breeze mute updates live audio diagnostics before the next render frame.' }
    ]
  },
  {
    version: '0.9.9',
    date: '2026-12-24',
    badge: 'PIPELINE & DEVEX',
    title: 'Antigravity Hooks, On-Demand Skills & Runtime GLB Asset Pipeline',
    summary:
      'Adds workspace lifecycle safety/typecheck hooks, progressive-disclosure Antigravity skills, a runtime Meshopt + KTX2 GLB loader with automatic procedural fallback, and Khronos gltf-validator CLI gates with zero gameplay regressions.',
    highlights: [
      { tag: 'NEW', text: 'Added .agents/hooks.json with PreToolUse destructive-command guardrails (blocking rm -rf, git push --force, git reset --hard) and PostToolUse incremental typecheck on .ts/.tsx edits.' },
      { tag: 'NEW', text: 'Added 3 concise on-demand skills under .agents/skills/: blender-gltf-pipeline, threejs-webgl-hygiene, and mna-thermo-physics.' },
      { tag: '3D', text: 'Added runtime GlbAssetLoader (apps/web/src/render/gltfLoader.ts) wired with MeshoptDecoder + KTX2Loader (offline /basis/ transcoders), automatic SOCK_* empty binding into socketAnchors/terminalAnchors, explicit KTX2 worker disposal, and silent procedural fallback when a .glb is missing.' },
      { tag: 'PERF', text: 'Added npm run optimize:assets (gltf-transform dedup/prune/quantize/meshopt) and npm run validate:assets (Khronos gltf-validator rejecting Severity 0 errors, non-KTX2 textures, or > 25,000 tris/appliance).' }
    ]
  },
  {
    version: '0.9.8',
    date: '2026-12-24',
    badge: 'POLISH & FIX',
    title: 'Batch Fastener Glow & Universal Panel/Fastener Reinstall Fix',
    summary:
      'Highlights all remaining screws/holes in a fastener group simultaneously inside a single instanced Fresnel overlay, fixes panel screw reinstallation with generous empty-hole and loose tray-screw clicking, and introduces a reusable data-driven fastener system for all future appliances.',
    highlights: [
      { tag: '3D', text: 'Upgraded PartHighlightOverlay to a pooled InstancedMesh (capacity 16, strictly +1 DC active / 0 DC idle) so every remaining cover screw or empty hole glows simultaneously with a single concise group micro-label (e.g., 4× 5/16" Screws — Remove / Reinstall). Non-fastener steps stay single-target.' },
      { tag: 'FIX', text: 'Fixed cover screw reinstallation: reinstalled panels now expose forgiving proud empty-hole raycast hitboxes prioritized over the panel surface, plus clickable loose screws in the magnetic tray that arc straight back into their matching holes. Wrong-tool clicks clearly prompt to equip the Nut Driver.' },
      { tag: 'PERF', text: 'Extracted reusable ApplianceDef-driven FastenerMountManager (apps/web/src/render/fastenerMount.ts) and pure headless fastenerState helpers (@hvac/sim-career) validated by an automated round-trip catalog test covering every removable assembly in APPLIANCE_CATALOG.' }
    ]
  },
  {
    version: '0.9.7',
    date: '2026-12-24',
    badge: 'VISUAL CLARITY',
    title: 'Direct Part-Glow Tutorial System & Custom Highlight Settings',
    summary:
      'Replaces cluttered floating rings over tiny hardware with crisp per-part Fresnel glows and emissive pulses, adds full RGB color & brightness customization in Settings, and introduces non-blocking 3D micro-labels plus off-screen camera-rail pulses.',
    highlights: [
      { tag: '3D', text: 'Split macro beacons (Tool Bag ring/body, whole access cover, tablet, pad rig) from direct micro-part glows (individual 5/16" hex screws, terminal pins/lugs, LOTO door/T-handle/hasp, contactor, cap, fuse, valves, handwheels, meter dial) using a reusable 1-DC Fresnel PartHighlightOverlay that preserves InstancedMesh batching.' },
      { tag: 'NEW', text: 'Added Tutorial Highlight Glow controls in Settings (native RGB color picker, hex readout, 5 high-contrast presets: Cyan, Neon Lime, Amber, Magenta, White, Reset, and 25%–200% brightness slider with live preview pill) persisted in localStorage and synced live across 3D glows, macro beacons, and 2D schematic rings.' },
      { tag: 'EDU', text: 'Added click-through screen-projected 3D target micro-labels (e.g., L1 • RED, 5/16" Screw #1, LOTO Hasp) and automatic pulsing borders on off-screen top camera-rail preset buttons so beginners always know where to look next.' }
    ]
  },
  {
    version: '0.9.6',
    date: '2026-12-24',
    badge: 'UX & BUGFIX',
    title: 'In-Schematic Mini-Meter, Click-Through Fix & Beginner Guidance',
    summary:
      'Eliminates accidental modal-exit click-through, adds a docked interactive Mini-Meter and Active Objective Strip strictly inside the Wiring Schematic modal, and upgrades Guided mode with per-substep LOTO beacons, RED→BLK auto-advance, and wrong-range meter warnings.',
    highlights: [
      { tag: 'FIX', text: '180 ms modal-exit world-click cooldown plus strict Walk Mode lock-acquisition click consumption so closing Settings/Tablet/Schematic or clicking to look never opens Van Parts or triggers unintended 3D clicks.' },
      { tag: 'NEW', text: 'Docked interactive Mini-Meter inside SchematicModal (sage-green backlit LCD, LIVE/GHOST/LoZ/FUSE flags, 1-click mode selector synced with 3D dial, RED/BLK toggle, Clear Leads, CHK/BLD/ISO/Replace Fuse) plus pinned Active Objective Strip.' },
      { tag: 'EDU', text: 'Per-substep 3D beacon & highlight progression on 60A disconnect LOTO (Door → T-Handle → bottom steel padlock hasp) with enlarged hasp hitbox and ghost red padlock hover cue.' },
      { tag: 'EDU', text: 'Auto-advancing RED → BLK probe lead placement, synced 3D + 2D pulsing NEXT terminal tags, plain-English hover tooltips, and amber wrong-meter-dial alerts on both the 3D dial and Mini-Meter.' }
    ]
  },
  {
    version: '0.9.5',
    date: '2026-12-24',
    badge: 'LIGHTING & FEEL',
    title: 'Lighting Upgrade, Camera Feel, Wind Audio & Pre-Playtest Polish',
    summary:
      'Introduces a 4-tier procedural lighting & material system with PMREM reflections and micro-roughness maps, smoother Walk/Work camera controls with WASD pan & instant mouse-look, a dedicated Wind / Outdoor Breeze mixer control, and viewport-pinned HUD stability.',
    highlights: [
      { tag: '3D', text: 'Added 4-tier Graphics Quality presets (Auto → Potato / Performance / Balanced / Max) with lazy RoomEnvironment PMREM IBL, procedural brushed-metal/powder-coat/concrete micro-roughness maps, soft radial contact shadows, and ACES filmic exposure contrast.' },
      { tag: 'NEW', text: 'Precision Work Mode now supports camera-relative WASD/Arrow panning, Middle-Mouse rotate (autoscroll suppressed), Left-Click micro-jitter camera restore (<= 6 px), and a 0.3×–2.5× Mouse Sensitivity slider.' },
      { tag: 'FIX', text: 'Walk Mode requests Pointer Lock immediately on first desktop yard click (with instant drag-look fallback) and guards Escape against exiting pointer lock into Settings simultaneously (260 ms race window).' },
      { tag: 'AUDIO', text: 'Isolated outdoor breeze onto its own Wind / Outdoor Breeze mixer bus (default 15%, 260 Hz BP + 520 Hz LP softening high-frequency hiss) with inline quick-mute toggle and instant exact-0 silence when fan RPM < 5 or muted.' },
      { tag: 'FIX', text: 'Pinned .app-shell, .viewport-pane, .canvas-mount, and top/bottom HUD regions strictly to 100vw × 100dvh so Three.js canvas sizing can never clip camera rail buttons, utility toggles, TutorialCoach, or the Tool Dock.' }
    ]
  },
  {
    version: '0.9.0',
    date: '2026-12-24',
    badge: 'REALISM & AUDIO',
    title: 'Pre-Playtest Hero Realism & Equipment Audio Pass',
    summary:
      'High-detail OEM close-up upgrades across the Carrier electrical bay, disconnect, clamp multimeter, and service van — paired with a dedicated Unit / Fan Noise mixer bus, rock-solid responsive HUD layout, and offline PWA caching.',
    highlights: [
      { tag: '3D', text: 'Upgraded Eaton C25 1P+shunt contactor (DIN baseplate, arc barriers, recessed hex box lugs, copper shunt bar, amber 24V coil bobbin, beveled test plunger), brushed 45/5 µF dual-run cap with curved sidewall rating decal & 4-3-2 brass blades, and NEMA 3R disconnect hood, dead-front, padlock hasp & liquid-tight conduit connector.' },
      { tag: '3D', text: 'Authentic 10/12/18 AWG conductor gauges, 0.250" female quick-connect crimp boots, weatherproof inline purple 3A ATC blade fuse holder, properly oriented winged wire nuts, galvanized grounding lug, tapered split True-RMS clamp jaws, smoothed Service Van tires, and elevated disconnect beacon.' },
      { tag: 'AUDIO', text: 'Added 5th mixer bus (equipmentGain — "Unit / Fan Noise", default 35%) with inline quick-mute toggle in Settings, softened fan airflow EQ (290 Hz BP + 950 Hz LP roll-off), and live Equip Bus / Live Fan Gain diagnostics in DevDebugPanel.' },
      { tag: 'FIX', text: 'Refactored floating top/bottom HUD rails so TutorialCoach and Precision Work hint pills stay cleanly clear of wrapped camera/tool rows across 1280×800, narrow ~800px desktop (including Tap: RED & LOTO badge), and 390×844 mobile.' },
      { tag: 'PERF', text: 'Added lightweight Cache-First PWA Service Worker (public/sw.js) precaching app shell & all 14 SFX clips with LRU runtime cap (<= 60 entries) and persistent storage request.' }
    ]
  },
  {
    version: '0.8.0',
    date: '2026-12-24',
    badge: 'POLISH RELEASE',
    title: 'Tactile Fasteners, 3× Magnifying Loupe & Pocket Cards',
    summary:
      'Vertical-slice polish for the Carrier 24SCA536 experience: physical helical screw & panel animations, a touch-first 3× magnifying loupe for tight terminal probing, and laminated field reference cards inside the Service Tablet.',
    highlights: [
      { tag: '3D', text: 'Helical screw spin + axial extraction (1.2 s manual / 0.35 s M12 impact driver) arcing smoothly into the exact open magnetic tray slot — zero extra draw calls or duplicate screws.' },
      { tag: '3D', text: '2-stage electrical access cover lift-and-lean transition (clear of flange tabs, then flip face-up) plus damped rattle feedback when clicking a bolted panel.' },
      { tag: 'NEW', text: 'Touch-first 3× Magnifying Loupe: long-press (> 180 ms) in Work Mode with probes, driver, or pliers to project a 128×128 px reticle loupe 72 px above your pointer/thumb using a reusable 256×256 WebGLRenderTarget.' },
      { tag: 'EDU', text: 'Added 5 laminated Pocket Reference Cards in Service Tablet → Pocket Cards (Ohm\'s/Watt\'s Law, C-S-R Winding Math, 4-3-2 Dual-Run Cap, Superheat/Subcooling Dew vs. Bubble Matrix, NFPA 70E Live-Dead-Live). Respects examConstraints.disableCheatSheet.' }
    ]
  },
  {
    version: '0.7.1',
    date: '2026-12-22',
    badge: 'PERF UPDATE',
    title: 'Hardware-Aware Auto-Detect & Customizable LOD',
    summary:
      'Tailor 3D detail distance to your own PC, laptop, or phone — Auto detects your GPU & CPU tier, while manual presets and a 50%–200% slider give full control.',
    highlights: [
      { tag: 'PERF', text: 'Automatic GPU/CPU/RAM hardware profiler (Low / Medium / High / Ultra) selects the ideal default LOD scale.' },
      { tag: 'NEW', text: 'Customizable LOD Detail Presets (Auto, Low, Medium, High, Ultra) and 50%–200% Distance Slider in Settings.' },
      { tag: '3D', text: 'Ultra (200%) disables all interior distance culling; Low toggles distant condenser fins, tiny tray screws, and menu bokeh dust cleanly.' }
    ]
  },
  {
    version: '0.7.0',
    date: '2026-12-22',
    badge: 'MAJOR UPDATE',
    title: 'Diagnostic Learning Lab & Steam-Style Release Hub',
    summary:
      'Think like a real lead tech with Split-the-System hypothesis checks, zero-penalty Safe Mistake Labs, fading onboarding scaffolds, and live in-menu patch notes.',
    highlights: [
      { tag: 'EDU', text: 'Split-the-System Hypothesis Checks ask quick diagnostic reasoning questions right after key measurements before repairs.' },
      { tag: 'EDU', text: '4 Zero-Penalty Safe Mistake Labs (LAB-01 to LAB-04) in Tablet → Dispatch / Sandbox: Live-Ω fuse pop, L1+L2 clamp flux cancellation, Ghost Voltage LoZ trap, and unisolated cap skew.' },
      { tag: 'EDU', text: 'Fading Scaffolds automatically step help back across tickets (OB-01 Full → OB-02 Assisted → OB-03 Light → OB-04 Solo Prep).' },
      { tag: 'NEW', text: 'Main Menu version badge (v0.7.0) with Steam-inspired Update & Patch Notes history hub.' }
    ]
  },
  {
    version: '0.6.0',
    date: '2026-12-22',
    badge: 'PERF & EDU',
    title: 'Performance Overhaul, Zero-Buzz Audio & Guided Tutorial v2',
    summary:
      'Massive framerate jump with lazy jobsite loading, shader pre-compilation, LOD culling, zero-buzz audio silence, and interactive 3D tutorial guidance.',
    highlights: [
      { tag: 'AUDIO', text: 'Fixed fanModGain modulator leak that caused buzzing on the Main Menu and after pulling the 60A disconnect.' },
      { tag: 'PERF', text: 'Lazy jobsite initialization + shader compile warm-up behind a branded Loading Screen, Graphics Quality presets (Auto/Low/Medium/High), LOD culling, and dirty-flag GPU uploads.' },
      { tag: 'EDU', text: 'Guided Tutorial v2: pulsing 3D Target Beacons, single-action live micro-steps, one-click Show Me camera framing, Live Reading Translator, and 14-term glossary chips.' },
      { tag: 'EDU', text: 'Updated 5-stage academy roadmap starting with a dedicated Stage 0 Shop Electrical Training Bench.' }
    ]
  },
  {
    version: '0.5.3',
    date: '2026-12-22',
    badge: 'FIX & 3D',
    title: 'Grounded Service Rig & Hose-Coupled 3D Gauges',
    summary:
      'Eliminated refrigerant tank wall clipping, grounded the entire service rig on a rubber mat, and hooked gauge needles directly to live hose connections.',
    highlights: [
      { tag: 'FIX', text: 'Repositioned Digital Charging Scale + Tank, Vacuum Pump, and Recovery Machine onto a grounded rubber mat clear of the house wall and flipped cover.' },
      { tag: '3D', text: 'Added clickable blue/red quick-couplers directly on the manifold flare ports; needles rest at 0 psig until hoses connect and sweep live.' }
    ]
  },
  {
    version: '0.5.2',
    date: '2026-12-22',
    badge: 'AUDIO',
    title: 'Horizon Main Menu Soundtrack',
    summary:
      'Introduced an uplifting 90 BPM cinematic ambient-orchestral Main Menu theme inspired by flight simulators, while preserving Goth House as an alternate track.',
    highlights: [
      { tag: 'AUDIO', text: 'New default Horizon soundtrack: 4.2 s concert hall reverb, swelling strings, felt piano melody, pulsing arpeggio, and French horn counter-melody.' },
      { tag: 'NEW', text: 'Live Menu Soundtrack switcher in Settings (Horizon Sim / Goth House Alt).' }
    ]
  },
  {
    version: '0.5.1',
    date: '2026-12-22',
    badge: 'FIX & 3D',
    title: 'Open Fan Shroud, Dead-Stop Physics & Textured Tool Bag',
    summary:
      'Big realism pass on the Carrier top discharge opening, disconnect spin-down, 1-to-1 ANSI/NEMA schematics, and tool bag textures.',
    highlights: [
      { tag: 'FIX', text: 'Bearing-friction coast-down brings the condenser fan to an exact 0 RPM dead stop within ~2.3 s after pulling the disconnect.' },
      { tag: '3D', text: 'Cut a real circular ExtrudeGeometry fan opening and arranged 36 fins as a hollow U-coil so blades, motor & scroll compressor show through the grille rings.' },
      { tag: '3D', text: 'Redrew the cover wiring sticker (768×960) and 2D Ladder Schematic (460×350) to match 1-to-1 with real Carrier 24SCA536 ANSI/NEMA layout.' },
      { tag: '3D', text: 'Hollow 1200D Cordura tool bag with amber stitching, zipper, FieldCraft badge, 4 distinct low-poly tools, and powered-on 3D OS tablet screen.' }
    ]
  },
  {
    version: '0.5.0',
    date: '2026-12-21',
    badge: '3D & WIRING',
    title: 'OEM 3D Model & Complete Factory Harness Upgrade',
    summary:
      'Upgraded geometry realism across every component and routed all 13 factory conductors through rubber grommets and liquid-tight whip.',
    highlights: [
      { tag: '3D', text: 'Multi-waypoint spline Verlet cables with tangent-aligned heat-shrink ferrules and split socket/probe anchors.' },
      { tag: '3D', text: 'Louvered ribs, Eaton C25 contactor shunt bar, dual-cap strap & bosses, HPS/LPS switches, split-jaw multimeter, and 5-lobe manifold star-wheels.' }
    ]
  },
  {
    version: '0.4.0',
    date: '2026-12-21',
    badge: 'GAMEPLAY',
    title: 'Hybrid FPS Walk Mode & FieldCraft Service Van',
    summary:
      'Walk the residential backyard in first person, crouch beside the condenser, glide into Precision Work Mode, and pull parts from your parked Service Van.',
    highlights: [
      { tag: 'NEW', text: 'WASD/Arrows + Shift + C crouch (1.62 m ↔ 0.88 m), Pointer Lock + drag-look fallback, sliding collisions, and grass/concrete footsteps.' },
      { tag: '3D', text: 'Expanded backyard lawn, cedar fence, driveway, and white FieldCraft HVAC/R Service Van with clickable sliding cargo door.' }
    ]
  },
  {
    version: '0.3.0',
    date: '2026-12-21',
    badge: 'UI OVERHAUL',
    title: 'Full-Screen Diegetic 3D World Overhaul',
    summary:
      'Removed docked side/bottom menus for a 100% full-screen viewport with purely 3D interactive instruments and a Field Service Tablet.',
    highlights: [
      { tag: '3D', text: 'In-world 3D True-RMS Multimeter and Yellow Jacket / SM482V Manifold Gauges with sweeping needles & rotating dials.' },
      { tag: 'NEW', text: 'Clickable OEM cover schematic pops up the live 2D Ladder (L); Rugged Service Tablet (T) houses Work Order, Van Parts, PT Chart & Dispatch.' }
    ]
  },
  {
    version: '0.2.2',
    date: '2026-12-21',
    badge: 'ART & AUDIO',
    title: 'Dedicated Nocturnal Workshop Main Menu',
    summary: 'Gave the Main Menu its own standalone full-screen 3D HVAC service bay workshop environment (9 draw calls).',
    highlights: [
      { tag: '3D', text: 'Late-night shop bay with BAY 04 LED board, crimson tool chest, lit multimeter/gauges, copper coils, and bokeh dust motes.' },
      { tag: 'NEW', text: 'Minimal streamlined menu card and Escape-key Settings modal.' }
    ]
  },
  {
    version: '0.2.1',
    date: '2026-12-21',
    badge: 'DEV TOOLS',
    title: 'Developer / Debug QA Inspector',
    summary: 'Built-in F9 / ?debug=1 floating inspector for FPS, draw calls, MNA node voltages, NaN detection, audio diagnostics, and QA shortcuts.',
    highlights: [
      { tag: 'NEW', text: 'Perf, Physics, QA, and Log ring-buffer tabs plus one-click bay/fault/Black Box helpers.' }
    ]
  },
  {
    version: '0.2.0',
    date: '2026-12-21',
    badge: 'AUDIO',
    title: 'Hybrid Sample & Physical Acoustics Audio Engine',
    summary: 'Plugged in 14 MIT/CC0 recorded hardware SFX clips, 4-bus mixer, 3 jobsite ambience presets, and physical compressor/fan acoustics.',
    highlights: [
      { tag: 'AUDIO', text: 'Multi-sample mechanical clicks, latches, switches, cloth zip, 60/120/180 Hz scroll hum, and 3-blade BPF fan airflow.' }
    ]
  },
  {
    version: '0.1.0',
    date: '2026-12-21',
    badge: 'INITIAL',
    title: 'FieldCraft 3D Foundation & Carrier 24SCA536 Vertical Slice',
    summary: 'Headless Complex MNA electrical solver, NIST-fitted Antoine PT kernel, 2026 EPA/A2L compliance, and 3D Carrier condenser rig.',
    highlights: [
      { tag: 'NEW', text: 'Monorepo isolating pure physics kernels (@hvac/sim-*) from Three.js/Preact UI with 25 automated Vitest benchmarks.' }
    ]
  }
];
