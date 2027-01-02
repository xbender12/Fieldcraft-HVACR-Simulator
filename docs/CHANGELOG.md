# Changelog (`CHANGELOG.md`)

All notable changes to FieldCraft 3D are recorded here in reverse chronological order. Format follows Keep a Changelog.

## [0.16.0] - 2027-01-01 (Shipped — Commercial Walk-In Cooler, Multi-Refrigerant PT, Rooftop Layouts & Ladder Access)

### Added (Pass 3 — Commercial Restaurant & Rooftop Seed Layouts, Ladder Access, Multi-Unit ID & Career Dispatch)
- **Procedural Commercial Restaurant & Rooftop Seed Lots (`packages/sim-career/src/lotGenerator.ts`, `packages/schema/src/`)**: Extended the 3-layer deterministic lot generator with `isWalkinCommercial` / `GeneratedWalkinCommercialLayout`: Service Alley → Driveway with `service_van.glb` (carrying `ext_ladder_stowed.glb`) → `clutter_bin_a/b` & 4-digit keypad door → Back-of-House kitchen/storage room containing `walkin_box.glb` → flat TPO roof deck (`y = 3.25 m`) with parapet walls, roof line-set penetration, instanced `roof_curb_exhaust.glb`, and seed-driven **Rooftop (`65%`) vs. Top-Mount (`35%`)** condenser placement plus **Fixed Roof Ladder vs. Van Extension Ladder** access.
- **Ladder Access Flow & Clear-Once Quick-Jump Unlocks (`simEngine.ts`, `proceduralLotRenderer.ts`, `sceneManager.ts`, `App.tsx`)**: Added `GRAB_EXTENSION_LADDER`, `PLACE_EXTENSION_LADDER`, `CLIMB_TO_ROOF`, and `INSPECT_DECOY_UNIT` commands. Walk-In Camera Rail unlocks indoor buttons on arrival and locks `Roof / Cond`, `Elec Bay`, `Gauges`, and `Meter` until climbing the fixed or deployed extension ladder (`WIC-01`–`WIC-03` stay unlocked zero-soft-lock).
- **Multi-Unit Rooftop Identification & Decoy Guards (`walkinCooler.ts`, `proceduralLotRenderer.ts`, `simEngine.ts`)**: Rooftop jobs spawn `3–5` units (`decoy_rtu`, `decoy_condenser_a/b` + aligned target `walkin_condenser`) with matching indoor/outdoor brand badges, optional weathered ID tags, live decoy probing, and wrong-unit swap protection.
- **Strict Indoor Weather Exclusion (`weatherParticles.ts`)**: Added `setIndoorExclusionBox` covering `buildingInteriorRect` up to `roofY` so `rain`, `snow`, and `dust_haze` render outdoors in the alley and on the roof while NEVER leaking inside the restaurant or walk-in cooler box.
- **Ground Floor ↔ Roof 2D Property Map & Career Dispatch Integration (`PropertyMapPanel.tsx`, `ServiceTabletModal.tsx`, `dailyDispatch.ts`, `faultGenerator.ts`, `usClimateDistricts.ts`)**: Added the **`Ground Floor` | `Roof`** segmented layer toggle showing the dashed `WALK-IN BELOW` outline, line-set penetration, unit IDs, exhaust curbs, and ladder landing point; integrated climate-weighted Walk-In Cooler jobs (`R-404A`/`R-448A`/`R-449A`/`R-134a`, BLS pay scaling, `manifold_fieldpiece_sm482v` specialty calls) into Daily Dispatch across all 6 U.S. climate districts; updated consolidated **`v0.16.0`** milestone card in `patchNotes.ts` and `roadmapData.ts`.
- **Tests**: Added Walk-In commercial/rooftop lot determinism & alignment tests in `proceduralLot.test.ts`, ladder/decoy tests in `simEngine.test.ts`, and Playwright **`Test 33`** in `tests/e2e/vertical-slice.spec.ts`.

### Fixed (Human Playtest Bugs #1–#11 — Kept Consolidated Under `v0.16.0`)
- **#1 — Rooftop Condenser Internals Alignment & Dynamic Presets (`walkinCooler.ts`, `applianceRegistry.ts`, `sceneManager.ts`, `App.tsx`)**: Computed outdoor part, ghost socket, and terminal anchor positions dynamically from `(activeCondOrigin - COND_ORIGIN)` during both async `loadGlbAssets()` and `setCondenserPlacement()` so compressor, condenser fan, contactor, start kit, and Johnson P70 never strand `0.75 m` below the rooftop housing; synced `meterActor`/`manifoldActor` mount poses and Walk-In camera presets (`Roof / Cond` now frames `compressor` instead of overwriting with `gauges`).
- **#2 — Lot Wall/Roof Deck Culling & Sticky Seed State (`proceduralLotRenderer.ts`, `sceneManager.ts`, `simEngine.ts`)**: Stopped `setInteriorWorkModeCulled()` from hiding `staticSlabMesh` on Walk-In commercial lots (keeping exterior walls and roof deck visible in Precision Work and Top-Mount switches); reset `culledForInterior` & `activeLadderState` on `applyLot()`; included `condenserPlacement` & `ladderType` in `SceneManager.lastEnvKey`; cleared `lastSpawnedLotKey` on deactivation.
- **#3 — Ladder Climb `TypeError` & Immediate Roof Unlock (`sceneManager.ts`, `App.tsx`, `proceduralLotRenderer.ts`)**: Captured `aimKind` before `onClickObject()` inside `interactAimedOrEnterWork()` (preventing `TypeError` when `climbToRoof()` clears `currentAim`), guarded `hit?.data` in `handlePointerUp()`, set `arrivalReached = true` + `onArrivalReached?.()` inside `climbToRoof(true)`, wired `App.tsx` `roof_ladder` click to `setArrivalUnlocked(true)` + `setActiveCamPreset('compressor')` + `climbToRoof(true)` so `Roof / Cond` unlocks immediately on climb, exited pointer lock cleanly, and added full-frame zero-DC invisible raycast hitboxes on fixed/deployed ladders.
- **#4 — Walk-In Service Valve Hookups & 3D Meter/Manifold Occlusion (`walkinCooler.ts`, `sceneManager.ts`, `ServiceTabletModal.tsx`)**: Added generous zero-DC `service_port` (`suction` & `liquid`) hitboxes parented to `condRootObj` plus solid chassis occlusion so rooftop clicks never fall through to decoy units; added visible `meterActor`/`manifoldActor` meshes to `occluderMeshes` so clicks never pass through to the live 240V compressor behind them; added `Hook Suction Hose (Blue)` / `Hook Liquid Hose (Red)` controls in Tablet Van Parts (resolving the `WIC-03` Sign-Off soft-lock).
- **#5 — Commercial Lot Collisions, Ground Apron & Sprint Substepping (`lotGenerator.ts`, `proceduralLotRenderer.ts`, `fpsController.ts`)**: Excluded Walk-In kitchen/box interiors from foliage scatter; moved `comm_planter_a` clear of the roof-ladder zone; added `ladderClearRect`, garden bed, and spawn clearance checks to clutter bin placement and `validateGeneratedLot()`; added a surrounding commercial concrete apron (`+0` DC) and dark steel door threshold bar sealing skybox gaps; substepped `FpsController` movement (`<= 0.10 m` steps) to stop sprint wall-clipping.
- **#6 — Missing Filter-Drier Repair (`packages/schema/src/index.ts`, `simEngine.ts`, `ServiceTabletModal.tsx`)**: Added `REPLACE_WALKIN_DRIER` clearing `wic_drier_restricted` and restoring filter-drier `ΔT < 1°F`, plus the `Replace Liquid-Line Filter-Drier` button in Walk-In Van Parts.
- **#7 — 2-Zone Ladder Schematic Pill Spacing & Preact SVG Alignment (`WalkinLadderSchematic.tsx`)**: Converted SVG attributes (`textAnchor`, `fontSize`, `fontWeight`, `fontFamily`, `strokeWidth`, `strokeDasharray`) to kebab-case (`text-anchor`, etc.) so Preact centers every pill label cleanly, and re-spaced terminal pins and pill widths (`CON COIL`, `COMP`, `COND FAN`, `25 µF`, `8145 CLOCK`, `SOL COIL`, `EVAP FANS`) for crisp clearance around every probe circle.
- **#8 — Walk-In FLIR False-Color Tinting (`walkinCooler.ts`)**: Added Ironbow thermal tinting across evap coil, frost blanket, condenser coil, compressor, contactor, and solenoid when `FLIR` is enabled, restoring exact base colors when toggled off.
- **#9 — `WIC-01..03` Coach & `[L]` Hotkey Alignment (`App.tsx`, `walkinOnboardingTickets.ts`, `TutorialCoach.tsx`)**: Enabled `[L]` directly on Walk-In Cooler without Carrier's bolt error; updated `WIC-01`/`WIC-02` step hints; set `WIC-03` to `denver_co` / `high_altitude_rockies` matching `"5,280 ft altitude"`; renamed `Pro OFF` → `Guided OFF (Pro)`.
- **#10 — Telemetry & UI Label Sync (`walkinCoolerModel.ts`, `CoolerPocketCardModal.tsx`, `ServiceTabletModal.tsx`, `PropertyMapPanel.tsx`, `styles.css`)**: Drifted idle/pumped-down `coilTempF` toward `boxTempF - 1.5°F` (Cooler Card displays `Live: Pumped Down`/`Off`/`Defrost`); synced `PT Chart` `ptRef` to active refrigerant; synced Walk-In `Indoor Tstat` label to `roomStatCalling`; showed `Commercial Restaurant + Roof` badge and hid Pitco-only dropdown on Walk-In; moved `LADDER SPOT`/`FIXED LADDER` label above the marker; added mobile `390×844` bottom clearance on `.tablet-backdrop`.
- **#11 — Direct Walk Mode `[E]` Door/Panel Toggle & `ResizeObserver` Coalescing (`sceneManager.ts`)**: Handled `walkin_door`, `walkin_panel`, and `fryer_door` directly in `interactAimedOrEnterWork()` before entering Work Mode; coalesced `ResizeObserver` callbacks inside `requestAnimationFrame` to eliminate console loop warnings.
- **Regression Tests**: Added 20-seed Walk-In clearance assertions in `proceduralLot.test.ts`, pumped-down `coilTempF` check in `walkinCooler.test.ts`, `REPLACE_WALKIN_DRIER` check in `simEngine.test.ts`, and `[L]` schematic + Van Parts assertions in Playwright `Test 33`.

### Changed (UI — Software Inc.-Style Collapsible Patch Notes)
- **Full 55-Version History & Categorized Accordion (`apps/web/src/data/patchNotes.ts`, `PatchNotesModal.tsx`, `styles.css`)**: Restored all 55 flat reverse-chronological versions (`0.16.0` down to `0.1.0`: 16 major milestones + 39 micro-patches/hotfixes, including `0.15.2`, `0.15.1`, and `0.14.1`) from git history (`ddb2cc3`) and `CHANGELOG.md`. Organized entries into strictly ordered non-empty categories (`New Features`, `Gameplay & Systems`, `Visuals, 3D & Audio`, `UI & Quality of Life`, and `Adjustments & Fixes` always last). Rebuilt `PatchNotesModal` with a `Major Only` filter toggle, dynamic quick-count pills (omitting `0` counts), smooth CSS `grid-template-rows` expansion, newest-expanded default, and independent multi-open rows (`1280×800` & `390×844` zero overflow). Added `apps/web/src/data/patchNotes.test.ts` and updated `biomeWeather.test.ts` and Playwright `Test 30`.

### Added (Pass 2 — Walk-In Cooler Simulation, Multi-Refrigerant PT, Full Fault Matrix & Physical Swaps)

### Added
- **Multi-Refrigerant PT Curves (`packages/sim-thermo/src/antoinePt.ts`)**: Added least-squares-fitted Antoine Bubble/Dew saturation curves for **`R-448A`** (`GWP 1387`, `~10.1°F` glide) and **`R-449A`** (`GWP 1397`, `~9.1°F` glide) with liquid-only charging warnings and altitude adjustment.
- **Walk-In Cooler Physics & Two-Zone Electrical Kernel (`packages/sim-thermo/src/walkinCoolerModel.ts`, `packages/sim-electrical/src/walkinCircuit.ts`, `packages/schema/src/`)**: Implemented full medium-temp pump-down cycle (`cooling` / `pumping_down` / `pumped_down` / `defrost` / `hpc_lockout` / `off`), Paragon 8145 off-cycle defrost (`360 min` / `25 min`), refrigerant-specific Johnson P70 LPC/HPC limits (`R-404A` / `R-448A` / `R-449A` / `R-134a`), sight-glass flashing, filter-drier ΔT (`> 5°F`), FLIR surface temperatures, and 208/240 VAC two-zone MNA solver (live-Ω meter fuse blow, pitted contactor drop, cold Ω continuity, LRA start kit amp draw).
- **Walk-In Catalog, Fault Matrix & Onboarding (`packages/catalog/src/appliances/walkinCooler.ts`, `faults/walkinCoolerFaults.ts`, `tickets/walkinOnboardingTickets.ts`)**: Registered `WALKIN_COOLER_DEF` (11 parts, 2 `hex_5_16` evap fasteners, 32 terminal IDs), `WALKIN_COOLER_FAULTS` (21 faults), `WIC-01`–`WIC-03` guided onboarding calls, and `WALKIN_SANDBOX_TICKET`.
- **Worker, 3D Rig & UI Integration (`simEngine.ts`, `walkinCooler.ts`, `applianceRegistry.ts`, `sceneManager.ts`, `manifoldActor.ts`, `meterActor.ts`, `WalkinLadderSchematic.tsx`, `CoolerPocketCardModal.tsx`, `SchematicModal.tsx`, `ServiceTabletModal.tsx`, `App.tsx`)**: Added `walkin_cooler` worker adapter + 10 physical part swaps + Sign-Off Gate + 240V live shock strike, `WalkInCoolerRig` lazy-loading Pass 1 `.glb`s via `ModelRegistry.getSharedGlb(url)` (`SHARED_MODEL_URLS` remains `33`), multi-refrigerant manifold cylinder tints, interactive 2-zone SVG ladder schematic, responsive Cooler Pocket Card (`1280×800` & `390×844` zero overflow), PT Chart `R-448A`/`R-449A` columns, and Sandbox Walk-In launcher.
- **Automated Tests**: Added `packages/sim-thermo/test/walkinCooler.test.ts`, `R-448A`/`R-449A` PT tests in `thermo.test.ts`, `walkinCircuit` tests in `mna.test.ts`, end-to-end Walk-In tests in `simEngine.test.ts`, and Playwright `Test 32` in `tests/e2e/vertical-slice.spec.ts`.

### Added (Pass 1 — Walk-In Cooler & Rooftop 3D Asset Kit)

### Added
- **Walk-In Cooler, Remote Condensing Unit, Swappable Parts & Rooftop/Ladder `.glb` Pack (`assets/blender/walkin/`, `assets/blender/rooftop/`, `apps/web/public/models/walkin/`, `apps/web/public/models/rooftop/`)**:
  - Authored via `blender_blender`, Meshopt-optimized (only the 2 new directories so existing 60 GLBs stayed untouched), and validated **20 low-poly scalar-PBR `.glb` assets** (`~271 KB` total, `0` embedded images, **`80/80` validated GLBs**, all strictly under per-asset triangle ceilings):
    - **Walk-In Enclosure & Evaporator (2)**: `walkin_box.glb` (`1,216` tris, hinged `WALKIN_DOOR` w/ `SAFETY_RELEASE_ROD`, semi-transparent `STRIP_CURTAIN`, `CEILING_LIGHT`, shelving/kegs, `6` `SOCK_*`), `walkin_evap.glb` (`1,544` tris, ADT090 dual-fan unit cooler w/ removable `EVAP_FAN_GUARD`, hinged `EVAP_ELEC_PANEL`, toggleable `EVAP_FROST_ICE`, `EVAP_BRAND_BADGE`, `9` `SOCK_*`).
    - **Swappable Indoor Parts (5)**: `evap_fan_motor` (`228`), `txv_valve` (`304`), `solenoid_valve` (`220`), `room_thermostat` (`240`), `defrost_timer` (`428`, Paragon 8145, hinged `TIMER_COVER` + `6` terminals).
    - **Remote Condensing Unit (1)**: `walkin_condenser.glb` (`940` tris, `COND_WEATHER_HOOD`, `COND_ELEC_COVER`, `COND_COIL`, `SIGHT_GLASS_INDICATOR`, `COND_BRAND_BADGE`, `COND_ID_TAG`, `8` `SOCK_*`).
    - **Swappable Outdoor Parts (5)**: `walkin_compressor` (`492`), `condenser_fan_motor` (`284`), `walkin_contactor` (`232`), `walkin_start_kit` (`204`), `dual_pressure_control` (`232`, Johnson P70).
    - **Rooftop Access & Multi-Unit Decoy Kit (7)**: `ext_ladder_stowed` (`288`), `ext_ladder_deployed` (`276`), `fixed_roof_ladder` (`604`), `decoy_rtu` (`556`), `decoy_condenser_a` (`396`), `decoy_condenser_b` (`404`), `roof_curb_exhaust` (`228`, instancing-friendly).
  - Visually inspected Blender thumbnails for `walkin_box` (exterior & open-door interior sightlines), `walkin_evap`, `walkin_condenser`, `fixed_roof_ladder`, and `decoy_rtu`.
- **Asset Manifest & Binary Verification Tests (`apps/web/src/data/walkinAssetManifest.ts`, `walkinAssetManifest.test.ts`)**:
  - Exported typed `WALKIN_ROOFTOP_ASSETS`, `WALKIN_ASSET_BY_ID`, and `WALKIN_LAYOUT_CLEARANCES` with exact measured glTF footprints, triangle budgets, interactive/toggleable nodes, material hooks, and `SOCK_*` coordinates for Pass 2 & Pass 3. Added Vitest binary GLB check verifying all 20 files exist and every declared node/socket matches the exported `.glb` JSON chunk.

## [0.15.0] - 2027-01-01

### Added
- **Modular Kitbashing Prop Pack via Blender MCP (Pass 1 — `assets/blender/modular/`, `apps/web/public/models/modular/`, `packages/catalog/src/propRegistry.ts`)**:
  - Built, visually rendered/verified in Blender, Meshopt-optimized, and validated **16 lightweight reusable `.glb` assets** (**`146.9 KB` total**, **`0` embedded images**, exact `minY = 0` grounding): 6 foliage/garden assets (`fern_a/b/c`, `shrub_desert`, `shrub_lush`, `tree_canopy`), 5 hardscape pieces (`stepping_stone_a/b`, `landscape_brick`, `wood_plank`, `boulder_small`), 4 obstacles/bins (`yard_gate`, `commercial_door_keypad`, `clutter_bin_a`, `clutter_bin_b`), and `service_van.glb` (`1,668` tris).
  - Registered all 16 assets in headless `MODULAR_PROP_REGISTRY` (`packages/catalog/src/propRegistry.ts` + `propRegistry.test.ts`), preserving `ModelRegistry.SHARED_MODEL_URLS` (`totalExpected: 33`).
- **Master Career Seed & Shareable Property Seeds (Pass 2 — `packages/sim-career/src/seedPrng.ts`, `careerEngine.ts`, `dailyDispatch.ts`, `scenarioGenerator.ts`, `UsTerritoryMap.tsx`, `ServiceTabletModal.tsx`)**:
  - Added deterministic Mulberry32 + FNV-1a string hashing (`hashSeedString`, `createSeededRng`, `normalizeSeedCode`, `generateShareableSeed`, `deriveChildSeed`, `deriveAccessCode`, `valueNoise2D`) supporting shareable codes like `PHX-8492` or custom user strings.
  - Persisted `masterSeed` on New Career (with optional custom seed input & randomizer in `UsTerritoryMap.tsx`), derived deterministic per-job property seeds and commercial rotation in `dailyDispatch.ts`, and added Sandbox `Property Seed`, `Apply Seed`, `Randomize Seed`, and `Lot Type` (`Residential` / `Commercial`) controls reproducing identical lot layout, landscaping, obstacles, PIN, and active fault (`applySeedFault`).
- **Smart 3-Layer Procedural Lot Generator (`packages/sim-career/src/lotGenerator.ts`, `proceduralLot.test.ts`)**:
  - **Layer 1 (Architectural Grammar)**: Residential (Street → Driveway + Van → House/Garage → Walkable Path + Cedar Fence + Latched `yard_gate.glb` → Carrier AC pad) and Commercial (Loading Alley + Van → Building + `commercial_door_keypad.glb` → Carrier AC corral or Pitco SG14 kitchen).
  - **Layer 2 (Exclusion Masks & Slotted Garden Beds)**: Strict clearance masks around van, walkways, entry swing, work pad, and buildings; evenly spaced brick/plank garden beds (`fern_a/b/c` or desert/lush equivalents) and alternating `stepping_stone_a/b` pavers.
  - **Layer 3 (Value-Noise Scatter)**: Deterministic 2D value-noise scatter for `tree_canopy`, `shrub_*`, and `boulder_small` with fence-line and footprint padding (`1.25 m` X margin).
- **Van Spawn, Clear-Once Arrival Obstacles & Floaty Clutter Bin Physics (`clutterBinPhysics.ts`, `proceduralLotRenderer.ts`, `fpsController.ts`, `sceneManager.ts`, `KeypadModal.tsx`, `synthEngine.ts`)**:
  - Non-tutorial jobs spawn beside `service_van.glb` in Walk Mode with top-bar quick-jumps locked (`🔒 Walk to unit`) until reaching the unit or placing the tool bag; unlocking enables quick-jumps and adds a `Van` quick-jump button.
  - Interactive hinged `yard_gate.glb` (click / `[E]` unlatches and clears walk collision) and `commercial_door_keypad.glb` (deterministic 4-digit PIN displayed on Work Order & 2D Property Map; tactile 3×4 `KeypadModal` unlocks door with red → green LED status).
  - `ClutterBinPhysicsWorld` drives 3–6 instanced clutter bins (`clutter_bin_a`, `clutter_bin_b`) with slightly floaty `g = -6.2 m/s²` gravity, 2-substep collision/bounce/tumble/sleep settling, walk-bump kicks, hold-LMB grab & toss momentum, zero NaN/tunneling, and synthesized `gate_latch` / `keypad_beep` / `keypad_unlock` / `keypad_deny` / `bin_clatter` audio cues.
- **Color-Coded 2D Property Map (`apps/web/src/ui/PropertyMapPanel.tsx`, `App.tsx`, `styles.css`)**:
  - Live responsive SVG map accessible from both `Tablet → Property Map` and quick-toggle `Map [M]` modal (`M` hotkey), showing color-coded lot zones, legend, live player position/heading arrow, PIN badge on commercial lots, and `Copy Seed` button with zero overflow at `1280×800` and `390×844`.
- **Debug Harness & Consolidated Patch Notes (`sceneManager.ts`, `patchNotes.ts`, `roadmapData.ts`)**:
  - Added `getPropertyLotState()`, `unlockEntryObstacle()`, `openKeypadForActiveLot()`, `teleportToUnit()`, `simulateBinToss()`, and `getDrawCallBreakdown()` to `window.__SIM_DEBUG__`; bumped `APP_VERSION` to `0.15.0` and updated `patchNotes.ts` (`12` milestone cards) and `roadmapData.ts` (`49/49` validated Meshopt GLBs).

### Fixed
- **ProceduralLotRenderer GPU/Scene-Graph Leak (`proceduralLotRenderer.ts`)**: Added missing `this.lotGroup.clear()` after `disposeObjectSubtree(this.lotGroup)` in `clearBuiltLot()` so switching seeds/cities never stacks duplicate lot meshes (`54` DC → `20–22` DC).
- **Draw-Call & Shadow-Caster Budgeting (`<= 45` DC Everywhere)**: Merged static lot slabs and non-foliage modular props into a single `ProceduralLotStatic_Matte` mesh (plus `ProceduralLot_Foliage_Tint` and instanced bins); added optional `castShadow` to `collapseGlbNodeToTwoBucketMeshes()`, disabled redundant shadow casting on small interior/bag/meter/tablet/van sub-parts (`5` shadow casters outdoors); added eye-level interior occlusion for `compressorGroup` & `fanBladePivot` during `Elec Bay` close-ups (`y < 0.68 m`); gated `shadowMap.needsUpdate` in `applyScenarioEnvironment()` to geometry/sun-angle changes; and hid legacy Carrier shrubs/van/door when `ProceduralLotRenderer` is active.
- **`KHR_mesh_quantization` Root-Scale Preservation & Grounding (`proceduralLotRenderer.ts`, `lotGenerator.ts`)**: Preserved `root.scale` inside `collapseSceneToSingleMesh()` (fixing `KEYPAD_BOX` `11.8×` blow-up from `scale = 0.08475` and `DOOR_LEAF` `scale = 1.05` mismatch), grounded `DOOR_LEAF` and `MODULAR_YARD_GATE` cleanly to `Y = 0`, positioned the keypad LED flush at `eo.z + 0.118`, and tightened Layer-3 scatter X margin to `1.25 m` so zero foliage dots touch perimeter fences.
- **E2E Suite Alignment (`tests/e2e/vertical-slice.spec.ts`)**: Updated `Test 1` / `Test 15` version assertions to `v0.15.0`, updated `Test 19` to assert indoor Pitco kitchen starts unlocked (`Control Bay` enabled), hardened `Test 21`'s warmup sequence (Yard `golden_hour` → Kitchen `dusk_night` → Yard `golden_hour` before recording `B_geom`/`B_tex`), and extended `Test 31` covering `#1`–`#4` regressions (`KeypadModal` wrong PIN → `CLR` → mixed mouse+kbd+`Enter`, locked-gate `E` guard, Sandbox lot-switch `bagPlaced` reset, `Copy Seed` `"Copied!"` feedback).
- **Playtest Bugfixes (`#1`–`#5` — kept consolidated under `v0.15.0` in `patchNotes.ts`)**:
  - **#1 (`KeypadModal.tsx`)**: Added synchronous `entryRef`/`statusRef`, clearable `statusTimerRef`, capture-phase `stopPropagation()` on `keydown`, and button `.blur()` on click so mixed mouse + keyboard entry + `Enter` after a wrong PIN always unlocks reliably.
  - **#2 (`sceneManager.ts`, `App.tsx`)**: Added `isEntryObstacleLocked()` guarding `interactAimedOrEnterWork()` (shows a clear toast instead of teleporting past a closed gate/door) and `enterWorkMode()` (prevents marking arrival reached while an outdoor entry obstacle is locked).
  - **#3 (`App.tsx`, `simEngine.ts`)**: Gated top-bar camera quick-jumps strictly on `!arrivalUnlocked` and reset `state.bagPlaced` / `state.bagOpen` whenever `SET_SANDBOX_ENVIRONMENT` switches lot kind or seed so commercial switches always relock cleanly at the van.
  - **#4 (`PropertyMapPanel.tsx`)**: Stored the `1600 ms` `Copied!` timer in a clearable `useRef` with safe clipboard error handling so `Copy Seed` always displays `"Copied!"` feedback reliably.
  - **#5 (`sceneManager.ts`, `App.tsx`)**: Spawned indoor Pitco kitchen jobs (`isPitcoInterior === true`) at the kitchen walk pose with `arrivalReached = true` and `isEntryObstacleLocked() === false` so `PITCO-01` never spawns locked behind an invisible exterior keypad door.

- **Blender 3D Tool Pack — Shop & Equipped Visual Upgrade (`assets/blender/tools/`, `apps/web/public/models/tools/`, `toolShopMeshes.ts`, `toolShopStage.ts`, `manifoldActor.ts`, `meterActor.ts`)**:
  - Authored, thumbnail-verified in Blender, Meshopt-optimized, and validated **11 low-poly scalar-PBR `.glb` tool models** (`60/60` GLBs total, `0` embedded images, `< 1,500` tris each, centered origin `(0, 0, 0)`): `driver_manual_516` (`944`), `driver_ratchet` (`1,076`), `driver_brushless_12v` (`896`), `meter_starter` (`1,200`), `meter_compact_clamp` (`1,020`), `meter_pro_inrush` (`1,124`), `meter_wireless_swivel` (`1,212`), `manifold_analog_2v` (`1,464`), `manometer_dual_port` (`736`), `manifold_smart_4port` (`1,200`), and `thermal_camera` (`808`).
  - Wired all 11 overrides into `SHOP_TOOL_GLB_OVERRIDES` (`leak_big_blu` stays procedural) with cached `GLTFLoader` + `MeshoptDecoder` loading, `Box3` pedestal normalization, fallback disposal, and `glbLoadedCount`/`glbLoadedToolIds` telemetry in `ToolShopStudioStage` (keeping `contextCreateCount === 1`, `12` studio DC).
  - Upgraded equipped in-scene visuals: `manifoldActor.ts` loads `manifold_smart_4port.glb` (single vertex-colored mesh matching `manifold_gauges` to stay `<= 45` DC) with the live SM482V LCD aligned cleanly inside the recessed bezel and clickable handwheels on the brass block axis; `meterActor.ts` tints vertex colors per equipped meter tier (`0` extra DC); `ModelRegistry.SHARED_MODEL_URLS` stays at `33` entries (`totalExpected: 33`).
  - Extended `Test 28` in `tests/e2e/vertical-slice.spec.ts` to assert real Blender `.glb` loads in the 3D Inspect Room Shop alongside the 6× open/close context-leak check. Kept `v0.15.0` consolidated in `apps/web/src/data/patchNotes.ts`.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **15/15** Vitest files (**`141/141`** tests) PASS.
- `npm run build`: clean Vite production build.
- `npm run validate:assets`: **60/60** Meshopt GLBs PASS (`33` shared + `16` modular + `11` tool shop models, `0` errors, `0` embedded images).
- `npm run test:e2e`: **31/31** Playwright E2E tests PASS (`30/31` initial pass + `Test 8` & `Test 28` green after collapsing `manifold_smart_4port.glb` to single draw call), strictly `<= 45` DC, `0` console/deprecation/page/network errors.
- Live Playwright Chromium visual QA (`1280×800` & `390×844` across all 4 required scenes): Residential `PHX-8492` (`20` DC), Commercial alley + `KeypadModal` PIN unlock w/ red→green LED & full-height opening steel door (`22` DC), clutter bin mid-toss & settled (`y: 0.193 → 0.560 → 0.193`, `sleeping: true`, `22` DC), and 2D Property Map (`deskOverflow: false`, `mobOverflow: false`, zero fence-overlapping dots, `0` errors/warnings).

## [0.14.0] - 2027-01-01

### Added
- **U.S. Climate Districts, 18-City NOAA/BLS Dataset & Territory Map (Pass 1 — `packages/schema`, `packages/sim-career`, `UsTerritoryMap.tsx`, `MainMenu.tsx`, `ServiceTabletModal.tsx`, `App.tsx`)**:
  - Added 6 color-coded IECC/ASHRAE 169 climate districts (`desert_southwest`, `humid_gulf_south`, `southeast_piedmont`, `cold_northeast_midwest`, `high_altitude_rockies`, `pacific_marine`) with 3 real-world cities each (18 total), NOAA 1991–2020 seasonal temps/RH, real elevations (`3–5,310 ft`), BLS SOC 49-9021 wage multipliers (`0.95×–1.30×`), physical-only 1–5 difficulty ratings, and regional Carrier AC fault weights.
  - Added zoomable color-coded U.S. SVG District Map with dynamic pill widths, smooth CSS zoom transitions, and anchored Lower City Stats Drawer (accessible from Main Menu for New Career & `Tablet → Territory` for relocation).
  - Added rank-gated relocation (`Apprentice` locked, `Journeyman` same-district or Easy/Moderate nationwide, `Lead Tech`/`Master Tech` nationwide), deterministic daily weather rolls (`rain`, `cold_snap`, `snow`, `dust_haze`, `heatwave`), `+15%–25%` Weather Surge Pay bonuses, and live Carrier AC elevation/temp/humidity feeding into `@hvac/sim-thermo` and PT Chart. Legacy saves safely migrate to `atlanta_ga`.
- **Code-Driven 3D Outdoor Yard Biomes & Lightweight Active Weather (Pass 2 — `atmosphereController.ts`, `yardLayout.ts`, `weatherParticles.ts`, `sceneManager.ts`)**:
  - Added `resolveYardBiomePalette()` mapping Pass 1's `UsDistrictId` + `Season` + `WeatherMood` + `TimeOfDay` onto outdoor yard ground, foliage, house siding, roughness, snowdrifts, and atmospheric fog: Desert Southwest warm tan xeriscape/sage/stucco, Humid Gulf & Southeast deep lush grass, Cold NE/Rockies four-season + winter snowpack (`YardSnowPatches`, `0` DC inactive / `+1` DC winter), and Pacific Marine damp dark-green lawn + lower wet-sheen roughness.
  - Added pooled `OutdoorWeatherParticles` (`<= 1` active draw call, `0` DC idle/indoors) for falling rain streaks (`LineSegments`), soft drifting snow (`Points`), and windblown desert dust motes (`Points` + `FogExp2` haze), scaled by Graphics/LOD presets, clipped away from the Carrier AC electrical bay & close-up cameras, and completely disabled indoors inside the Pitco SG14 kitchen.
  - Extended `SandboxEnvironmentPatch` & always-visible **Sandbox Environment Bar** with grouped **District / City** selection (`18` cities), auto-updating ambient temp, elevation, biome, particles, and PT Chart live.
- **Milestone Patch Notes Consolidation & Versioning Convention (`patchNotes.ts`, `roadmapData.ts`, `ROADMAP_AND_STATUS.md`)**:
  - Bumped `APP_VERSION` to `0.14.0` and consolidated 38 micro-patch cards into **11 crisp milestone cards** (`v0.14.0`, `v0.13`, `v0.12`, `v0.11`, `v0.10`, `v0.9`, `v0.8`, `v0.7`, `v0.6`, `v0.5`, `v0.1–v0.4`).
  - Documented the clean milestone versioning convention in `docs/ROADMAP_AND_STATUS.md` and flipped U.S. Climate Districts / Biomes / Weather to **Live** in `roadmapData.ts`.

### Fixed
- Kept `fallbackLawnMesh` independent from `YardFoliage_Matte` so biome ground colors (desert gravel, snowpack, wet marine lawn) tint independently from shrubs while preserving `<= 45` DC.
- Included `env.cityId` & `env.districtId` in `SceneManager.lastEnvKey` so switching Sandbox cities immediately updates the 3D yard biome and lighting.
- Fixed SVG kebab-case text-anchoring on `UsTerritoryMap` labels and removed stray `0` rendered on non-surge Dispatch cards.
- **Playtest Bugfixes (`UsTerritoryMap.tsx`, `atmosphereController.ts`, `meterActor.ts`)**:
  - **#1 City Label Click-Through**: Removed `pointer-events="none"` from zoomed city pill labels and added a generous transparent hit circle (`r >= 14`) so clicking either the pin dot or the city name label reliably selects the city instead of passing through to the district polygon underneath.
  - **#2 Heatwave Decal & 3D LCD Anti-Blowout**: Lowered `heatwave` sun/exposure (`sunScale: 0.88`, `summerMiddayTrim: 0.82`) and prevented `MeterActor.applyGraphicsTier()` from clobbering the backlit LCD's calibrated `emissiveIntensity` (`0.48 → 0.14`, `#72b4d0` tint, `roughness: 0.96`) so the `WARNING` sticker, `A2L` diamond, and 3D multimeter digits stay razor-sharp in blistering Phoenix sun.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **13/13** Vitest files passing (`0` failed, `0` skipped).
- `npm run build`: clean Vite production bundle.
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS.
- `npm run test:e2e`: **30/30** Playwright E2E tests PASS (incl. `Test 29` territory map/relocation and `Test 30` biomes/active weather/Pitco indoor exclusion/consolidated Patch Notes), `<= 45` DC across every biome & weather state, `0` console/deprecation/page/network errors.
- Live Chromium visual audit (`1280×800` & `390×844`): verified Desert Southwest dust haze, Rockies winter snow, Pacific Marine rain, Pitco SG14 indoor zero-particle isolation, and consolidated Patch Notes with zero overflow.

## [0.13.2] - 2026-12-31

### Fixed
- **Immediate Manometer / Thermal / Tool-Sync UI Flush (`App.tsx`)**: Added `forceUiFlushRef.current = true` (plus `'dial_click'` SFX on `TEST_GAS_MANIFOLD_WC`) for `TEST_GAS_MANIFOLD_WC`, `MARK_THERMAL_INSPECTED`, and `SYNC_TOOLS` so clicking `3: Manometer` updates the `4.00" W.C.` HUD chip and toast immediately instead of waiting behind the `190 ms` passive UI throttle.
- **Backlit `SC680` / Upgraded 3D Meter LCD Anti-Blowout (`meterActor.ts`)**: Tuned backlit meter LCD color to `#8ecce8` with `#030a12` deep-ink text, `emissiveIntensity: 0.28`, `roughness: 0.95`, and `envMapIntensity: 0.04` so digits remain razor-sharp under bright commercial kitchen lighting and ACES Filmic tone mapping.
- **3D Tool Shop Turntable Framing Headroom (`toolShopStage.ts`)**: Adjusted default & `resetView()` camera distance (`1.02 → 1.18`) and `lookTarget.y` (`0.26 → 0.28`) so taller tools (Legendary FLIR thermal camera) sit with crisp top/bottom headroom on desktop & mobile.
- **Job Paystub Zero DOM Overflow (`styles.css`, `vertical-slice.spec.ts`)**: Added `overflow: hidden;` to `.rewards-hero-wide` and `.rewards-lines-wide` so floating payout badge `scale()` animations never push `.rewards-stage-body.scrollWidth` past `clientWidth` (`rwDelta: 0` across Return Visit & `OB-01` Paystubs). Added regression assertion in `Test 28`.

### Verified
- Strict human-style Chromium playtest (`playtest.mjs`, NO `?debug=1`, ZERO `window.__SIM_DEBUG__`, real mouse/wheel/keyboard): **32/32 PASS**, `0` bugs, `0` console errors/warnings, `0` page errors, `0` failed requests, **all 9 desktop/mobile overflow checks `false` (`rwDelta: 0`)**, `DC: 10–38`.
- Visually inspected updated screenshots (`04_return_visit_dx_1280.png`, `06_ob01_paystub_1280.png`, `07_ob01_paystub_390.png`, `10_shop_legendary_1280.png`, `11b_shop_after_6x_stress_1280.png`, `12_carrier_sandbox_perks_1280.png`, `13_pitco_sandbox_manometer_1280.png`).
- All 5 automated release gates run cleanly after final edits (`typecheck`, `test`, `build`, `validate:assets`, full 28-test `test:e2e`).

## [0.13.1] - 2026-12-31

### Added
- **3D Studio "Inspect Room" Tool Shop (`toolShopMeshes.ts`, `toolShopStage.ts`, `ToolShopPanel.tsx`, `ServiceTabletModal.tsx`, `styles.css`, `synthEngine.ts`)**:
  - Replaced the Pass-1 preview teaser inside `Tablet → Tool Shop` with a dedicated dark brushed-metal 3D turntable stage (`ToolShopStudioStage`), reflective machined floor sheen, stepped pedestal, and smooth rarity-colored rim lighting + underglow (`Common` Slate `#94a3b8`, `Uncommon` Emerald `#10b981`, `Rare` Cobalt `#3b82f6`, `Epic` Violet `#a855f7`, `Legendary` Gold `#f59e0b`).
  - Reuses strictly **one pooled `WebGLRenderer`** across unlimited Shop open/close cycles (`contextCreateCount === 1`, `RoomEnvironment` PMREM disposed immediately, `performance.now()` clamped `dt <= 0.05`, pauses on `document.hidden`, `webglcontextlost` guarded, zero WebGL context leaks).
  - Authored 12 crisp multi-material procedural composite tool meshes (`SHOP_TOOL_GLB_OVERRIDES` hook map ready for drop-in Blender `.glb` swaps), smooth drag-to-rotate + wheel zoom + idle spin, category filter tabs (`All`, `Drivers`, `Meters`, `Manifolds & Gas`, `Specialty`), Inspector Bio Card (rarity badge, street price, XP Rank lock, stat bars, active perk callout, trade bio, Follow-Up unlock hint, dynamic Buy/Equip/Equipped/Locked CTA), `3D Inspect Room Shop` / `EPA 608 / A2L Quiz` sub-tabs, and new `ratchet_fast`, `shop_buy`, and `shop_equip` audio cues.
- **Validated Buy/Equip Slot Logic & Instant Follow-Up Unlocks (`packages/sim-career/src/careerEngine.ts`, `toolPerks.ts`, `simEngine.ts`)**:
  - Added `buyTool()` (enforcing cash balance, XP Rank gate, duplicate guard, auto-equip, and `unlockedFollowUpIds`), `equipTool()` (strict 1-active-tool-per-category slot switching while starter gear stays owned & swappable anytime), `isFollowUpReady()`, `getReadyFollowUpCount()`, and `resolveActiveToolPerks()`.
  - Wired `SYNC_TOOLS` into `simEngine.ts` and `App.tsx` with immediate IndexedDB persistence and clean reset on `Reset All Progress`. Buying a specialty tool immediately flips matching `Dispatch → Follow-Ups` cards to **`✓ Ready to Complete`**.
- **Live In-Game Tool Perks (`fastenerMount.ts`, `carrierSplitAc.ts`, `meterActor.ts`, `simEngine.ts`, `App.tsx`)**:
  - **Drivers (`[1]`):** Ratcheting Flip-Bit (`0.75s` screw speed + `ratchet_fast` SFX + `1: Ratchet`) and 12V Brushless M12 Hex (`0.35s` + `impact` SFX + `1: M12 Hex`).
  - **Meters (`[2]`):** High-contrast cyan-white backlit 3D LCD (`emissiveIntensity: 0.72`) for `meter_compact_clamp`, `meter_pro_inrush_clamp`, & `meter_fieldpiece_sc680`; live `INRUSH XX.X A` HUD chip; faster auto-range dial snap; floating **Wireless Readout Chip** (`wireless-meter-hud`) when leads/clamp are attached.
  - **Manifolds & Gas (`[3]`):** Digital Manometer unlocks Pitco `4.0" W.C.` manifold pressure testing (`3: Manometer`, `TEST_GAS_MANIFOLD_WC`, `manometer-wc-hud`); Smart 4-Port Digital Manifold (`SM482V`) adds live **Auto SH/SC + target delta HUD strip** (`manifold-auto-shsc-hud`).
  - **Specialty (`Legendary`):** Handheld Thermal Imaging Camera unlocks Career **FLIR** mode (`MARK_THERMAL_INSPECTED`) with a live peak hotspot pill (`flir-hotspot-hud`).

### Fixed
- **Shop Shelf Wrapping & Perk Stack Positioning (`styles.css`, `toolShopMeshes.ts`)**:
  - Wrapped & line-clamped `.shop-shelf-name` with `overflow: hidden` so long titles never bleed into adjacent cards on desktop and `legendary390` reports zero horizontal overflow (`doc: false, tablet: false`).
  - Shifted `.perk-hud-stack` to `top: 86px` so the `WIRELESS` readout chip stays cleanly visible below the `DEV` bar, and angled the M12 Hex Driver `0.85 rad` to show its 3/4 silhouette immediately on selection.
- **Test 28 Real-Physics Thermopile Swap**: Updated `Test 28` to perform the full physical Pitco thermopile swap (detach leads → pull → install → re-land `TP`/`TH_TP`) before firing burners and verifying `4.00" W.C.` manifold pressure.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **12/12** Vitest files, **127/127** tests PASS (`0` failed, `0` skipped).
- `npm run build`: clean Vite production build (`dist/assets/index-C4HW7Zlj.js`).
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS (`0` errors).
- `npm run test:e2e`: **28/28** Playwright E2E tests PASS (`4.7m`, incl. `Test 28` verifying 3D Studio turntable, buy/equip, Follow-Up unlock, `4.00" W.C.` manometer test, Wireless/FLIR HUD, and 6× Shop open/close with `contextCreateCount === 1`, `contextLost === false`, `drawCalls <= 45`).
- Live Chromium visual inspection (`verify_v0131.mjs`, `6` screenshots across `Common`, `Rare`, `Epic`, `Legendary` at `1280×800` & `390×844` + in-game perks HUD): zero overflow everywhere (`common1280`, `legendary1280`, `legendary390` all `false`), studio `20 DC` / `2,366 tris`, in-game `31 DC`, `0` console/warning/page/network errors.

## [0.13.0] - 2026-12-31

### Added
- **XP Ranks, Real-World Tool Catalog & Commission Balancing (`packages/schema`, `packages/catalog`, `packages/sim-career`)**:
  - Updated `CareerRank` to the 4 XP-gated progression tiers (`Apprentice`: 0, `Journeyman`: 600, `Lead Tech`: 1,800, `Master Tech`: 3,800) with `CAREER_RANK_THRESHOLDS`, `rankFromXp()`, `getRankProgress()`, `meetsRankRequirement()`, and safe legacy rank migration (`Green Apprentice` → `Apprentice`, `Field Technician` → `Journeyman`, `Lead Commercial Tech` → `Lead Tech`, `Independent Shop Owner` → `Master Tech`).
  - Added `'manometer'` category, `ToolRarity` (`common` | `uncommon` | `rare` | `epic` | `legendary`), `ToolStats` (`speed`, `precision`, `capability`), `tradeBio`, and `shopShowcase` onto `ToolDef` / `ToolDefSchema`.
  - Curated the 12-tool real-world priced showcase (`getShopCatalogTools()`) anchored to street prices (`$0` Common starters, `$40` Ratcheting Flip-Bit Driver, `$165` Compact Backlit Clamp, `$199` 12V Brushless Hex Driver, `$195` Dual-Port Digital Manometer, `$240` Pro Inrush Clamp, `$445` Wireless Swivel Power Clamp, `$950` Smart 4-Port Digital Manifold w/ Micron Gauge, `$799` Handheld Thermal Imaging Camera). Strict zero-lockout verified across Carrier AC & Pitco SG14.
  - Extended `CareerProfile` with `equippedToolIds`, `activeDayCalls`, and `followUpTickets`, persisted cleanly in IndexedDB with hydration migration and clean reset on `Reset All Progress`.
  - Rebalanced ticket commissions (`OB-01..04`: `$80–$155`, `FRY-01..03`: `$85–$145`, `PITCO-01..03`: `$115–$165`, generated daily calls `$110–$160`, specialty calls `$195–$235`).
- **S/A/B/C Job Grading, First-Time Fix Bonus & Job Paystub Debrief (`packages/sim-career`, `simEngine.ts`, `JobCompleteModal.tsx`, `styles.css`)**:
  - Added `PART_WHOLESALE_CATALOG`, itemized `wastedPartItems`, `First-Time Fix` (+25% cash & XP, forfeited on healthy part swaps), `safetyCraftScore` (`0..100`) & itemized `safetyCraftItems` (LOTO/LDL, capacitor discharge, NFPA 54 soap check, Before Photo, panels/fasteners, tools stowed), and `S` (`1.25×`) / `A` (`1.10×`) / `B` (`1.00×`) / `C` (`0.85×`) grading multipliers.
  - Upgraded `JobCompleteModal` into a sharp, responsive **Job Paystub & Grade Card** with Grade badge (`S`/`A`/`B`/`C`/`DX`), itemized bonus/deduction rows, craftsmanship chips, rolling Net Cash counter, and animated XP progress bar toward the next Rank (zero overflow at `1280×800` & `390×844`).
- **Daily Dispatch Board, Specialty Return Visits & Tool Shop Preview (`packages/sim-career/src/dailyDispatch.ts`, `simEngine.ts`, `ServiceTabletModal.tsx`, `App.tsx`)**:
  - Added `generateDailyDispatchCalls()` producing 3 deterministic calendar-synced calls per day (Carrier AC + Pitco SG14 + rotating specialty call requiring Digital Manometer or Thermal Camera).
  - Added `LOG_RETURN_VISIT` command and `diagnosisInspected` telemetry gate (requires opening unit and taking a starter reading), paying `$45` trip fee + `50 XP` and persisting the job into `Follow-Ups` until the specialty tool is owned (resuming awards remaining payout + `+55` bonus XP).
  - Added `Today's Dispatch (3)` & `Follow-Ups (N)` sub-tabs inside Tablet → Dispatch, `Specialty Tool Required` Return-Visit card inside Work Order, and read-only **Tool Shop Preview** (`3D Studio Inspect Room Shop — Opening in Pass 2`) with Wallet/Rank strip, rarity badges, stat bars, and trade bios inside Tablet → `Shop & Quiz`.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **12/12** Vitest files, **124/124** tests PASS (`0` failed, `0` skipped).
- `npm run build`: clean Vite production build.
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS (`0` errors).
- `npm run test:e2e`: **27/27** Playwright E2E tests PASS (incl. new `Test 27` covering Daily Dispatch Board, Tool Shop Preview, Return Visit Follow-Up IndexedDB persistence, and S/A/B/C Job Paystub; tightened `Test 22` to await `OB-02` Step 4 Hypothesis Check option before clicking instead of an rAF race).
- Live Chromium visual inspection (`verify_v0130.mjs`, `8` screenshots at `1280×800` & `390×844`): verified Dispatch Board, Follow-Ups tab, 12-tool rarity Shop Preview, Return Visit `DX` Trip Receipt, and Grade `S` Paystub (`drawCalls: 24`, `0` console/warning/page/network errors).

## [0.12.1] - 2026-12-30

### Fixed
- **Pitco Open-Door Hitbox Leak & Hover Clear Hygiene (`#1`, `pitcoSg14.ts`, `sceneManager.ts`, `App.tsx`)**:
  - Added `PitcoSg14Rig.isPointOnOpenDoor(worldPoint)` bounding the swung-out `-129.6°` left door panel so hovering over the open bay or drain switch never hits `fryer_door`, and updated `getBeaconWorldPos('drain_handle')` to return the red handle blade `Box3` center (pre-allocated `_drainBoxTmp`).
  - Added `clearHoverState()` across `setCameraPreset`, `enterWorkMode`, `enterWalkMode`, `focusPartSwapView`, `setSceneMode`, `setActiveApplianceKind`, `setUiOverlayInteracting`, `pointerleave`/`pointercancel`/`blur`/`pointerlockchange`, plus `setHoverInfo(null)` in `App.tsx` on camera/modal changes.
- **Direct `[1]`–`[4]` Tool Hotkey Switching (`#2`, `App.tsx`)**:
  - Unified `1`–`4` tool switching (`ev.key` + `ev.code` `Digit1–4` / `Numpad1–4`) with a `350 ms` `optimisticToolRef` so pressing `[4]` while `2: Meter` is active immediately activates `4: Soap` (`leak_big_blu`) and triggers soap spray on `gas_valve_union` on the first click.
- **`Burners` Camera Gate, Handle Beacon & `bag_ring` Occlusion (`#3`, `sceneManager.ts`, `toolBagActor.ts`, `tutorialBeacon.ts`, `pitcoSg14.ts`, `App.tsx`)**:
  - Redirected Pitco `burners` clicks under `requireManualDoorOpen && !doorOpen` back to `control_bay` (syncing active cam-rail pill via `setCameraPreset()` return value) highlighting `fryer_door`, repositioned the `fryer_door` beacon onto the recessed pull handle (`[0.135, 0.565, 0.025]`), switched `TutorialBeacon` and `placementRing` to `depthTest: true`, and gated interior Pitco macro beacons off while closed.
- **Carrier 3D Cover Sticker Brown `BR` Wire (`#4`, `textures.ts`)**:
  - Updated `OFM S → FAN 5µF` on the physical Carrier cover wiring diagram `CanvasTexture` from purple (`#6b21a8`) to brown (`BR`, `#92400e`), matching `LadderSchematic.tsx` and 3D wire `W_FAN_FANS`.
- **Pitco Perimeter Wiring, Natural Droop, Ghost-Socket Priority & `~20 mm` Terminal Overlay (`#6`, `#7`, `pitcoSg14.ts`, `verletCable.ts`, `sceneManager.ts`)**:
  - Rerouted `W_HL2_DRAIN1` (blue) along the upper chase/right wall and `W_TSTAT2_TH` (red) down the right channel horizontally to `TH` (zero diagonal `X` across center burner/valve).
  - Raised Pitco bay interior `minY` (`0.258 → 0.292`) and pulled `maxZ` inward (`-0.026 → -0.056`), and added Pitco-scoped `strongUprightDroop: true` in `VerletCable` so detached bottom-anchored leads drape safely above the bottom steel sill without affecting Carrier `W_COIL_C` physics (`totalViolations === 0`).
  - Fixed `PitcoSg14Rig.resolveOverlayTarget()` scaling Pitco terminal overlays to `0.014 m` (`~20 mm` Fresnel rim hugging the `13 mm` brass pin) instead of a `1.55 m` additive cyan cube washing the viewport.
  - Prioritized matching `part_ghost_socket` hits in `SceneManager.getHit()` when a staged replacement part is selected so dangling wires (`W_TSTAT2_TH`) cannot steal clicks meant for `thermopile_ghost_socket`.
- **Hover Pill De-Collision, Multi-Part Staging Tablet, Tstat Swap Priority & Dispatch Labels (`#8`–`#11`, `App.tsx`, `ServiceTabletModal.tsx`, `styles.css`)**:
  - De-collided `.hover-pill` cleanly above/below `.target-micro-label` (`11 px` gap verified at `gas_valve_union` vs. `TP • RED`).
  - Kept Field Service Tablet open when staging parts in `Van Parts` with live `STAGED IN BOX` badges + toast, and added `260 ms` `modalCloseEscGuardUntilRef` so a single `Esc` closes Tablet only (never chains into Settings).
  - Prioritized swap removal inside `tstat_dial` click handler whenever `operating_tstat` is staged/selected or wires are detached (warning `"Unplug 2 wires first..."` before pulling instead of rotating the dial to `375°F`).
  - Relabeled commercial kitchen dispatch call buttons from `Start ($...)` to `Accept Call ($...)`.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **12/12** Vitest files, **120/120** tests PASS (`0` failed, `0` skipped).
- `npm run build`: clean Vite production build.
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS (`0` errors).
- `npm run test:e2e`: **26/26** Playwright E2E tests PASS (`4.2m`, incl. new `Test 26` covering `#1`, `#2`, `#3`, `#9`, `#10`, `#11`, `Test 21` flat leak plateau `B_geom=84/B_tex=22 → 85/22`, `0` console/deprecation/page/network errors, `<= 45` DC).
- Live Chromium `1280×800` visual confirmation (`verify_v0121.mjs`, `7` screenshots inspected via `read_file`): `#1`–`#11` and `#5` Checks A & B verified (`12–42 DC`, `wireAudit.totalViolations === 0`, zero cyan wash, `dragToSnapOk: true`, `meter_klein_mm325 → [4] → leak_big_blu` soap PASS, live `dusk_night` `sconceOn: true` `skyHex: #0b1526`, `0` console/warning/page/network errors).

## [0.12.0] - 2026-12-30

### Added
- **Pitco SG14 Physical Part-Swap Parity (`packages/schema`, `packages/sim-electrical`, `apps/web/src/worker/simEngine.ts`, `partSwapController.ts`, `pitcoPartSwapController.ts`, `pitcoSg14.ts`, `sceneManager.ts`)**:
  - Generalized `SwappablePartKey = CarrierSwapPartKey | PitcoSwapPartKey` (`thermopile`, `hi_limit`, `operating_tstat`, `gas_valve`, `drain_switch`) with shared `STAGE_PART`, `REMOVE_MOUNTED_PART`, `INSTALL_STAGED_PART`, `DETACH_WIRE`, and `LAND_WIRE` across Carrier AC and Pitco SG14 with strict appliance isolation, fuel-side gas-OFF guards (`thermopile`, `gas_valve`), and wires-first removal guards.
  - Extracted shared `PhysicalPartSwapController` and built `PitcoPartSwapController` spawning a grounded **New Part Box** and amber **Old Parts Salvage Mat** inside `bag_drop_zone` beside the Tool Bag (1-DC merged `PITCO_SWAP_TRAYS_MERGED`, `0` DC idle), hiding removed animated dials/knobs (`tstatDialPivot`, `hiLimitBtnMesh`, `gasKnobPivot`, `gasValveUnionMesh`) to reveal crisp pulsing emerald **Ghost Sockets**, with collider-clamped Hold-LMB drag-to-snap, kinematic gravity drop, click-to-snap fallback, and clean `focusPartSwapView()` framing clear of top/bottom HUD rails.
  - Upgraded all 6 Pitco millivolt `VerletCable` leads (`W_TP_VALVE_POS`, `W_TP_VALVE_NEG`, `W_TP_HL1`, `W_HL2_DRAIN1`, `W_DRAIN2_TSTAT1`, `W_TSTAT2_TH`) with strict fryer bay interior bounds, solid Robertshaw gas-valve/control colliders, always-visible dangling insulated female spades, interactive drag-to-snap/tucking, wrong-terminal feedback, and `getBayWireAudit()` zero-violation reporting.
- **NFPA 54 Gas-Valve Soap-Check Gate (`packages/schema`, `simEngine.ts`, `pitcoSg14.ts`, `ServiceTabletModal.tsx`, `App.tsx`)**:
  - Added `gasFittingsDisturbed` and `gasLeakSoapChecked` onto `FryerSnapshot` and `pitco_soap_leak_check` into `evaluateSignOffGate()` whenever `gas_valve` is disturbed.
  - Added clickable 3D brass `gas_valve_union` + 14 instanced translucent sky-blue Big Blu soap bubbles (`PITCO_SOAP_BUBBLES_INST`, `0` DC idle / `+1` DC active), Tool `[4] Soap` (`APPLY_SOAP_BUBBLES` w/ `target: 'gas_valve_union'`) gate clearing, and amber NFPA 54 soap-check reminders in HUD, Work Order, and Van Parts.
- **Hot-Side Pocket Reference Card & Upgraded `FRY-03` (`HotSidePocketCardModal.tsx`, `ServiceTabletModal.tsx`, `fryerOnboardingTickets.ts`, `tutorialGuidance.ts`)**:
  - Added shared `PITCO_DIAGNOSTIC_THRESHOLDS` (`@hvac/schema`) as the single source of truth across MNA physics, thermal modeling, the quick-pop bottom-toolbar **`Hot Card`** modal (`HotSidePocketCardModal`), and Tablet **Pocket Card #6** (`550–750 mV` OC, `≥ 325 mV` loaded, `4.0"` NG / `10.0"` LP W.C., `450°F` trip / `< 405°F` reset, live closeout checklist; zero horizontal overflow on desktop `1280×800` and mobile `390×844`).
  - Converted Pitco Tablet → `Van Parts` for all 5 swappable parts to staged physical swaps with live **`Staged in Box`** / **`Pulled`** / **`Installed`** badges (keeping `pilot_orifice` and `clean_spades` direct) and synced `FRY-03` (`[P]` Before Photo → Gas OFF → unplug leads → pull → stage & snap → reconnect → Hi-Limit reset `< 405°F` → relight).

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **12/12** Vitest files, **120/120** tests PASS (`0` failed, `0` skipped; incl. `pitcoPartSwapController.test.ts` 4/4 and expanded `mna.test.ts`, `simEngine.test.ts`, `tutorialGuidance.test.ts`).
- `npm run build`: clean Vite production build (`dist/assets/index-BxHhWWM8.js`, `502.50 kB` gzipped JS, `14.13 kB` gzipped CSS, `264.54 kB` worker).
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS (`0` errors, `0` embedded images).
- `npm run test:e2e`: **25/25** Playwright E2E tests PASS (`4.1m`, incl. updated physical-swap `Test 19` & `Test 20` `FRY-01..03`, `Test 21` flat leak plateau `B_geom=97/B_tex=23 → 98/23`, and new `Test 25` verifying NFPA 54 gas-valve soap-check gate + Hot-Side Pocket Card at `1280×800` & `390×844`, `<= 45` DC, `0` fallbacks, `0` console/deprecation/page/network errors).
- Live Chromium `dist/` visual verification (`1280×800` & `390×844`, `9` screenshots inspected via `read_file`): `25–44 DC`, `0` GLB fallbacks, `0` wire violations, `0` overflow, `0/0/0` console/page/network errors.

## [0.11.8] - 2026-12-30

### Added
- **Work-Order Sign-Off Gate & Readiness Checklist (`#1`, `packages/schema`, `simEngine.ts`, `ServiceTabletModal.tsx`)**:
  - Added `SignOffGate` / `SignOffGateItem` (plus Zod `SignOffGateSchema` / `SignOffGateItemSchema`) onto `SimSnapshot.signOffGate`, and enforced `evaluateSignOffGate()` on both `SUBMIT_DIAGNOSIS` and `COMPLETE_TICKET` across Guided Tutorials (all steps excl. meta sign-off), active faults, and strictly appliance-isolated closeout rules (Carrier AC cover/4 screws/wiring/LOTO/60A disconnect/tools vs. Pitco SG14 door/gas valve/pilot/hi-limit/drain/wiring/tools; Mistake Labs gate strictly on lab steps; Sandbox reports status with `canSignOff: true`).
  - Bound `Complete & Sign Off Work Order` (`data-testid="signoff-submit-btn"`) to `disabled={!snapshot.signOffGate.canSignOff}` alongside a live `Sign-Off Readiness Checklist` (`data-testid="signoff-checklist"`, `✓`/`○`), blocking premature sign-off with `$0` / `0 XP` blocked invoices (`integrityBlocked: true`).
- **Always-Visible Sandbox Environment Bar (`#7`, `packages/schema`, `simEngine.ts`, `ServiceTabletModal.tsx`, `atmosphereController.ts`)**:
  - Added `SandboxEnvironmentPatch` & `SET_SANDBOX_ENVIRONMENT` updating Seed, Season, Time of Day (incl. `dusk_night`), Weather, Layout Preset, and Ambient Temp across both Carrier AC and Pitco SG14 (auto-syncing date label to season, disabling mismatched Yard/Kitchen optgroups, and keeping Pitco indoor lighting isolated from `yardLayout`).
  - Mounted the full Sandbox Environment Bar at the top of `Dispatch / Sandbox` plus a compact quick-bar across all other Tablet tabs while in Sandbox mode.
- **Walk Mode Pointer-Lock Reminder & Fallback Entry (`#2`, `App.tsx`, `fpsController.ts`, `sceneManager.ts`)**:
  - Added a live pointer-lock reminder pill (`Press ESC for menu/camera buttons • Press E for Work Mode`) whenever `controlState.mode === 'walk' && controlState.pointerLocked`, removed the 2.6 m `E` dead zone by falling back to the nearest valid appliance zone (Carrier or Pitco; `service_van` gated to `<= 2.2 m`), and synced `pointerLocked = false` immediately on `exitPointerLockSafe()`.
- **Dispatch Ticket Badges, Compact Coach & Active vs. Pulsing Cam-Rail (`#19b/c/e`, `TutorialCoach.tsx`, `ServiceTabletModal.tsx`, `App.tsx`, `styles.css`)**:
  - Added explicit `OB-01`–`OB-04`, `LAB-01`–`LAB-04`, `FRY-01`–`FRY-03`, and `PITCO-01`–`PITCO-03` pill badges on Dispatch cards, auto-collapsed `WHY THAT WORKED` to a 1-line toggle on step advance with verbatim instruction/callout deduplication, and visually separated `.cam-btn-active` (solid blue fill) from suggested `.cam-btn-pulse` (pulsing cyan ring).

### Fixed
- **Calendar Date ↔ Season & Daily Winter Ambient Sync (`#4`, `packages/sim-career/src/calendar.ts`, `scenarioGenerator.ts`, `careerEngine.ts`, `simEngine.ts`)**:
  - Added single-source-of-truth `seasonFromMonth`, `parseDateIso`, `seasonFromDateIso`, `formatDateIsoLabel`, `defaultDateLabelForSeason`, `seasonFromDateLabel`, and `isDateLabelConsistentWithSeason`, ensuring `Jun 16` never pairs with `Fall` across Career, Daily, Random, and Sandbox calls, and keeping Daily Challenge `ambientTempF` faithful to the daily date's winter/seasonal climate profile (e.g. `Dec 30 • Winter • Golden Hour • 50°F`).
- **Zero `PCFSoftShadowMap` Warnings & Zero-DC Invisible Raycast Proxies (`#5`, `#19a`, `sceneManager.ts`, `graphicsPresets.ts`, `fastenerMount.ts`, `toolBagActor.ts`, `carrierSplitAc.ts`)**:
  - Replaced deprecated `THREE.PCFSoftShadowMap` with `THREE.PCFShadowMap` and tuned `sun.shadow.radius` (`2.75 / 3.5 / 4.0` per tier), eliminating all Three.js deprecation console warnings.
  - Added forgiving invisible seated-screw click proxies (`FASTENER_SCREW_HIT_INST`) and set `material.visible = false` on all 4 invisible raycast-only hitboxes (`screwHitMat`, `holeMat`, `bag_ring` click disc, `haspHitboxMesh`) plus far-exterior LOD culling on `capDomeMesh`/`mountScrewInstMesh`/`terminalInstMesh` (`<= 45` DC even in worst-case dual-instrument `Unit` view).
- **Yard Grounding, Service Van Concrete Driveway & Bag Placement Beacon (`#8`–`#10`, `yardLayout.ts`, `carrierSplitAc.ts`, `toolBagActor.ts`, `tutorialGuidance.ts`, `sceneManager.ts`)**:
  - Expanded `apronFootprint` (`x[-0.96, -0.02], z[0.545, 1.02]`) under the rubber mat/bag/tablet, replaced overlapping GLB edging with flush non-overlapping perimeter rails, added a concrete foundation skirt + return cedar fences (`fence_l` on `open_patio`, `fence_r_wing`/`fence_l_wing` on `side_yard_alley`) + grounded concrete driveway under `service_van` (raised Y `-0.036 → -0.020`, front tire cleanly off grass & clear of `shrub_l0`), all folded into `YardStatic_Matte` (`+0` DC).
  - Demoted `bag_body` from `MACRO_TARGET_KEYS` to direct flap emissive glow (`Tool Bag — Click to Unzip [B]`) and immediately cleared `bag_ring` + green cone beacon on `bagPlaced === true`.
- **Midday Contrast, Anti-Glare Olive 3D Meter LCD, `dusk_night` IBL & `OB-04` Manifold (`#11`–`#12`, `atmosphereController.ts`, `yardLayout.ts`, `carrierSplitAc.ts`, `meterActor.ts`, `manifoldActor.ts`)**:
  - Scoped `Summer • Midday` glare trim (`YardStatic_Matte` `0xe0ddd5`, exposure trim `0.94`) strictly to outdoor summer midday, matte-tuned outer NFPA `WARNING` sticker (`roughness: 0.80`) & LOTO hasp (`0xd97706`, `roughness: 0.52`), upgraded the 3D multimeter LCD to high-contrast anti-glare olive (`#8fa382`, `#111820` ink, `envMapIntensity: 0.08`, `roughness: 0.88`), and scaled `scene.environmentIntensity` by time of day (`0.14` outdoor `dusk_night`, `0.65` `golden_hour`, `1.0` daytime/Pitco) so night calls show authentic twilight contrast with warm porch sconce and crisp bay readability.
  - Routed the `OB-04` yellow center manifold hose downward clear of the glowing `7/8"` suction valve and trimmed/capped the thin chrome hanger rod (`maxLocalY = 0.114`).
- **Pitco SG14 Perimeter Millivolt Wires, Grounded Drain Bracket, Safe Door Hitbox & `Burners` Preset (`#13`, `#15`–`#16`, `verletCable.ts`, `pitcoSg14.ts`, `sceneManager.ts`, `simEngine.ts`)**:
  - Added `VerletCable.setRouteWaypoints()` routing all 6 Pitco millivolt wires neatly along the Robertshaw gas valve perimeter (zero diagonal `X`), seated the red drain-switch arm onto a grounded steel/brass `DrainSwitchBracket`, guarded open `fryer_door` raycasts away from the open bay/drain (`x > -0.17 && z < 0.025`), and exposed `workspace.requireManualDoorOpen` so the `Burners` camera respects manual door-open onboarding on `FRY-01..03`.
- **2D Ladder `BR` Label, `OB-01` Ghost Node Hiding & HUD Polish (`#3`, `#6`, `#14`, `#18`, `#19d`, `LadderSchematic.tsx`, `SettingsModal.tsx`, `tutorialGuidance.ts`, `App.tsx`)**:
  - Changed `OFM S → CAP FAN (5µF)` on `LadderSchematic.tsx` from `PR` to `BR` (`#92400e` brown / `#CC79A7` CVD) and hid the `Ghost Node` footer readout on `OB-01` (kept on `LAB-03`, `sandbox`, and non-onboarding calls).
  - Made Walk Mode hint environment-aware (`kitchen` vs. `yard`), stopped pulsing Tablet `Work Order` on physical `fry_door_opened`, synced Settings `Auto` LOD readout + `P` (`Before Wiring Photo`) keybind + `Close (Esc)` (Main Menu) vs. `Resume (Esc)` (in-game), clamped `.target-micro-label` clear of `.tutorial-coach`, auto-closed `.bag-drawer` on tool select / `focusCam`, and removed duplicate `Stow All` from `.bag-drawer`.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **11/11** Vitest files, **109/109** tests PASS (`0` failed, `0` skipped).
- `npm run validate:assets`: **33/33** Meshopt GLBs PASS (`0` errors).
- `npm run build`: clean Vite production build (`dist/assets/index-BFKejqGT.js`, `490.61 kB` gzipped JS, `13.57 kB` gzipped CSS, `257.86 kB` worker).
- `npm run test:e2e`: **24/24** Playwright E2E tests PASS (`3.9m`, incl. new `Test 24` verifying `#1`, `#3`, `#4`, `#5`, `#7`, `#10`, `#16`, `Test 8 <= 45 DC`, `Test 21` flat leak plateau `B_geom=65/B_tex=21 → 66/21`, `0` fallbacks, `0` console/deprecation/page/network errors).
- Live Chromium `1280×800` visual re-audit on production `apps/web/dist` (`11` screenshots inspected via `read_file`): `16–38 DC`, `0` GLB fallbacks, `0` console errors, `0` `PCFSoftShadowMap` warnings, `0` page errors, `0` failed requests.

## [0.11.7] - 2026-12-29

### Fixed
- **Contactor `COIL B` Canonical Target & Unobstructed Hitboxes (`carrierSplitAc.ts`, `sceneManager.ts`, `tutorialGuidance.ts`, `simEngine.ts`, `App.tsx`)**:
  - Renamed `SOCK_TERM_CON1_COIL_B` primary `nodeId` from `'SEC_C'` to `'COIL_B'` (keeping the `'SEC_C'` alias in `terminalAnchors` / `terminalInstanceMatrices`), enlarged `COIL_A`/`COIL_B` hitboxes (`[0.018, 0.016, 0.016]`) and `L1`/`L2`/`T1`/`T2` hitboxes (`[0.015, 0.016, 0.015]`), and added `resolveContactorTerminal()` raycast fallback in `SceneManager.getHit()`.
  - Removed all `COIL_B → SEC_C` rewrites in `tutorialGuidance.ts`, audited all two-ended wires so coach text and glow always highlight the *unconnected* end (`ws.fromNodeId === null ? spec.fromDefault : ws.toDefault`), and accepted both `COIL_A|COIL_B` and `COIL_A|SEC_C` for `probed_coil` / `translateLiveReading()`.
- **Black Rubber Grommet Routing Across All Exiting Bay Wires & Reverse-Direction Containment (`carrierSplitAc.ts`, `verletCable.ts`)**:
  - Routed `W_CAPC_FANR`, `W_FAN_FANS`, and `W_T1_FANC` cleanly through the **Upper-Left** black rubber grommet `(0.095, 0.54, 0.316)`, `W_Y_HPS` through the **Lower-Right** grommet `(0.330, 0.19, 0.316)`, and `W_HPS_LPS` through the **Lower-Left** grommet `(0.095, 0.19, 0.316)` with `pinAt` anchors (zero bare sheet-metal crossings).
  - Added `bayAtStart` detection in `VerletCable.captureBounds()` so wires originating inside the bay and exiting through a grommet behind the bulkhead (`W_Y_HPS`, `W_HPS_LPS`) clamp and audit only their true bay-side segment (`0 .. grommetPinIndex - 1`), fixing `bayOutOfBoundsCount: 2 → 0`.
  - Added `minZLimit` lateral cylinder push-out safeguard in `resolvePointAgainstWireColliders()` and bounded the `planeZ = 0.312` grommet crossing audit in `getBayWireAudit()` strictly to the electrical bay backplate rectangle (`[0.074..0.381] × [0.138..0.642]`), adding `grommetViolationCount`.

### Added
- **Drag-and-Drop Wire Snapping, Loose-Wire Tucking & Connected Mid-Span Slack Nudge (`verletCable.ts`, `carrierSplitAc.ts`, `sceneManager.ts`)**:
  - Added `beginDrag()`, `updateDrag()`, `commitTuck()`, `nudgeMidSpan()`, and `commitMidSpanNudge()` on `VerletCable` plus `beginWireDrag` / `updateWireDrag` / `endWireDrag` on `carrierSplitAc.ts` and `wireDragPlane` (`z = 0.352`) handling in `SceneManager`.
  - Holding Left-Click on a dangling wire spade pauses `OrbitControls`, drags smoothly inside the bay interior, highlights valid terminals green (`#22c55e`) via the pooled `PartHighlightOverlay` (`+0 DC`) with a clean `'Drop to connect → COIL B'` tooltip (`kind: 'wire_snap'`), snaps on release with click SFX, or leaves the wire loosely tucked with gentle damped settling jiggle if released away from lugs. Dragging a connected wire's mid-span gently nudges its slack bend aside. Click-to-select → click-terminal fallback remains active.
  - Added `getWireDragState()` and `projectWireSpadeToScreen(wireId)` to `window.__SIM_DEBUG__`.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **11/11** Vitest files, **103/103** tests PASS (expanded `verletCable.test.ts` & `tutorialGuidance.test.ts`).
- `npm run build`: clean Vite production build (`dist/assets/index-BkVyEI-r.js`, `485.86 kB` gzipped JS, `13.15 kB` gzipped CSS, `248.27 kB` worker).
- Targeted Playwright E2E (`Test 1, 14, 15, 17, 23`): **5/5 PASS** (`Test 1`: 10.5s, `Test 14`: 9.8s, `Test 15`: 8.8s, `Test 17`: 25.4s, `Test 23`: 17.8s; `Test 23` verifies `COIL_B` highlight, drag-to-tuck, drag-to-snap, `contactor_swapped` advance, and `doorPokeCount === bayOutOfBoundsCount === capPenetrationCount === whipEscapeCount === grommetViolationCount === totalViolations === 0`).
- Live Chromium `1280×800` visual inspection (`verify_v0117.mjs`, `3` screenshots, `0` fallbacks, `0/0` console/page errors): `COIL B` highlight & grommets **`36 DC`** (`doorPoke: 0`, `oob: 0`, `capPen: 0`, `whipEsc: 0`, `grommet: 0`, `total: 0`), drag-to-tuck (`tuckDetached: true`, `total: 0`), drag-to-snap active **`38 DC`** (`snapNodeId: "COIL_B"`, green `#22c55e` highlight & `'Drop to connect → COIL B'` tooltip), and reconnected **`35 DC`** (`contactorSwappedDone: true`, `TUTORIAL COMPLETE 9/9`, `total: 0`).

## [0.11.6] - 2026-12-26

### Fixed
- **Strict Electrical-Bay Wire Containment (`verletCable.ts`, `carrierSplitAc.ts`)**:
  - Tightened `wireBayBounds` strictly inside all 5 bulkheads and at least `6 mm` behind the closed `PANEL_ELEC` inner plane (`[0.084..0.370] × [0.152..0.630] × [0.316..0.377]`), tightened `wireCapCylinder` (`radius: 0.032`) and `wireContactorBox`, and set `WIRE_COLLIDER_MARGIN = 0.0025`.
  - Refactored `resolvePointAgainstWireColliders()` to resolve solids first (redirecting `+Z` pushes laterally around the capacitor/contactor instead of toward the closed door) and always enforce `clampPointToBounds()` **strictly last** (including capped `resolveSegmentMidpoint()`, in-bay upward+lateral reconnect arcs, and render-time clamping inside `rebuildGeometry()`).
  - Fixed `setDynamicEndpoints()` to preserve the exterior chassis/whip/grommet spine (`0..grommetPinIndex`) intact and route only the bay pigtail cleanly with vertical approach stubs into top-mounted capacitor terminals.
  - Hid live `ferruleMesh` while a cable is actively moving/reconnecting (immediately re-merged into `seatedWiresMesh` at `+0 DC` when settled) to keep `Test 14 <= 45 DC`.
- **Disconnect Whip Routing & Conduit Entry (`carrierSplitAc.ts`, `verletCable.ts`)**:
  - Fixed the `preCurve.getPoints(2)` collapse bug (now `Math.max(14, Math.min(28, bestWp * 2))`) and rerouted `whipCurve` cleanly `>= 55 mm` outside the left louvered wall into a batched `90°` liquid-tight knockout connector + hex locknut at the lower-left cabinet corner (`20` dense conductor samples inside the `14 mm` gray conduit).
  - Upgraded `getBayWireAudit()` with point-to-segment perpendicular conduit distance checking across ALL wires (`doorPokeCount`, `bayOutOfBoundsCount`, `capPenetrationCount`, `whipEscapeCount`, `totalViolations`).
- **`OB-03` Capacitor Wire Colors, Labels, Wrong-Terminal Feedback & Tutorial Advance (`packages/catalog/src/appliances/carrierSplitAc.ts`, `packages/sim-electrical/src/condenserCircuit.ts`, `textures.ts`, `carrierSplitAc.ts`, `tutorialGuidance.ts`, `simEngine.ts`, `App.tsx`)**:
  - Unified Carrier OEM capacitor wire colors (`Red → C`, `Black → C`, `Yellow → HERM`, `Brown → FAN`) across catalog, `WIRE_ENDPOINT_SPECS`, boot colors, and UI cues.
  - Added a high-contrast dark-navy `HERM (3) • C (4) • FAN (2)` sidewall header strip on `capSideLabel` and kept `capDomeMesh` visible above the GLB rolled rim (`polygonOffset: true`) for crisp top-down terminal labels.
  - Exported `getWireTargetCue()`, upgraded hover/held tooltips (`Brown (FAN) — click to pick up, then click FAN terminal`), emitted explicit `Wrong terminal:` alerts in `LAND_WIRE` and `TutorialCoach`, added one-click miswired lift-to-hand on `new_installed` terminals, and flushed React state immediately (`forceUiFlushRef.current = true`) on wire/screw/install commands so `cap_swapped → contactor_swapped` advances cleanly with full HUD intact.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **11/11** Vitest files, **102/102** tests PASS (expanded `verletCable.test.ts` & `tutorialGuidance.test.ts`).
- `npm run build`: clean Vite production build (`dist/assets/index-BR5qiOfV.js`, `482.64 kB` gzipped JS, `13.15 kB` gzipped CSS, `248.21 kB` worker).
- Targeted Playwright E2E (`Test 1, 14, 15, 17, 23`): **5/5 PASS** (`0` console/page errors; `Test 14 <= 45 DC`, `Test 23`: `doorPokeCount: 0`, `bayOutOfBoundsCount: 0`, `capPenetrationCount: 0`, `whipEscapeCount: 0`, `totalViolations: 0`, wrong-terminal `"Wrong terminal:"` + lift + reconnect all 4 cap wires advancing `OB-03` cleanly to `contactor_swapped` with intact HUD).
- Live Chromium `1280×800` visual inspection (`verify_v0116.mjs`, `4` screenshots, `0` fallbacks, `0/0` console/page errors): Closed cover **`24 DC`**, Exterior whip **`20 DC`**, Open bay new cap w/ dangling wires **`36 DC`**, All cap wires reconnected **`42 DC`** (`capSwappedDone: true`, `camRail/bottomRow/coach: true`).

## [0.11.5] - 2026-12-26

### Added
- **Physical Non-Clipping Wire Physics, Always-Visible Dangling Spade Connectors & Outward Reconnecting Arcs (`verletCable.ts`, `carrierSplitAc.ts`, `sceneManager.ts`)**:
  - Upgraded `VerletCable` with explicit `WIRE_COLLIDER_MARGIN = 0.004` (`wireRadius + 4 mm`) on cylinder/AABB colliders, exact zero-allocation `resolveSegmentMidpoint()` chord push-out (`2×` delta when one end pinned, full delta when both free), split chassis (3 pts) + bay pigtail (7 pts) sampling, `segLens` (connected/reconnecting) + `detachedSegLens` (realistic slack for unplugged leads), and `buildSpadeTipGeometry()` (~40-tri insulated female quick-connect `spadeTipMesh` visible whenever detached or reconnecting, merged into `seatedWiresMesh` at `+0 DC` when settled).
  - Added `resolveConnectedRestPoints(colliders)` (8 PBD passes, constructor-guarded), upgraded dangling `step(dt, colliders)` (6 PBD passes, gravity `-3.2 * dt²`, subtle outward peel bias `0.00016`, bend stiffness `0.12`, clean sleep settling), and `0.34 s` lifted outward `reconnectAnim` arcs with continuous node + midpoint push-out around the dual-run capacitor and contactor.
  - Added lower-left / lower-right rubber grommet AABB colliders (`wireGrommetLeftBox`, `wireGrommetRightBox`), seated upper-left/top grommet `pinAt` entries flush at `z = 0.316`, widened `resolveClosestWire()` radius to `0.044 m` for detached leads, called `c.setState('seated', 'end', true)` in `resetWorkspaceVisuals()`, and exposed `window.__SIM_DEBUG__.getBayWireAudit()`.
- **Meter "Disconnect Leads" Controls (`App.tsx`, `SchematicModal.tsx`, `styles.css`)**:
  - Added **`Disconnect Leads`** buttons (`data-testid="disconnect-leads-btn"` in the active `.bag-controls` dock when probes are attached, and `data-testid="mini-disconnect-leads-btn"` replacing `Clear Leads` inside `SchematicModal`) that immediately detach both red and black test leads without stowing the meter.
- **Smooth 8-Direction Windows-Style Resizable Pinned Photo (`App.tsx`, `sceneManager.ts`, `styles.css`)**:
  - Replaced fixed-width draggable pinned photo with `pinnedRect` (`280×204` desktop / `196×152` mobile, min `180×136`, max `min(820, w-16) × min(640, h-60)`), 8 invisible grab handles (`n/s/e/w/nw/ne/sw/se`, matching resize cursors, 1.6:1 aspect lock on corners, `setPointerCapture`), viewport clamping on resize/drag, crisp `object-fit: contain`, and `SceneManager.setUiOverlayInteracting()` isolating `OrbitControls` and 3D raycasting (`camDrift = 0`).

### Fixed
- **`OB-03` Photo-Pin Guidance, Premature Checklist, Stale Hints, Coach Overflow & Top Bar Overlap (`onboardingTickets.ts`, `fryerOnboardingTickets.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `ServiceTabletModal.tsx`, `simEngine.ts`, `carrierSplitAc.ts`, `App.tsx`, `styles.css`)**:
  - Added `Photos (N)` dock button (`data-testid="open-photos-btn"`) and updated `OB-03`/`FRY-02` copy + `ServiceTabletModal` `Photos` tab to clearly teach viewing & pinning `[P]` Before Photos (draggable & resizable).
  - Fixed premature `cap_swapped` & `contactor_swapped` checklist completion so the final reconnect step requires `getMissingOrMiswiredNodesForPart(...).length === 0`.
  - Cleared stale `LIVE READING TRANSLATOR` banners on step advance (preserving same-step persistence for `Test 13`), cleared `'HERM wire is still connected'` on `W_HERM_COMPS` detach, cleared `localToast` on step completion, and updated `DETACH_WIRE` toast when the last cap/contactor wire unplugs.
  - Turned `.tutorial-coach` into a flex column with constrained `max-height: min(56vh, calc(100dvh - 156px))` and internally scrolling `.tutorial-body` (resetting `scrollTop = 0` on step change).
  - Shortened both Top Fan panel labels and `.cam-rail` button to `Top Fan` with `white-space: nowrap; flex-shrink: 0;` and clamped `.hover-pill` `top >= 48px` (`0` cam-rail overlaps).

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **11/11** Vitest files, **102/102** tests PASS (expanded `verletCable.test.ts` & `tutorialGuidance.test.ts`).
- `npm run build`: clean Vite production build (`dist/assets/index-DF4-xYdl.js`, `479.00 kB` gzipped JS, `13.15 kB` gzipped CSS, `248.12 kB` worker).
- Targeted Playwright E2E (`Test 1, 13, 14, 15, 17, 23`): **6/6 PASS** (`0` console/page errors), verifying `v0.11.5`, `Disconnect Leads` (Mini-Meter & HUD), 8-way pinned photo resize (`camDrift < 0.01`), `getBayWireAudit()` (`totalViolations === 0`, all detached wires & spade tips visible), `Top Fan` / `Gauges` / `Comp` zero overlap, and `TutorialCoach` clearance below top bar.
- Live Chromium `dist/` inspection (`4` screenshots): Dangling spades & HUD **`39 DC`** (`violations: 0`, `minCap: +0.0087..+0.0268 m`, `overlaps: 0`, `coachTop: 43 >= railBottom: 33`), Mid-reconnect arc **`42 DC`** (`reconnecting: 1`, `violations: 0`), Resized pinned photo **`39 DC`** (`280×204 → 447×279`, `camDrift: 0`), Mobile `390×844` **`28 DC`** (`overflow: false`), **`0` GLB fallbacks**, **`0` console errors**, **`0` page errors**.

## [0.11.4] - 2026-12-26

### Removed
- **3× Magnifying Loupe Removed & Standard Camera Controls Restored (`sceneManager.ts`, `App.tsx`, `styles.css`, `SettingsModal.tsx`, `roadmapData.ts`)**:
  - Completely removed `LoupeState`, `onLoupeChange`, the `256×256` `WebGLRenderTarget` loupe pipeline, Hold-RMB desktop zoom, touch/pen long-press magnify timer, `.loupe-ring` overlay/CSS, `getLoupeState` / `setLoupePreview` debug hooks, and all Magnify references from the Work Mode HUD hint, Settings keybinds, and Roadmap card.
  - Restored `OrbitControls` to standard pre-magnify bindings: **`LEFT: ROTATE`**, **`MIDDLE: ROTATE`**, **`RIGHT: PAN`** (`contextmenu` suppressed), `Scroll` zoom, and `7 px` click-vs-orbit tolerance.

### Added
- **Mandatory `OB-03` 0V Verification & Dual-Leg Capacitor Discharge Step (`packages/schema/src/index.ts`, `simEngine.ts`, `onboardingTickets.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `glossary.ts`, `App.tsx`)**:
  - Added `verify_dead_0v` (`L1 ↔ L2` `0.0 VAC` check after LOTO) and dual-leg `capDischargeLegs` (`hermDischarged`, `fanDischarged`) plus `DISCHARGE_CAPACITOR.leg?: 'herm' | 'fan' | 'all'`.
  - Updated `OB-03` (now 9 steps) so **after** confirming `0 VAC` and **before** isolating/unplugging any wire, `TutorialCoach` displays a persistent **`SAFETY FIRST — WHY DISCHARGE THE CAPACITOR`** card and guides bridging **`C ↔ HERM`**, then **`C ↔ FAN`** with Insulated Driver `[1]` (or Meter `[BLD]`).
  - Blocked `SET_WIRE_STATE` from detaching `W_HERM_COMPS` while `capStoredVolts > 20` on non-Mistake-Lab tickets, and separated `allowDischargeClick` from `allowWireClick` so clicking capacitor terminals with Driver `[1]` discharges first and then cleanly unplugs wires.
- **Solid Wire Collision Physics & Tests (`verletCable.ts`, `verletCable.test.ts`)**:
  - Exported `WireCollider` (`bounds` / `cylinder` / `aabb`) and zero-allocation `resolvePointAgainstWireColliders()`. Added `pinAnchorWorldPos`, `outwardDir`, `detachedSide` (`'start' | 'end'`), stronger gravity (`-2.6 * dt²`), `5` relaxation iterations, and `getWorldPoints()`.
  - Added `apps/web/src/render/verletCable.test.ts` (2/2 PASS) verifying cylinder/AABB/bounds push-out and zero penetration across all 4 detached Carrier capacitor leads.

### Fixed
- **Reversed Carrier Wire Routes, Solid Capacitor Collisions & Bare Spade Sync (`carrierSplitAc.ts`, `sceneManager.ts`)**:
  - Aligned all 7 reversed wire routes (`W_T1_COMPC`, `W_T2_COMPR`, `W_HERM_COMPS`, `W_CAPC_FANR`, `W_FAN_FANS`, `W_T1_FANC`, `W_COIL_C`) to match `WIRE_ENDPOINT_SPECS` `fromDefault → toDefault`, pinned bulkhead grommet entries, and enforced solid collisions against the electrical-bay bounds, dual-run capacitor cylinder (`r = 0.0365 m`), contactor AABB, and fuse holder AABB so detached leads hang cleanly downward and outward outside the capacitor.
  - Gated static spade boots inside `rebuildBatchedWires()` on wire-seated/part-present state so unplugging exposes bare brass spades (`+0 DC`). Exposed `window.__SIM_DEBUG__.getDetachedWirePositions()`.
- **`OB-03` Capacitor Wire Pulling Precision (`carrierSplitAc.ts`, `sceneManager.ts`, `App.tsx`)**:
  - Enlarged `CAP_C` / `CAP_HERM` / `CAP_FAN` hitboxes (`[0.011, 0.020, 0.011]`), kept `terminalInstMesh` visible whenever `bayOpen`, prioritized `terminal` / `mount_screw` hits over broad `part` / `wire_batch` bodies, added `resolveCapTopTerminal()` fallback for top-deck clicks (`y >= 0.508`), cleared hover tooltips on detach, and made clicking seated Carrier wires with power off detach smoothly (`hold: false`) on the first click without entering accidental `heldWireId` mode.

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **11/11** Vitest files, **101/101** tests PASS (`4.80s`).
- `npm run build`: clean Vite production build (`473.14 kB` gzipped JS, `12.78 kB` gzipped CSS, `247.77 kB` worker).
- Targeted Playwright E2E (`Test 1, 3, 4, 14, 15, 17, 22, 23`): **8/8 PASS** (`1.6m`), verifying removed loupe, working Right-Drag pan / Left-Drag orbit / Scroll zoom (`Test 22`), `OB-03` mandatory `verify_dead_0v` → dual-leg discharge, real-click 4-wire capacitor unplug, and mathematical zero-clipping (`Test 23`).
- Live Chromium `dist/` inspection (`4` screenshots): RMB Pan **`33 DC`** (`panDelta: 0.059`, `loupeCount: 0`), `OB-03` Discharge Step **`34 DC`** (`capV: 254.8 V`), Draped Cap Wires **`40 DC`** (`minCapDist: 0.0409 m > 0.0365 m`, all 4 bare brass spades exposed), Mobile `390×844` **`28 DC`** (`overflow: false`), **`0` GLB fallbacks**, **`0` console errors**, **`0` page errors**.

## [0.11.3] - 2026-12-26

### Added
- **Unified Carrier AC Part Swap Controller & Bag-Side Staging (`apps/web/src/render/appliances/carrierPartSwapController.ts`, `carrierSplitAc.ts`, `sceneManager.ts`, `App.tsx`)**:
  - Added grounded **New Part Box** (`[-0.13, 0.008, 0.592]`, `0.165 × 0.032 × 0.092 m`) and visually distinct amber **Old Parts Salvage Mat** (`[-0.33, 0.008, 0.592]`, `0.165 × 0.005 × 0.092 m`) seated strictly inside `bag_drop_zone` beside the placed Tool Bag (merged into one 1-DC `CARRIER_SWAP_TRAYS_MERGED` mesh, `0 DC` idle). Removed legacy electrical-bay staging for `fuse_3a`, `cap_dual`, and `contactor` (retained beside-unit staging strictly for `fan_motor`).
  - Built one shared **Pull → Ghost Socket → Drag-or-Click-Snap** swap controller across all 3 Carrier AC electrical parts (`fuse_3a`, `cap_dual`, `contactor`): animated pull-out arc (`0.55 s`) onto the salvage mat with charred/oxidized/soot-pitted visual differentiation, pulsing emerald Ghost Sockets (`0 DC` seated), Hold Left-Click drag (pausing `OrbitControls`), 2-pass Minkowski AABB collision clamping against the ground (`y >= groundY + halfHeight`) and solid cabinet/bay/wall/cover/bag colliders, magnetic snap-in (`0.20–0.26 s`, `switch_on` SFX), kinematic gravity drop (`g = -9.8`, `24%` micro-bounce) back to the New Part Box on mid-air release, and Click-then-Click fallback with `.part-in-hand-pill`.
  - Added `focusPartSwapView()` (`[0.06, 0.62, 1.88] → [0.04, 0.23, 0.42]`), batch terminal & mount-screw `PartHighlightOverlay` targets, and `window.__SIM_DEBUG__.getPartSwapState` / `focusPartSwapView`.
- **Unit & E2E Coverage (`carrierPartSwapController.test.ts`, `vertical-slice.spec.ts`)**:
  - Added `carrierPartSwapController.test.ts` (3/3 PASS) covering ground/collider clamping, pull-out → Ghost Socket → click-snap, gravity drop, and clean reset.
  - Added **`Test 23 — v0.11.3 Carrier AC Unified Part Swap`** covering box-beside-bag staging, drag collision clamping, gravity drop, socket snap across fuse/cap/contactor, `<= 45 DC`, and clean ticket-switch resets.

### Changed
- **Carrier AC Tutorials (`OB-02`–`OB-04`) (`onboardingTickets.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `glossary.ts`, `ServiceTabletModal.tsx`)**:
  - Unified `resolveCarrierPartSwapGuidance` coaching **Before Wiring Photo (`[P]`) + Wires First → Pull failed part to reveal green Ghost Socket → Grab new part from bag-side box & drag/click into Ghost Socket → Reconnect wires & verify** across `OB-02` (`fuse_3a`) and `OB-03` (split into dedicated `cap_swapped` + `contactor_swapped` + `faults_cleared` steps). Preserved `OB-04`'s refrigerant/Schrader/R-454B curriculum while tightening wording/hints.
  - Updated Van Parts buttons to `Grab New 3A ATC Fuse`, `Grab New 45/5 µF Cap`, and `Grab New C25 Contactor`; added `hold?: boolean` on `DETACH_WIRE` (`packages/schema/src/index.ts`, `simEngine.ts`) and self-loop guard on `LAND_WIRE`.
  - Did **not** modify Pitco SG14 or its tutorials/tests.

### Fixed
- **Detached `VerletCable` Spring Flag Draw-Call Leak (`apps/web/src/render/verletCable.ts`)**:
  - Fixed `setState('detached')` unconditionally calling `impulse(0.018)` (setting `jiggling = true`) while `stepSpring()` early-returned on `this.detachedEnd`, which left settled detached wires permanently unbatched (`+2 DC` per wire). Cleared `jiggling = false` on detach, guarded `impulse()` while detached, and cleared `jiggling` inside `stepSpring()` — reclaiming **`-8 DC`** during capacitor swaps (`46 → 38 DC`) and keeping contactor swaps at **`38 DC`** even with 8 detached wires.
- **Cross-Ticket Stale Snapshot Race (`carrierPartSwapController.ts`, `sceneManager.ts`)**:
  - Caught by `Test 23`: clearing `latestSnapshot = null` in `resetWorkspaceForNewTicket()` and pruning `settledOldSet` / `pullAnims` whenever `state.mountedState === 'original'` guarantees zero salvage-mat or old-part bleed when switching between tickets (e.g., `OB-03 → OB-02`).

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **10/10** Vitest files, **99/99** tests PASS (`4.31s`).
- `npm run build`: clean Vite production build (`471.38 kB` gzipped JS, `13.04 kB` gzipped CSS, `245.50 kB` worker).
- Targeted Carrier AC Playwright E2E (`Test 1, 3, 11, 13, 14, 15, 17, 22, 23`): **9/9 PASS** (`1.8m`, `Test 23` `9.3s`).
- Live Chromium `dist/` inspection (`6` screenshots across `1280×800` & `390×844`): `OB-02` **`41 DC`**, `OB-03` cap swap **`38 DC`**, bag close-up **`33 DC`**, mid-drag cap **`38 DC`**, contactor Ghost Socket **`38 DC`**, mobile `390×844` **`31 DC`** (`overflow: false`), **`0` GLB fallbacks**, **`0` console errors**, **`0` page errors**.

## [0.11.2] - 2026-12-26

### Added
- **Hold Right-Click 3× Magnify (`sceneManager.ts`, `App.tsx`, `SettingsModal.tsx`, `styles.css`)**:
  - Desktop Precision Work Mode now smoothly engages the 3× magnifying loupe on **Hold Right Mouse Button (`button === 2`)**, cancels canvas `contextmenu`, stops active camera lerp on engage (`transitioningCam = false`), and cleanly releases on `pointerup`, `pointercancel`, mouse-release outside canvas, or `window.blur`.
  - Unbound `OrbitControls.mouseButtons.RIGHT` and moved camera panning to **Middle-Click (`MIDDLE: PAN`)** / **`Shift + Left-Drag`**. Preserved mobile/touch long-press magnification (`pointerType === 'touch' | 'pen'`). Updated Work Mode hint pill and `Settings → Controls`.
- **3-Step OB-02 Fuse Swap UX (`carrierSplitAc.ts`, `sceneManager.ts`, `simEngine.ts`, `App.tsx`, `ServiceTabletModal.tsx`, `onboardingTickets.ts`, `tutorialGuidance.ts`)**:
  - Removed the loose 3D replacement fuse staging box beside the control panel and replaced it with a **"Part in Hand"** HUD chip (`.part-in-hand-pill`, `Holding: New 3A Fuse — Click glowing socket to install`).
  - Added an interactive pulsing emerald **Ghost Socket** (`FUSE_3A_GHOST_SOCKET`, `0 DC` while seated / `+1 DC` only while empty) revealed after pulling the blown 3A fuse; clicking the glowing socket snaps the new 3A fuse in with click SFX (`switch_on`) and clears the hover pill immediately.
  - Updated `OB-02` coach instructions, Van Parts label (`Grab New 3A ATC Fuse`), and `tutorialGuidance.test.ts` (5/5 PASS) to match the exact 1-2-3 flow.
- **Visual Roadmap & Features Tab (`apps/web/src/data/roadmapData.ts`, `PatchNotesModal.tsx`, `styles.css`)**:
  - Added a pure React/CSS **`Roadmap & Features`** tab alongside `Patch Notes` displaying a horizontal 5-stage bar (`Prototype` → `Vertical Slice` → `Production` [CURRENT] → `Beta` → `Release`), status counts (`19 Live`, `2 In Progress`, `6 Planned`), and categorized feature cards (`Appliances`, `Physics & Diagnostics`, `Environments & Seasons`, `Career & Progression`, `Polish & Optimization`) with zero horizontal overflow at `1280×800` and `390×844`.

### Fixed
- **Flush `Box3` Yard Fences & Non-Clipping Ground Layers (`yardLayout.ts`, `layoutAudit.test.ts`)**:
  - Replaced hardcoded fence segment spacing with dynamic `THREE.Box3` measurement of `yard_fence_panel.glb` (`buildFenceRunPlacements`) extending runs by `panelDepth` so adjacent segments and 90° corners interlock flush with zero air gaps across `OB-01`–`OB-04` and all 4 procedural yard presets (`+0 DC` inside `YardStatic_Matte`).
  - Eliminated redundant overlapping `Yard_Lawn_Grass`, separated `Pea_Gravel_Bed` (`-0.018`), `Landscape_Edging` (`-0.012`), `Pea_Pebble_*` (`-0.010`), `Concrete_Pad` (`-0.006`), and repositioned `Concrete_Apron` (`-0.002`, footprint `[-1.06..-0.14] × [0.545..1.06]`) onto strictly monotonic elevations (`>= 2 mm` gap), filtered pebble triangles overlapping either slab, and offset shrub `River_Stone_B` slightly (`+4 mm` Y, `+12 mm` Z). Added continuity and ground-layer separation assertions (`layoutAudit.test.ts` 7/7 PASS).

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **9/9** Vitest files, **95/95** tests PASS (`3.05s`).
- `npm run build`: clean Vite production build (`461.82 kB` gzipped JS, `13.04 kB` gzipped CSS, `242.52 kB` worker).
- `npm run validate:assets`: **33/33** GLBs PASS (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **22/22** Playwright E2E tests PASS (Tests 1–21 incl. `Test 21` flat leak plateau `B_geom=75/B_tex=22 → 76/22`, plus new `Test 22` `9.3s` verifying Hold-RMB magnify, OB-02 Ghost Socket swap, `<= 45 DC` / `0` fallbacks, and Roadmap tab overflow check at `1280×800` & `390×844`).
- Live Chromium `dist/` inspection (`0/0` console/page errors, `24 DC` `open_patio`, `37–38 DC` OB-02 bay, `0` GLB fallbacks): verified `Roadmap & Features` at `1280×800` & `390×844`, ground pad/apron/stone seams, OB-02 Ghost Socket + `Part in Hand` chip, Hold-RMB 3× Magnify, and post-snap `23.9 V` installed 3A fuse.

## [0.11.1] - 2026-12-26

### Added
- **Appliance Plugin Registry, Centralized WebGL Disposal & Telemetry (Phase 1)**:
  - Added `ApplianceSchematicType` / `AppliancePluginMeta` (`packages/schema`), `APPLIANCE_PLUGIN_REGISTRY` / `getAppliancePlugin()` (`packages/catalog/src/applianceRegistry.ts`), `WorkerApplianceAdapter` map (`apps/web/src/worker/simEngine.ts`), and `RenderApplianceAdapter` (`apps/web/src/render/appliances/applianceRegistry.ts`).
  - Created `apps/web/src/render/disposal.ts` (`disposeObjectSubtree`) protecting shared `MicroMapSet` / PMREM textures while disposing replaced geometries, materials, and texture maps cleanly across switches.
  - Added `glbFallbackCount` + `glbFallbackReasons` (`ModelRegistry`, `requiredSockets` validation) and `activeAmbientLoops` (`ProceduralAudioEngine.getActiveAmbientLoopCount()`), wired to `window.__SIM_DEBUG__.getStats()`, `getLoadedGlbSummary()` (`totalExpected: 33` including `yardCount`), `getAudioDiagnostics()`, and `DevDebugPanel` `Perf` tab.
  - Exported `hydrateLegacyCareerProfile()` (`packages/sim-career/src/careerEngine.ts`) wired into `careerDb.ts` so pre-`v0.11.0` saves preserve progression/van stock while backfilling calendar, baseline tools, and all 5 Pitco SG14 SKUs.
- **Expanded Automated QA Suites (Phases 2–3)**:
  - Added `simEngine.test.ts` (3), `simEngineStress.test.ts` (4), `tutorialGuidance.test.ts` (4), `layoutAudit.test.ts` (6), `audioTeardown.test.ts` (5), plus expanded `career.test.ts` (18) and `thermo.test.ts` (18) — **9/9 Vitest files, 93/93 tests PASS**.
  - Added **`Test 21`** in `tests/e2e/vertical-slice.spec.ts` verifying warmup-plateau GPU geometry/texture flatness, `drawCalls <= 45`, `glbFallbackCount === 0` (`33/33`), `activeAmbientLoops` (`0` menu, `1` kitchen, `2` yard), and zero console/page/network errors across 5 consecutive Carrier ↔ Pitco switches.

### Fixed
- **Physics, Calendar & Worker Isolation (`packages/sim-career/src/calendar.ts`, `packages/sim-thermo/src/vaporCycle.ts`, `apps/web/src/worker/simEngine.ts`)**:
  - Fixed leap-year `Feb 29, 2028` season misclassification (`seasonFromMonth()` + optional `year` param).
  - Closed symmetric cross-appliance wire/node/command isolation gaps (`SET_WIRE_STATE`, `DETACH_WIRE`, `SELECT_WIRE`, `LAND_WIRE`) and added `NaN` input guards on `SET_AMBIENT`, `SET_ENVIRONMENT`, `SET_ELEVATION`, `SET_FRYER_TSTAT_TEMP`, and `stepVaporCycle`.
- **Tutorials, 2D Ladder & Responsive HUD (`PitcoLadderSchematic.tsx`, `SchematicModal.tsx`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `ServiceTabletModal.tsx`, `App.tsx`, `styles.css`)**:
  - Added pulsing 2D probe target rings & Oil temp badge to `PitcoLadderSchematic` / `SchematicModal`.
  - Fixed `resolveTargetCamPreset('gas_valve')`, `gas_valve` micro-label, Pitco `control_bay` camera preset mapping, `OB-04` soap callout, all 8 Pitco fault-to-tablet mappings, Hi-Limit Replace double-pulsing, `@media (max-width: 1120px)` compact calendar pill, and mobile pinned photo top clearance (`y = 124`).
- **Layout Sightlines, Walk Bounds, Highlight Anchors & Audio Teardown (`yardLayout.ts`, `fpsController.ts`, `sceneManager.ts`, `pitcoSg14.ts`, `synthEngine.ts`)**:
  - Repositioned `right_breezeway_shrubs` `shrub_step_2` to `[1.46, SHRUB_Y, 3.04]` clear of `gauges` & `valves` camera sightlines.
  - Added `WalkBounds` + `FpsController.clampToBounds()` preventing Walk Mode out-of-bounds spawns across all Yard & Kitchen presets.
  - Fixed Pitco macro beacon resolution via `getActiveAdapter()`, `bag_tool_meter` above-tool label anchor ordering, and missing `PitcoSg14Rig.getBeaconWorldPos` keys (`bag_ring`, `bag_body`, `tablet`, `gas_supply_valve`, `drain_handle`, `gas_valve`).
  - Refactored `ProceduralAudioEngine` ambient loop lifecycle with explicit `.stop()` / `.disconnect()` teardown (`0` menu, `2` suburban yard, `3` rooftop/workshop, `1` kitchen).
- **E2E Suite Hygiene (`tests/e2e/vertical-slice.spec.ts`)**:
  - Updated stale pre-Phase-1 `totalLoaded`/`totalExpected` expectations (`21/28 → 26/33` in Tests 1, 8, 9, 16; `28/28 → 33/33` in Test 19) and `APP_VERSION` checks (`0.11.0 → 0.11.1`).

### Verified
- `npm run typecheck`: **6/6** workspaces PASS (`0` errors).
- `npm test`: **9/9** files, **93/93** Vitest tests PASS (`3.02s`).
- `npm run build`: clean Vite production build (`455.58 kB` gzipped main JS, `12.24 kB` gzipped CSS, `242.07 kB` worker).
- `npm run validate:assets`: **33/33** GLBs PASS (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **21/21** Playwright E2E tests PASS (`3.4m`):
  - **`Test 21` Warmup-Plateau Leak Table** (`B_geom=75, B_tex=22`):
    - Main Menu (unlocked): `11 geom | 10 tex | 9 DC | 0 fallbacks | 0 loops | 0 GLBs`
    - Warmup Yard (`midday`): `49 geom | 20 tex | 26 DC | 0 fallbacks | 2 loops | 26 GLBs`
    - Warmup Baseline Kitchen (`dusk_night`): `75 geom | 22 tex | 10 DC | 0 fallbacks | 1 loop | 33 GLBs`
    - Stop 1 Yard (`golden_hour`): `76 geom | 22 tex | 27 DC | 0 fallbacks | 2 loops | 33 GLBs`
    - Stop 2 Kitchen (`morning`): `76 geom | 22 tex | 10 DC | 0 fallbacks | 1 loop | 33 GLBs`
    - Stop 3 Yard (`dusk_night`): `76 geom | 22 tex | 25 DC | 0 fallbacks | 2 loops | 33 GLBs`
    - Stop 4 Kitchen (`midday`): `76 geom | 22 tex | 10 DC | 0 fallbacks | 1 loop | 33 GLBs`
    - Stop 5 Yard (`midday`): `76 geom | 22 tex | 26 DC | 0 fallbacks | 2 loops | 33 GLBs`
    - Return to Main Menu: `76 geom | 22 tex | 9 DC | 0 fallbacks | 0 loops | 33 GLBs`
- Live Chromium visual QA on built `dist/` (**`0/0/0`** console/page/network errors, `mobileOverflow: false`): `side_yard_alley dusk_night: 24 DC`, `open_patio golden_hour: 25 DC`, `tight_diner_corner Kitchen: 14 DC`, `OB-01 1280×800: 25 DC` / `390×844: 18 DC`, `FRY-01 1280×800: 15 DC` / `390×844: 10 DC`, `right_breezeway_shrubs gauges: 26 DC` (clear sightline confirmed).

## [0.11.0] - 2026-12-26

### Added
- **Procedural Environments, Modular Outdoor Yard Kit, Calendar Seasons & Time-of-Day Atmosphere**:
  - **Shared Environment & Calendar Contracts (`packages/schema`)**: Added `Season`, `TimeOfDay`, `WeatherMood`, `EnvironmentSeedSource`, `YardLayoutPreset`, `KitchenLayoutPreset`, `EnvironmentLayoutPreset`, `ClimateSeasonRange`, `ClimateRegionProfile`, `CareerCalendarState`, `ScenarioEnvironmentConfig`, optional `calendar` on `CareerProfile`, optional `environment` on `JobTicket` & `SimSnapshot`, `SET_ENVIRONMENT` `SimCommand`, and Zod mirror schemas.
  - **5 Blender-Authored Modular Outdoor Yard `.glb` Assets (`apps/web/public/models/yard/*`, `modelRegistry.ts`)**: Authored `yard_house_wall.glb` (`13.6 KB`, `484` tris, `2 SOCK_*`), `yard_house_accents.glb` (`22.4 KB`, `916` tris, independently emissive `PORCH_SCONCE_LAMP`), `yard_fence_panel.glb` (`10.9 KB`, `344` tris), `yard_ground_pad.glb` (`14.5 KB`, `336` tris, `2 SOCK_*`), and `yard_shrub_cluster.glb` (`16.6 KB`, `406` tris) — **`78.0 KB`**, **`2,486` tris**, bringing the validated asset suite to **33/33 GLBs** (`0` Khronos errors, `0` embedded images).
  - **4 Outdoor Yard & 3 Commercial Kitchen Layout Presets (`yardLayout.ts`, `kitchenLayout.ts`)**: Added `YARD_LAYOUT_SPECS` (`open_patio`, `side_yard_alley`, `left_corner_alcove`, `right_breezeway_shrubs`) and `KITCHEN_LAYOUT_SPECS` (`wide_chain_cookline`, `tight_diner_corner`, `cluttered_prep_alcove`) with geometric clearance validators (`validateLayoutClearance`, `validateKitchenLayoutClearance` — **0 violations** across all 7 presets), **2-DC** daytime static batching (`YardStatic_Matte` + `YardFoliage_Matte` with lawn skirt folded in; `KitchenStatic_Matte` + `KitchenStatic_Metal`), zero-leak dynamic disposal across consecutive switches, and layout-aware walk bounds.
  - **Live Career Calendar, Climate Profiles & Atmosphere Engine (`climateProfiles.ts`, `calendar.ts`, `scenarioGenerator.ts`, `oilVatModel.ts`, `atmosphereController.ts`, `synthEngine.ts`, `simEngine.ts`)**: Added regional seasonal climate bands (`us_temperate_baseline`, `us_az_southwest`, `us_mn_upper_midwest`, `us_fl_subtropical`), leap-year-safe Career Calendar (`Jun 15` start, advances `+1` day per completed career call, persisted/hydrated in IndexedDB), Mulberry32 deterministic `generateScenarioEnvironment()` (`TUTORIAL_FIXED_ENVIRONMENTS` locking `OB-01..04`, `FRY-01..03`, `LAB-01..04`), kitchen ambient coupling (`74–104°F`) in `stepOilVat`, `AtmosphereController` driving sky/fog/sun/hemi/exposure + seasonal foliage/lawn tinting + `dusk_night` twilight (`#0b1526`) & glowing `PORCH_SCONCE_LAMP` + electrical-bay fill light, weather-coupled wind & evening cricket audio, and responsive **Calendar / Atmosphere HUD Pill** in `.hud-top-right`.
  - **Full Hot-Side Fryer Guided Tutorial Suite (`FRY-01`–`FRY-03`), Training Track Selector & Sandbox Environment Controls (`fryerOnboardingTickets.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `glossary.ts`, `ServiceTabletModal.tsx`, `App.tsx`)**: Authored `FRY-01` (Hot-Side Safety, Pilot & OC vs. Load mV), `FRY-02` (2D Millivolt Ladder, Series Drops, Hypothesis Check & Photo Swap), and `FRY-03` (Weak Thermopile, Runaway `450°F` Hi-Limit & Safe Relight) with sequential `Next Tutorial: FRY-02 →` / `FRY-03 →` handoffs, Training Track Selector (`Cold-Side: AC` vs. `Hot-Side: Fryer`), Pitco glossary & Tablet button highlights, and Sandbox Environment Controls (Seed + Reroll, Season, Time of Day, Layout Preset, Ambient Temp).
  - **Expanded Unit & Real-Click E2E Coverage (`career.test.ts`, `thermo.test.ts`, `catalog.test.ts`, `vertical-slice.spec.ts`)**: Added 12-call calendar rollover & seasonal consistency tests, 32-seed Yard/Kitchen determinism & bounds stress tests, 30-seed Carrier + Pitco zero-`NaN` ambient coupling tests, strict quiz-to-ticket alignment across all 7 tutorials (`OB-01..04` + `FRY-01..03`) (**66/66 Vitest**), and **`Test 20`** covering clearance volume bounds, real-click `FRY-01 → FRY-02 → FRY-03`, Training Track Selector, and memory-flat Sandbox preset/season/time-of-day cycling (**20/20 Playwright E2E**).

### Fixed
- **Adversarial QC Catches Resolved Before Ship (`yardLayout.ts`, `atmosphereController.ts`, `ServiceTabletModal.tsx`, `glossary.ts`, `TutorialCoach.tsx`)**:
  - Fixed `PORCH_SCONCE_LAMP` quantized `Box3` scaling bug in `yardLayout.ts` (`applyMatrix4(worldMat)` before `getSize`, eliminating the 18× glowing wall slab during `golden_hour` and `dusk_night`).
  - Calibrated `dusk_night` exterior contrast (`#0b1526` sky, `sunIntensity: 0.22`, `hemiIntensity: 0.26`, `exposureMult: 0.84`, damped PMREM reflections) while keeping warm sconce & electrical-bay fill sharp and readable.
  - Raised `fallbackLawnMesh` / baked lawn skirt flush to `yard_ground_pad.glb` (`LAWN_Y = -0.0265`, `#5a823c`) and consolidated `YardLayout` down to **2 DC daytime / 3 DC dusk** (`-2 DC` win fixing `Test 8` & `Test 14` `46 → <= 44 DC`).
  - Fixed `ServiceTabletModal.tsx` `updateSandboxEnv` rapid-click stale-closure overwrite via synchronous `pendingEnvRef` + optimistic state, fixed `Guided Steps (7/5)` counter to filter strictly against `snapshot.ticket.onboardingSteps`, and updated `getTermsForStep(checkKey, isPitco)` so Pitco tickets show hot-side glossary terms.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (`0` errors).
- `npm test`: **4/4** suites, **66/66** Vitest tests passed.
- `npm run build`: clean Vite production build (`448.49 kB` gzipped main JS, `12.23 kB` gzipped CSS, `206.36 kB` worker).
- `npm run validate:assets`: **33/33** GLB assets passed (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **20/20** Playwright E2E tests passed (zero Carrier, Open-Top Bag, Occlusion, Safety, or Pitco regressions).
- Live Chromium visual QA on `dist/` (**`0 / 0 / 0`** console / page / failed requests, `mobileOverflow: false`, `0` clearance violations across all 4 Yard & 3 Kitchen presets): `open_patio summer: 25 DC`, `side_yard_alley fall: 24 DC`, `left_corner_alcove winter dusk_night: 35 DC` (`36 DC` open bay close-up), `FRY-02 tight_diner_corner + 2D ladder: 30 DC`, `sandbox_env_controls: 26 DC`, `mobile 390×844 HUD: 18 DC`.

## [0.10.0] - 2026-12-26

### Added
- **Unit #2 — Pitco SG14 Standing-Pilot Commercial Gas Fryer & Modular Commercial Kitchen Kit**:
  - **Shared Multi-Appliance Schema & Registry (`packages/schema`, `apps/web/src/render/modelRegistry.ts`)**: Locked `ApplianceKind`, `PITCO_SG14_APPLIANCE_ID`, `getApplianceKind()`, 9 `PITCO_TERMINAL_IDS` (`TP`, `TH_TP`, `TH`, `HL_1`, `HL_2`, `TSTAT_1`, `TSTAT_2`, `DRAIN_1`, `DRAIN_2`), 6 `PITCO_PART_IDS`, `FryerSnapshot`/`FryerSurfaceTemps`, 8 Pitco `SimCommand` variants, Zod mirror schemas, `7` new `SHARED_MODEL_URLS` keys, `PITCO_SOCKETS`, and `PITCO_ANIMATED_NODES`.
  - **7 Blender-Authored Meshopt `.glb` Assets (`apps/web/public/models/pitco/*`, `kitchen/*`)**: Authored `pitco_sg14_shell.glb` (`67.4 KB`, `4,392` tris, `6 SOCK_PART_*`), `pitco_sg14_parts.glb` (`43.9 KB`, `2,468` tris, `9 SOCK_TERM_*`), `kitchen_floor_tile.glb` (`15.4 KB`, `1,092` tris), `kitchen_wall_backsplash.glb` (`9.0 KB`, `244` tris), `kitchen_hood_type1.glb` (`21.8 KB`, `1,140` tris), `kitchen_gas_drop.glb` (`14.3 KB`, `808` tris, flush Dormont coupler at `(0, 0.300, -0.910)`), and `kitchen_prop_prep_table.glb` (`19.2 KB`, `1,044` tris) — bringing the validated asset suite to **28/28 GLBs** (`0` Khronos errors, `0` embedded images).
  - **9-Node DC Millivolt MNA Solver & 45 lb Oil Vat Thermal Model (`packages/sim-electrical/src/pitcoCircuit.ts`, `packages/sim-thermo/src/oilVatModel.ts`, `apps/web/src/worker/simEngine.ts`)**: Full `ω = 0` MNA solver reproducing healthy `720 mV` Voc / `~594 mV` unloaded / `330.8 mV` loaded `TP↔TH_TP` / `290.2 mV` `TH↔TH_TP` pull-in, weak thermopile pilot-hold & `< 200 mV` load collapse, clogged pilot (`280 mV`), corroded spades (`> 100 mV` HL/TSTAT drops), open switches, failed `2.0 Ω` main coil, non-fuse-blowing `LIVE mV` Ω guard + `2.2 Ω` isolated coil check, `±5°F` operating thermostat cycling, `> 375°F` smoking oil runaway → `450°F PP10084` Hi-Limit trip requiring `< 405°F` cooldown reset, FLIR surface temps, NFPA 54 soap-bubble union testing, and isolated multi-appliance worker routing.
  - **Pitco Catalog, Faults, Dispatch, Van Stock & `hot_side_mv` Quizzes (`packages/catalog`, `packages/sim-career`)**: Added `PITCO_SG14_DEF`, all 8 non-spoiler `PITCO_SG14_FAULTS`, `PITCO_SANDBOX_TICKET`, `PITCO_DISPATCH_TICKETS` (`PITCO-01`–`PITCO-03`), `generateSeededPitcoTicket()`, 5 Pitco van stock SKUs, and 6 new `hot_side_mv` quiz items (**30 total** in `QUIZ_BANK`), passing strict `verifyZeroLockoutInvariant` across all 20 faults.
  - **3D Kitchen Environment, Pitco Rig, 2D Millivolt Ladder, `mV DC` Meter & Fryer Audio (`kitchenLayout.ts`, `pitcoSg14.ts`, `meterActor.ts`, `sceneManager.ts`, `PitcoLadderSchematic.tsx`, `ServiceTabletModal.tsx`, `MainMenu.tsx`, `synthEngine.ts`, `App.tsx`)**: Added 2-DC batched modular kitchen cookline (`KitchenStatic_Matte`/`Metal`), 1-DC instanced Pitco terminals (`PitcoTerminals_Inst`) + solid-door raycast occlusion & interior culling, 6 GLB-anchored millivolt `VerletCable` wires, pilot/burner flames, oil ripple & smoke FX, `VDC_2000MV` (`mV DC`) rotary dial detent, ANSI/NEMA 2D Millivolt Ladder with quick probe pairs, Main Menu `Pitco SG14 Fryer` launch button, Pitco Tablet Work Order/Van Parts/Pocket Card/Dispatch tabs, and fryer SFX + continuous hood/burner/sizzle audio.
  - **Expanded Unit & Playwright E2E Suite (`mna.test.ts`, `thermo.test.ts`, `catalog.test.ts`, `vertical-slice.spec.ts`)**: Added Pitco unit coverage across all 8 faults + zero-NaN torture tests (**58/58 Vitest**) and **`Test 19`** verifying Main Menu Pitco launch, 28/28 GLB loading, closed `FRYER_DOOR` raycast occlusion, real-click door open, 2D/3D `mV DC` probing, safe gas-off thermopile repair, healthy firing & closeout, and clean zero-regression Carrier 24SCA536 switchback (**19/19 Playwright E2E**).

### Fixed
- **Live Visual QA Catches Resolved Before Ship (`kitchenLayout.ts`, `pitcoSg14.ts`, `meterActor.ts`, `sceneManager.ts`)**:
  - Reduced Pitco draw calls from `52–55 DC` down to **`10–36 DC`** via 2-DC static kitchen batching, 1-DC instanced terminal pins, and closed-door interior culling.
  - Fixed quantized-GLB pivot offsets on `FRYER_DOOR` (`-130°` wide-open left hinge), `DRAIN_HANDLE`, `GAS_KNOB`, and `TSTAT_DIAL` so opening the door cleanly exposes the full control bay.
  - Fixed `MeterActor.rebuildLeads()` Carrier AABB wrapping (`z < -0.05`) on Pitco so red/black leads route cleanly forward into the open fryer bay, re-anchored all 6 Pitco `VerletCable` leads onto live GLB `SOCK_TERM_*` positions, added left/right kitchen enclosure walls + indoor `#28303b` backdrop, and routed `projectTargetToScreen()` through `pitcoRig` on Pitco.
  - Stabilized `Test 17` OB-04 `Stow All [X]` → `Sign Off` handoff wait.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **58/58** Vitest tests passed (`1.12 s`).
- `npm run build`: clean Vite production build (`2.95 s`, `432.48 kB` gzipped main JS, `11.83 kB` gzipped CSS, `195.30 kB` worker).
- `npm run validate:assets`: **28/28** GLB assets passed (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **19/19** Playwright E2E tests passed (`2.9 m`, incl. `Test 19` in `7.4 s`).
- Live Chromium visual QA (`verify_v010.mjs` & `audit_v010.mjs` on `dist/`, **`0 / 0 / 0`** console / page / failed requests, `0` Web Audio warnings, `mobileOverflow: false`): `menu: 9 DC`, `kitchenWalk: 10 DC`, `pitcoBagClosed: 13 DC`, `carrierBagClosedPreset: 25 DC`, `carrierBagClosedOverhead: 18 DC`, `carrierBagOpen: 27 DC`, `openControlBay: 36 DC`, `millivoltLadder: 36 DC`, `mobile390Carrier: 18 DC`, `mobile390Pitco: 10–35 DC`, `carrierRegression: 24 DC`; 8-switch WebGL leak check (`OB-01 → OB-03 → PITCO-01 → OB-02 → PITCO-02 → OB-01 → PITCO-01 → OB-03`) plateaued flat at `93` geometries / `23` textures (`0` unbounded growth); all 5 Settings tabs `608 / 608 px` (`overflow: false`).

## [0.9.23] - 2026-12-26

### Added
- **Permanent Open-Top Tool Bag Visibility Invariant & Telemetry (`toolBagActor.ts`, `sceneManager.ts`)**: Kept all 4 stowed pocket tools (`driver_manual_5_16`, `meter_klein_mm325`, `manifold_yj_42004`, `leak_big_blu`) permanently visible inside the open-top bag interior whenever `bagPlaced === true` (whether `bagOpen` is `false` or `true`, seated strictly behind `z <= 0.055`), hiding an individual tool ONLY when equipped or deployed and restoring it on `Stow All [X]`. Added lazy-cached 1-DC `BagStowedTools_Merged` batcher when closed (`-3 DC`) and exposed `window.__SIM_DEBUG__.getBagToolsVisibility()` (`{ bagPlaced, bagOpen, tools: Array<{ id, visible, clickable }> }`).
- **Extracted Headless `SimEngine` & Expanded Physics/Career Torture Suite (`simEngine.ts`, `sim.worker.ts`, `mna.test.ts`, `thermo.test.ts`, `career.test.ts`, `catalog.test.ts`)**: Extracted pure headless `createSimEngine()` from `sim.worker.ts` (preserving identical worker protocol) and expanded Vitest coverage from 36 to **49 deterministic unit/torture tests** covering all 12 faults, all 8 removed-part MNA subsets, `STAGE_*` isolation, miswiring permutations, stalled-fan → HPS cutout cascade, 34 oz undercharge SH/SC + frost, physical swap closeout gates, and strict `OB-01`–`OB-04` quiz relevance.
- **Expanded Real-Click Playwright E2E Suite (`tests/e2e/vertical-slice.spec.ts`, `Test 16`–`Test 18`)**: Added `Test 16` (Open-Top Tool Bag Visibility Invariant via `getBagToolsVisibility()` across closed, open, individually equipped/deployed, and `Stow All [X]` states), `Test 17` (full real-click career chain `OB-01 → OB-02 → OB-03 [Photo + physical staging swaps] → OB-04`), and `Test 18` (Daily Call clean-slate reset, 3-strike safety game over + `Retry Job`, and 2-click `Reset All Progress`), plus updated version assertions to `'0.9.23'`.

### Fixed
- **3D Render, Flap Alignment, Occlusion & WebGL Hygiene (`toolBagActor.ts`, `sceneManager.ts`, `carrierSplitAc.ts`, `manifoldActor.ts`)**:
  - Shifted `veto_tool_bag.glb` `BAG_FLAP` mount to `(0, 0.095, 0.003)` on `flapPivot` so the closed flap sits flush on the base pan (never underground, zero tool clipping) and folds cleanly onto the work mat when opened; kept closed-bag tool clicks falling back to `{ kind: 'tool_bag' }` via `sawClosedBagTool`.
  - Distance-culled `capSideDecalMesh` at `camDist >= 2.0 m` (`-1 DC`), preserving `<= 45 DC` even in worst-case `Unit` views with both Meter & Manifold deployed.
  - Gated `SOCK_TERM_DISC_LOAD_L1`/`L2` probing on `ws.disconnectDoorOpen` instead of `ws.elecPanelRemoved`; registered `stagingGroup` once inside `raycastPool`; cleared staging state in `resetWorkspaceVisuals()`; reused `ManifoldActor.staticBodyMesh` across refrigerant switches, disposed `digitalBodyMesh.geometry`, and aligned SM482V digital handwheel Y offset (`-0.088`).
- **MNA, Thermodynamics & Worker Edge Cases (`condenserCircuit.ts`, `vaporCycle.ts`, `antoinePt.ts`, `simEngine.ts`)**:
  - Fixed critical bug where `ac_open_contactor_coil` still pulled the contactor in (added `!params.contactorCoilOpen` guard); preserved true MNA-solved `branchCurrents` when wires are miswired; calibrated 34 oz undercharge SH (`~27.1°F`) and SC (`~2.1°F`) slopes; updated `R-454B` label in `antoinePt.ts` to `CGA 164 / CGA 166`.
  - Fixed fan motor wire-for-wire staging (`REMOVE_MOUNTED_PART` checks both wire ends; `LAND_WIRE` blocks phantom self-loops), counted stranded `STAGE_*` wires in closeout `detachedWireCount`, cleared cascaded LRA overload on replacing `ac_open_cap_bulged`, prevented `capStoredVolts` recharging when cap is removed, and froze job mutations after Strike 3 (`safetyGameOver === true`).
- **Tutorials, Rapid-Click Races, Mobile `390×844` CSS & Web Audio (`JobCompleteModal.tsx`, `TutorialCoach.tsx`, `tutorialGuidance.ts`, `App.tsx`, `styles.css`, `audio/**`)**:
  - Fixed broken `Fast-Forward »` cleanup (`animCleanupRef` → `useRef`), fixed `TutorialCoach` Hooks ordering & `answeredHypIds` replay reset, and corrected glow/dock targets across `OB-03`, `OB-04`, and `LAB-01`–`LAB-04`.
  - Fixed rapid 2D Schematic probe click dropping `redNode` (`probeStateRef` + `forceUiFlushRef`) and Stow All `[X]` in-flight snapshot re-deploy race (`stowGuardUntilRef`) in `App.tsx`.
  - Fixed mobile `390×844` `DEV` pill (`bottom: 142px`), `.held-wire-pill` (`bottom: 180px`), `Settings → Audio` slider wrapping, and duplicate `@keyframes linePopIn` override in `styles.css`.
  - Added tab-suspend scheduler catch-up guards, `AudioParam` monotonicity clamps, `vinylTimerId` / `gustOsc` / `masterGain.disconnect()` teardown cleanup, and `text/html` SPA fallback guards across `terrariaMusic.ts`, `flightSimMusic.ts`, `gothHouseMusic.ts`, `synthEngine.ts`, and `audioLoader.ts`.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **49/49** Vitest unit & torture tests passed (`1.05 s`).
- `npm run build`: clean Vite production build (`2.58 s`, `395.85 kB` gzipped main JS, `11.83 kB` gzipped CSS, `108.27 kB` worker).
- `npm run validate:assets`: **21/21** GLB assets passed (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **18/18** Playwright E2E tests passed on `v0.9.23` (**19/19** passed on `v0.10.0`).
- Live Chromium visual QA (`verify_v0923.mjs`, **`0 / 0 / 0`** console / page / failed requests): `menu: 9 DC`, `walk: 26 DC`, `bagClosedPreset: 24 DC`, `bagClosedOverhead: 21 DC`, `bagOpen: 27 DC`, `ob03ElecBay: 34 DC`, `ob03Schematic: 39 DC`, `mobileHud: 35 DC`, `mobileCloseout: 20 DC`; all 5 Settings tabs `608 / 608 px` (`overflow: false`), `mobileOverflow: { hud: false, closeout: false }`.

## [0.9.22] - 2026-12-25

### Added
- **Upbeat Terraria-Style `Adventure` Main Menu Theme (`apps/web/src/audio/terrariaMusic.ts`, `careerDb.ts`, `MainMenu.tsx`, `SettingsModal.tsx`)**: Added a generative **124 BPM G-Major / C-Lydian** melodic adventure cue (`Gmaj7 → Dadd9 → Em7 → Cmaj9` / `Cmaj9 → G/B → Am7 → D7sus4/D`) featuring warm marimba/square-triangle lead, bouncy syncopated bassline, sparkling L/R arpeggios, light acoustic shaker/kick groove, and bright room reverb as the new default Main Menu soundtrack. Preserved `Horizon (Ambient)` and `Goth House (Lo-Fi)` live-selectable in `Settings → Audio`.
- **Zero-404 Drop-In Audio Override Loader (`apps/web/public/audio/overrides.json`, `apps/web/src/audio/audioLoader.ts`, `synthEngine.ts`)**: Added `AudioOverrideLoader` and `FileMusicTrack` allowing custom `.ogg`/`.mp3` clips in `public/audio/sfx/` and `public/audio/music/` to replace any cue or menu theme via `overrides.json` with zero 404 requests when unpopulated (`overridesLoaded: 0` diagnostic in `AudioDiagnostics`).
- **Upgraded Organic Procedural SFX (`synthEngine.ts`)**: Added `'cash_register'` (mechanical drawer slide + inharmonic brass register bell strike + coin shimmer), `'xp_tick'` / `playXpTick(progress01)` (rising pentatonic harp plucks with harmonic shimmer), richer coin-clink `'reward_tick'`, warm major-9th `'level_up'` chord bloom, and upgraded `'safety_shock'` (60/120/180 Hz arc snap + 3-formant vocal `"Ouch!"` w/ breath & `"ch"` tail + organic chest-resonance heartbeat + 5 paired inhale/exhale heavy-breathing swells tapering with the 10-second vignette).
- **Choreographed Stage 1 Payout & XP Pacing (`JobCompleteModal.tsx`, `App.tsx`, `styles.css`)**: Choreographed `Work Order Complete` (`350 ms` card entrance → staggered payout row pop-ins `420 ms` apart with floating `+$` badges & coin ticks → `1.35 s` rolling total cash counter locking in with brass **Cash Register "Cha-Ching!"** & glow pulse → `1.55 s` rising Career XP bar fill with harp ticks & **`RANK UP!`** overflow burst). Added **`Fast-Forward »`** button and click-to-skip body while keeping `Continue to Debrief Quiz →` always enabled.
- **Reworked Real-World Onboarding Tutorials (`onboardingTickets.ts`, `schema/index.ts`, `sim.worker.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`, `glossary.ts`, `App.tsx`)**: Added `MARK_PHOTO_TAKEN` command & pulsing `Photo [P]` dock button (`requiredDockTool === 'photo'`) wired to `OB-03`'s new **Before Wiring Photo (`wiring_photo_snapped`)** step prior to pulling wires for hands-on capacitor/contactor swaps; tightened `OB-01` (safety/LOTO/Live-Dead-Live), `OB-02` (`Pull Out Meter [2]` inside 2D ladder + 3A fuse staging), and `OB-04` (PT Chart Dew/Bubble reading + liquid-only R-454B charging).
- **Playwright E2E `Test 15` (`tests/e2e/vertical-slice.spec.ts`)**: Verifies default `Adventure • On` menu music, 3-theme Settings selector, `overridesLoaded === 0` with zero 404s, `OB-03` pulsing `Photo [P]` completion, active Stage 1 choreography + `Fast-Forward »`, and Stage 2 Debrief Quiz handoff.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **36/36** unit tests passed (`1.01 s`).
- `npm run build`: clean Vite production build (`2.57 s`, `392.83 kB` gzipped main JS, `11.74 kB` gzipped CSS, `106.55 kB` worker).
- `npm run test:e2e`: **15/15** Playwright E2E tests passed (`2.2 m`).
- Live visual QA (`verify_v0922.mjs`, **`0 / 0 / 0`** console / page / failed requests): `menu: 8 DC`, `ob03: 41 DC`, `mobile: 19 DC`, `mobileOverflow: false`, `loadedCount: 14/14`, `overridesLoaded: 0`, `stageMid: { animStage: 'cash', revealedRows: '4' }`. Archived 5 screenshots (`v0922_*.png`).

## [0.9.21] - 2026-12-25

### Added
- **Session Wiring Camera & Pinned Reference Photo (`sceneManager.ts`, `ServiceTabletModal.tsx`, `App.tsx`, `synthEngine.ts`, `styles.css`)**: Added `SceneManager.captureViewportSnapshot()` (synchronous render + offscreen `800×500` JPEG capture), `Photo [P]` dock button + `[P]` hotkey + `camera_shutter` cue + shutter flash, Tablet **`Photos`** tab (session-only memory cleared automatically on new ticket/reset/menu return, thumbnail grid with timestamps, click-to-zoom lightbox, delete), and a draggable, collapsible **`Pin Reference`** overlay (`.pinned-photo-card`, defaulting top-right clear of `TutorialCoach`).
- **Hands-On Physical Part Replacement & Live MNA Rewiring (`schema`, `condenserCircuit.ts`, `sim.worker.ts`, `verletCable.ts`, `carrierSplitAc.ts`, `toolBag.ts`, `tutorialGuidance.ts`)**: Replaced instant electrical swaps for **`fuse_3a`**, **`cap_dual`**, **`contactor`**, and **`fan_motor`** with a **3D Staging Holder** (`stagingMesh`, `0` DC idle / `+1` DC when staged) + `STAGE_PART`, `DETACH_WIRE`, `SELECT_WIRE`, `LAND_WIRE`, `TOGGLE_MOUNT_SCREW`, `REMOVE_MOUNTED_PART`, and `INSTALL_STAGED_PART`. Added `WIRE_ENDPOINT_SPECS` + dynamic `fromNodeId`/`toNodeId` stamping + isolated `STAGE_*` nodes inside the Complex MNA solver so both **wire-for-wire staging** and **strip-and-swap** work physically — and landing wires wrong (e.g., swapping `HERM`/`FAN` or landing `W_T1_CAPC` on `T1`) causes real MNA LRA stall & fan failure with closeout integrity checks (`uninstalledParts`, `componentScrewsMissing`, `detachedWireCount`, `miswiredCount`).
- **3-Strike Electrical & Capacitor Safety System (`sim.worker.ts`, `synthEngine.ts`, `App.tsx`, `styles.css`)**: Added bare-hand `checkBareHandSafety()` guards across wire pulling/landing, component mounting screws, and part removal when `disconnectClosed === true` (`240V`) or `capStoredVolts > 20 V`. Strikes 1 & 2 trigger `safety_shock` SFX (arc crackle, 60/120 Hz buzz, dual-formant vocal `"Ouch!"`, 10-second decelerating heartbeat + 4 fading heavy-breathing swells), camera micro-impulse, 10-second pulsing red radial vignette, and `SAFETY STRIKE 1/3`–`2/3` banners. Strike 3 triggers `safety_gameover` audio and **`SAFETY INCIDENT — JOB TERMINATED`** modal with **`Retry Job`** & **`Main Menu`**.
- **Smart 2D Ladder Mini-Meter Toggle (`SchematicModal.tsx`, `App.tsx`, `styles.css`)**: Displays the full live Mini-Meter immediately when the multimeter is deployed, or a clean stowed card with **`Pull Out Meter [2]`** when still in the tool bag (also bound to `[2]` inside `SchematicModal`) so players can pull it out without leaving the schematic.
- **MNA & Playwright Tests (`mna.test.ts`, `vertical-slice.spec.ts`)**: Added 3 new MNA tests (`HERM`/`FAN` swap stall, `W_T1_CAPC → T1` stall, removed contactor zero-`NaN` check) and E2E **`Test 14`** covering session photos + ticket clear, smart Mini-Meter toggle, physical cap swap + miswiring detection + `<= 45 DC`, and 3-strike shock → `Retry Job`.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **36/36** unit tests passed (`1.41 s`).
- `npm run build`: clean Vite production build (`2.54 s`, `387.47 kB` gzipped main JS, `11.44 kB` gzipped CSS, `105.78 kB` worker).
- `npm run test:e2e`: **14/14** Playwright E2E tests passed (`Test 1`–`Test 12`, `Test 14` on full run; `Test 13` updated to click `Pull Out Meter [2]` and passed; `Test 14` re-passed after staging/pin-position polish).
- Live visual QA (`verify_v0921.mjs`, **`0 / 0 / 0`** console / page / network errors): `schematic: 34 DC`, `staging: 38 DC`, `mobile: 32 DC`, `mobileNoOverflow: true`. Archived 6 screenshots (`v0921_*.png`).

## [0.9.20] - 2026-12-25

### Added
- **Shared `translateLiveReading()` & `getTabletTutorialTarget()` (`tutorialGuidance.ts`)**: Exported `translateLiveReading(snap)` for reuse across both `TutorialCoach` and `SchematicModal`, plus `TabletTargetTab`, `TabletTargetAction`, `TabletTutorialTarget`, and `getTabletTutorialTarget(snap)` mapping `fuse_replaced`, `core_replaced`, `faults_cleared` (all 12 `SPLIT_AC_FAULTS` IDs → exact `Van Parts` repair button), `disc_off_loto`, `lab_disc_off`, `returned_to_service`, and all-steps-done closeout to the exact Tablet tab and button.
- **Tablet Tutorial Highlighting & Persistent Top-Left Coach (`App.tsx`, `ServiceTabletModal.tsx`, `styles.css`)**: Kept `TutorialCoach` mounted, visible, and interactive (`312 px`, `z-index: 115`, `.coach-modal-open`) alongside centered `ServiceTabletModal` (`min(880px, 100%)`, `padding-left: 340px`) on desktop (`≥ 960 px`), with zero overlap (`coachRight: 322`, `tabletLeft: 360`, `centerX: 800`). Highlighted the active required tab (when inactive) and exact action button(s) using `.tablet-tut-target`, `data-tut-target="true"`, `--glow-color` / `--glow-bright` pulse ring, and a compact **`Click Here`** pill (stacked cleanly inside `.tablet-body button.tablet-tut-target` so it never overflows button borders on desktop or `390×844` mobile).
- **Playwright E2E `Test 13` (`tests/e2e/vertical-slice.spec.ts`)**: Verifies persistent explanations (`> 3.2 s` after clearing leads + manual `Got It`) on both `TutorialCoach` and `SchematicModal`, persistent `OB-02` Hypothesis Check feedback (`> 3.2 s` + `Got It / Next →`), side-by-side non-overlapping `TutorialCoach` + `ServiceTabletModal`, `Van Parts` tab → `Swap 3A ATC Fuse` highlight progression, and `390×844` mobile zero horizontal overflow.

### Fixed
- **Disappearing Explanations & Hypothesis Feedback (`TutorialCoach.tsx`, `SchematicModal.tsx`)**: Removed the `1250 ms` `setTimeout` auto-dismiss on Split-the-System Hypothesis Checks (choices disable once correct; player advances via **`Got It / Next →`**), pinned the latest live reading explanation and completed step `why` reason in `TutorialCoach` (`.tutorial-translator`, even when `allDone`) and `SchematicModal` (`.sch-explain-banner`) until manual **`Got It`** dismiss.
- **Rapid `Escape` & `F9` Stale-Closure Races (`App.tsx`)**: Added synchronous `modalStateRef` for `Escape`/`L` handling and changed the settings effect to call `saveBootSettings(settingsRef.current)` so rapid `L → Escape` and `F9` debug toggles never hit stale closures or overwrite newer `localStorage` writes.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **33/33** unit tests passed (`1.09 s`).
- `npm run build`: clean Vite production build (`2.48 s`, `378.91 kB` gzipped main JS, `10.44 kB` gzipped CSS, `88.34 kB` worker).
- `npm run test:e2e`: **13/13** Playwright E2E tests passed (`Test 1`–`Test 10`, `Test 12` passed on full run; `Test 11` & `Test 13` passed after `modalStateRef`/`settingsRef` fix; `Test 13` re-passed after `CLICK HERE` pill CSS wrap polish).
- Live visual QA (`verify_v0920.mjs`, **`0 / 0 / 0`** console / page / network errors): `schExplainStillVisible: true`, `hypStillVisible: true`, `coachVisible: true`, `coachRight: 322 <= tabletLeft: 360`, `tabletCenterX: 800`, `mobileOverflow: false`, draw calls `33–38 DC` (`<= 45` budget). Archived 5 screenshots (`v0920_*.png`).

## [0.9.19] - 2026-12-25

### Fixed
- **Centered Desktop `SchematicModal` Layout (`styles.css`, `TutorialCoach.tsx`, `App.tsx`)**: Replaced `justify-content: flex-end` on `.modal-backdrop.schematic-backdrop.with-coach` with centered flexbox positioning using a tight `18 px` gutter (`padding-left: 340px` beside the `312 px` coach card at `left: 10px`). Added `onMinimizedChange` callback to `TutorialCoach` synced with `App.tsx` so collapsing the coach (or playing without guided onboarding) dead-centers `SchematicModal` across the full viewport.
- **Balanced Footprint & SVG Ladder Height Cap (`styles.css`)**: Sized desktop `SchematicModal` to `min(1040px, 100%)` with `max-height: min(820px, calc(100vh - 96px))`, `264 px` Mini-Meter column at `≥ 1280 px`, and `.schematic-ladder-pane svg { max-height: min(62vh, 520px); width: 100%; height: auto; }` so 100% of the ANSI/NEMA ladder and `Probe Ghost Trap` footer stay visible with zero inner scrolling across `1280×800` and `1920×1080` while preserving `390×844` mobile layout.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **33/33** unit tests passed.
- `npm run build`: clean Vite build (`2.48 s`, `376.86 kB` gzipped main JS, `9.91 kB` gzipped CSS).
- `npm run test:e2e`: **12/12** Playwright E2E tests passed (extended `Test 11` checking `1280×800` open, `1920×1080` open centered at `1120 px`, `1920×1080` collapsed dead-centered at `960 px`, and `390×844` mobile zero overflow).
- Live visual QA (`verify_v0919.mjs`, **`0 / 0 / 0`** errors, `32–34 DC`): `1280_OPEN` `centerX: 800`, `1280_CLOSED` `centerX: 640`, `1920_OPEN` `centerX: 1120` (`280 px` right margin), `1920_CLOSED` `centerX: 960`, `MOBILE_390` `overflow: false`. Archived 5 screenshots (`v0919_*.png`).

## [0.9.18] - 2026-12-25

### Added
- **Dedicated `Stow All [X]` Dock Button, Hotkey & Pack-Up Guidance (`App.tsx`, `SettingsModal.tsx`, `onboardingTickets.ts`, `tutorialGuidance.ts`, `TutorialCoach.tsx`)**: Added an amber **`Stow All [X]`** button directly on the main bottom Tool Dock whenever any tool, probe, clamp, or hose is out (pulsing during pack-up), bound the **`X`** hotkey, merged `B / 1–4 / X` into `Settings → Controls & Camera` Keybind Reference, allowed clicking an open tool bag or `[BAG]` while holding a tool to stow immediately with a toast, and updated `OB-01`–`OB-04` and `TutorialCoach` pack-up micro-steps to spell out stowing (`Stow All [X]`), zipping up the bag (`[B]`), and signing off (`[T]`).
- **Two-Stage Animated `JobCompleteModal` (`JobCompleteModal.tsx`, `styles.css`, `synthEngine.ts`)**: Separated job closeout into **Stage 1 — Work Order Complete** (`.stage-rewards`: smooth entrance, rolling `$0 → Total` payout counter, staggered `+$` floating pop-up badges, soft rising `reward_tick` chimes, glowing Career XP bar, `RANK UP!` banner, **zero quiz questions**) and **Stage 2 — Post-Call Debrief Quiz** (`.stage-quiz`: cross-fade transition, progress pips, green checkmark / red shake feedback, citation badges, and Debrief Score Summary banner).
- **Direct `Next Tutorial` / `Next Career Call` Button (`App.tsx`, `JobCompleteModal.tsx`)**: Right after answering the final debrief quiz question (or on Stage 1 when a ticket has no debrief quiz), displays a primary **`Next Tutorial: OB-XX →`**, **`Next Lab: LAB-XX →`**, or **`Next Career Call →`** button that launches the next call directly with a full clean-slate workspace reset without bouncing to the Main Menu (secondary `Main Menu` button remains beside it).
- **Playwright E2E `Test 12` (`tests/e2e/vertical-slice.spec.ts`)**: Verifies clicking `Stow All [X]` and pressing `X` completely unmounts `MeterActor`/`ManifoldActor` and clears probes, confirms Stage 1 hides quiz choices until clicking `Continue to Debrief Quiz →`, completes all 3 debrief questions, verifies the score summary + `Next Tutorial: OB-02 →` button, and clicks directly into a clean-slate `OB-02` (`bagPlaced === false`, `meterVisible === false`, `<= 45` DC).

### Fixed
- **`Stow All` Leaving 3D Multimeter & Probes Behind (`sim.worker.ts`, `sceneManager.ts`, `toolBagActor.ts`, `App.tsx`)**: Updated `STOW_TOOL` to clear `activeToolId`, `redNode`, `blackNode`, `clampedWireId`, `leftInUnitToolIds`, and manifold suction/liquid/recovery/vacuum state; added `SceneManager.stowAllTools()` calling `meterActor.reset()` and `manifoldActor.reset()`; passed live `{ meter, manifold }` deploy flags into `ToolBagActor.update()` so pocket meshes hide while mounted and visibly return inside the bag when stowed; and expanded `SUBMIT_DIAGNOSIS` `toolsLeftInUnit` to catch lingering probes or hoses.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **33/33** unit tests passed (`1.02 s`).
- `npm run build`: clean Vite production build (`2.48 s`, `376.46 kB` gzipped main JS, `9.81 kB` gzipped CSS, `88.34 kB` worker).
- `npm run test:e2e`: **12/12** Playwright E2E tests passed (`1.6 m`, `v0.9.18` badge verified).
- Live visual QA (`verify_v0918.mjs`, **`0 / 0 / 0`** console / page / network errors): `STOW_DOCK_DC: 27` (`43 FPS`), `POST_STOW` confirmed `meterVisible: false, manifoldVisible: false`, `OB02_HANDOFF` **`24 DC`** clean reset, mobile `390×844` Stage 1 & Stage 2 zero horizontal overflow. Archived 6 screenshots (`v0918_*.png`).

## [0.9.17] - 2026-12-25

### Added
- **Optional `Fading Scaffolds (OB-02–04)` Toggle (`careerDb.ts`, `SettingsModal.tsx`, `TutorialCoach.tsx`)**: Added `fadingScaffolds: boolean` (default `false`, `localStorage` key `hvac_fade_scaffolds`) inside `Settings → Tutorial & Display` so automatic 3D part glow, micro-labels, and micro-steps remain active across all onboarding (`OB-01`–`OB-04`) and Mistake Lab (`LAB-01`–`LAB-04`) tickets whenever `Guided ON` is enabled.
- **Full Career Reset & Factory Reset (`careerDb.ts`, `SettingsModal.tsx`, `DevDebugPanel.tsx`, `App.tsx`)**: Added `resetCareerDatabase()` (clears IndexedDB `fieldcraft_hvacr_db` and reseeds fresh Day 1 / Level 1 / `$250` / `OB-01`) and `clearAllBootSettings()` (removes all `hvac_*` `localStorage` keys and restores default `BootSettings`), wired to inline 2-click confirmed **`Reset All Progress (Start Over)`** buttons in both `Settings → Save & Data` and `DevDebugPanel → QA`, plus **`Full Factory Reset (Progress + Settings)`** in `Settings → Save & Data`. Exposed `getCareerProfile()` on `window.__SIM_DEBUG__`.
- **Collapsible Schematic Objective Strip (`SchematicModal.tsx`, `styles.css`)**: Added a compact `−`/`+` toggle on `.schematic-objective-strip` (expanded by default) so narrow mobile users can reclaim extra vertical room for the 2D ladder and Mini-Meter.
- **Playwright E2E `Test 11` (`tests/e2e/vertical-slice.spec.ts`)**: Verifies `OB-02` Step 1 open-bag glowing `5/16"` nut driver + live Settings color change, desktop side-by-side non-overlapping `TutorialCoach` + `SchematicModal` (`+14 px` gap) & mobile zero-overflow strip, clean Debug Mode ON/OFF persistence (`×`, `F9`, Settings), and 2-click confirmed `Reset All Progress (Start Over)` across reload.

### Fixed
- **GLB Tutorial Glow Bindings (`toolBagActor.ts`, `carrierSplitAc.ts`, `sceneManager.ts`, `App.tsx`)**: Extended open-bag tool visibility range (`bagNear <= 3.8 m` when open), collected all `MeshStandardMaterial`s on pocket tools and applied immediate live `emissive` updates inside `updateSettings()`, added pooled `PartHighlightOverlay` box shell for the merged `disc_hasp` padlock loop, added `dual_run_cap_45_5` aluminum top lid into `glbCapMats`, raised `elec_cover` emissive pulse to `0.72×`, and exposed `directEmissiveActive`, `directEmissiveIntensity`, and `toolGlowVisible` on `window.__SIM_DEBUG__.getHighlightState()`.
- **Persistent Top-Left Guided Tutorial in Schematic Mode (`App.tsx`, `SchematicModal.tsx`, `styles.css`)**: Kept `TutorialCoach` mounted, visible, and interactive (`z-index: 115`, `width: 312px`) alongside `SchematicModal` on desktop (`≥ 960 px`, `padding-left: 336px`) with zero overlap, while hiding it on mobile (`< 960 px`) in favor of the compact Objective Strip.
- **Clean Debug Mode ON/OFF Persistence (`careerDb.ts`, `App.tsx`)**: Changed `loadBootSettings()` to honor explicit `hvac_dev` (`'0'` / `'1'`) over `?debug=1` once toggled off, and updated `F9` / `Ctrl+Shift+D` to call `updateSettings()` so toggling OFF via `×`, `F9`, or Settings persists cleanly across reloads.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **33/33** unit tests passed (`961 ms`).
- `npm run build`: clean Vite production build (`2.48 s`, `373.82 kB` gzipped main JS, `9.25 kB` gzipped CSS, `87.53 kB` worker).
- `npm run test:e2e`: **11/11** Playwright E2E tests passed (`1.5 m`, `v0.9.17` badge verified).
- Live visual QA (`verify_v0917.mjs`, **`0 / 0 / 0`** console / page / network errors): `bagOpenGlow` **`24 DC`** (`toolGlowVisible: true`, `directEmissiveIntensity: 0.261`), `schematicWithCoach` **`32 DC`** (`coach.right = 322 <= schematic.left = 336`), `mobileSchematic` **`18 DC`** (zero horizontal overflow), Settings `Tutorial & Display` and `Save & Data` tabs **`608 / 608 px`** (zero vertical scroll). Archived 6 screenshots (`v0917_*.png`).

## [0.9.16] - 2026-12-25

### Added
- **Verbatim 11-Class Field Reference Bible (`docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md`)**: Extracted `HVACR_Diagnostic_Cues_and_2026_Standards.docx.docx` verbatim (`158,064` chars, `184` paragraphs, `12` tables — all 11 equipment classes, 78 failure modes, complete 2026 U.S. Code Appendix, Regulatory Cross-Reference Summary Matrix, and Works Cited; superscript citations formatted cleanly as `[N]`). Registered as the single source of truth in `AGENTS.md`, `README.md`, and `docs/ADDING_CONTENT_GUIDE.md` (Playbooks A, B, and D).
- **Contactor Chatter Audio Cue (`synthEngine.ts`, `App.tsx`)**: Added synthesized 60 Hz mechanical buzz cue `'contactor_chatter'` triggered cleanly when `contactorChattering` transitions on while the disconnect is closed.
- **2026 EPA Section 608 / ESCO 10th Ed. Quiz Item (`quizBank.ts`)**: Added `q-epa-608-2026` (`track: 'epa608_type2'`, `40 CFR 82.156 / ESCO 10th Ed. (Aug 2026)`) covering Type II high-pressure `< 200 lb` (`0 in. Hg`) recovery and the Aug 28, 2026 test bank retiring the 2018 exam by Jan 1, 2027 (24 total quiz items).
- **FLIR & Exemption Unit Tests (`packages/sim-thermo/test/thermo.test.ts`)**: Added tests asserting `exempt_res_lc` returns `coveredBySubpartC: false` at `20 lb` R-454B (`40 CFR 84.106(a)(3)(ii)`), and verifying pitted `1.8 Ω` contactor (`contactorL1F > 180°F`), stalled fan (`fanMotorF > 180°F`), and `compOverloadTripped` dome (`compressorShellF > 165°F`).

### Fixed
- **FLIR Surface Calibration & Inverted Drier Tint (`vaporCycle.ts`, `sim.worker.ts`, `carrierSplitAc.ts`)**: Added optional `compOverloadTripped` input to `stepVaporCycle`; calibrated pitted-contactor lug heating (`pitHeatF` multiplier `4.4`), stalled fan end-bell (`+96°F`), and thermal-overload dome (`+84°F`); fixed inverted FLIR drier tinting (`st.drierOutF - snap.thermo.drierDeltaTF * 1.4, 55, 130`) so restricted filter driers render visibly cold on Ironbow.
- **Carrier 24SCA536 Faults, `OB-04` & Pocket Cards Alignment (`splitAcFaults.ts`, `onboardingTickets.ts`, `ServiceTabletModal.tsx`)**: Aligned Class 1 Rows 1–6 homeowner complaints, FLIR cues, cut-out-never-unsweat drier rule, and `150–375 psig` Carrier R-454B N₂ pressure test limit; corrected `OB-04` cylinder valve spec to `CGA 164 / CGA 166` LH + resettable relief valve; updated Pocket Card #1 (`> 1.5 VAC` condemn), Card #4 (A2L LH liquid-only + cut-out drier), and Card #5 (`NFPA 70E 2024/2027 Art. 120.6(7)` at each work point + `OSHA 1910.147(e)` closeout).
- **2026 U.S. Code Audit Across `QUIZ_BANK` (`quizBank.ts`)**: Updated `q-ldl-1`, `q-loto-1`, `q-a2l-1` (`CGA 164 / CGA 166`), `q-a2l-2` (`25% LFL +0%/-1%`, `≤30 s`, `≤15 s`, `≥5 min` UL / `≥10 min` Carrier, `RCL 3.1 lb/1,000 ft³`), `q-epa-1` (`40 CFR 84.106(a)(3)(ii)` residential/light-commercial exemption), `q-epa-3` (`40 CFR 84.106(j)` first CY 2026 report due March 1, 2027), `q-r290-1` (`304 g`/`494 g`, `89 FR 50410`, `40 CFR 82.154(a)(1)`), and `q-drier-1` (cut out, never unsweat).

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **33/33** unit tests passed (including new `exempt_res_lc` and Class 1 FLIR calibration tests).
- `npm run build`: clean Vite production build (`2.47 s`, `371.14 kB` gzipped main JS, `9.01 kB` gzipped CSS, `87.53 kB` worker).
- `npm run test:e2e`: **10/10** Playwright E2E tests passed (`1.4 m`, `v0.9.16` badge verified, zero console/page errors).

## [0.9.15] - 2026-12-25

### Added
- **Clean-Slate Workspace Reset Between Tickets (`App.tsx`, `sceneManager.ts`, `toolBagActor.ts`, `meterActor.ts`, `manifoldActor.ts`, `carrierSplitAc.ts`, `TutorialCoach.tsx`)**: Loading a new ticket (Tutorial → Daily Call, Career, Sandbox, or Mistake Lab) resets bag placement/open state, equipped tool, 3D multimeter/manifold visibility, probes/hoses, screws/panels, visual modes, and overlays cleanly. Added `ticketLoadSeq` (`resetSeq`) so reloading the same ticket re-arms `TutorialCoach` highlights immediately. Exposed `getToolDeployState()` and `getDebriefQuestions()` on `window.__SIM_DEBUG__`.
- **Full-Screen 5-Tab No-Scroll Settings Modal (`SettingsModal.tsx`, `styles.css`)**: Expanded to `min(1140px, 90vw) × min(680px, 86vh)` desktop (`96vw × 94vh` mobile) with sidebar tabs (`Audio`, `Graphics & LOD`, `Controls & Camera`, `Tutorial & Display`, `Save & Data`) laid out in 2-column grids — **zero vertical scrollbars across all 5 tabs at `1280×800`** (`scrollHeight: 608 === clientHeight: 608`). Aligned inline `On`/`Mute` toggles cleanly beside sliders.
- **Dopamine Job Complete & Animated Quiz UI (`JobCompleteModal.tsx`, `ServiceTabletModal.tsx`, `synthEngine.ts`, `styles.css`)**: Built a spacious closeout screen with rolling `$0 → Total` payout counter (`performance.now()` rAF), staggered line-item pop-ins, animated Career XP progress bar + `LEVEL UP!` banner, and embedded animated post-call debrief Quiz (progress pips, green glow + checkmark, red shake, authoritative citation badges). Extended animated quiz feedback to `ServiceTabletModal` → `Shop & Quiz`. Added `overload_click`, `job_complete`, `level_up`, `quiz_correct`, and `quiz_wrong` synthesized cues.
- **OSHA 1910.147 Return-to-Service Closeout & Realistic Complaints (`packages/schema`, `toolBag.ts`, `careerEngine.ts`, `sim.worker.ts`, `onboardingTickets.ts`, `splitAcFaults.ts`, `tutorialGuidance.ts`)**: Added optional `lotoStillInstalled`, `disconnectClosed`, `disconnectDoorClosed` to `WorkmanshipManifest`; blocked Apprentice closeout until LOTO padlock is removed, 60A disconnect is ON, box door is closed, and active tools are stowed (Journeyman/Master applies `$45`/tool deduction without leaking tools to next job). Added Step 8 (`returned_to_service`) to `OB-01` and rewrote all `OB-01`–`OB-04` and 12 fault symptoms as realistic homeowner complaints without spoiling the faulty part.
- **Interactive Wire Physics, Authentic Fault Cues & Unrestricted Zoom (`verletCable.ts`, `meterActor.ts`, `carrierSplitAc.ts`, `sceneManager.ts`)**: Added pre-allocated damped spring buffers (`k = 175`, `c = 10.5`) to `VerletCable` + persistent `wire_batch` raycast mesh (`resolveClosestWire` / `nudgeWire` on hover & click, `+0` idle DC); world-space non-clipping meter lead routing wrapping around the front-left Carrier cabinet corner with 2-pass AABB push-out when probing `DL1`/`DL2`; `OrbitControls` `minDistance = 0.05`, `maxDistance = 30.0`, `camera.near = 0.015`, `far = 90`, `jobsiteFog(14, 48)`; stalled fan motor hum (`fanWobble` gated by closed contactor/disconnect) + head-pressure-modulated compressor pitch + suction-line frost ice crust (`frostThicknessMm > 0.25`).
- **Strict Post-Call Quiz Relevance & 2026 Code Audit (`fsrs.ts`, `quizBank.ts`, `onboardingTickets.ts`, `ServiceTabletModal.tsx`)**: Added `linkedConceptIds` on `JobTicket` (`OB-01`–`OB-04`) and updated `selectPostJobQuizItems()` to return strictly matching concepts when `>= count` exist. Audited `QUIZ_BANK` & Pocket Card #3 against 2026 standards (CGA 164 `<50 lb` / CGA 670 `>50 lb` A2L LH reverse threads, R-290 `304 g`/`494 g` SNAP Rule 26 ceilings, `±5%` rated cap tolerance / `> ±6%` condemn), and added `q-loto-1`, `q-workmanship-1`, and `q-fan-cap-1` (23 total quiz items).

### Fixed
- **Tool Bag Micro-Label Placement & Flap Seal Sync (`toolBagActor.ts`, `App.tsx`, `styles.css`)**: Added `getToolLabelAnchorWorldPos()` returning top-center bounding point (`max.y + 0.024`) with `anchorMode: 'above'` (`z-index: 48`, `pointer-events: none`) so `5/16" Driver — Grab` renders cleanly above the tool handle without covering neighboring tools or hiding behind `TutorialCoach`. Synced tool visibility smoothly to physical flap seal (`bagOpen ? openProgress >= 0.08 : openProgress >= 0.22`).
- **Mobile `JobCompleteModal` Horizontal Clipping (`styles.css`)**: Added `min-width: 0`, `overflow-x: hidden`, `white-space: normal`, and `overflow-wrap: break-word` across `.job-complete-grid`, `.job-payout-col`, `.job-quiz-col`, `.quiz-hero-card`, and `.quiz-choice-btn` so `390×844` mobile displays every payout line, XP bar, pip, citation, and wrapped choice cleanly inside the card border.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **31/31** unit tests passed (including new Return-to-Service block, OB-01 quiz concept strict filtering, and catalog `>= 3` linked quiz item invariants).
- `npm run build`: clean Vite production build (`2.43 s`, `369.14 kB` gzipped main JS, `9.01 kB` gzipped CSS, `86.64 kB` worker).
- `npm run validate:assets`: **21/21 PASS** (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **10/10** Playwright E2E tests passed (`1.4 m`, including `Test 10` clean Daily Call reset after OB-01 meter deploy, Return-to-Service closeout block & success, OB-01 quiz filtering, `ac_open_fan_cap` stalled fan + head pressure surge, zero-scroll Settings tabs at `1280×800`, and `<= 45` DC).
- Live visual & budget QA (`verify_v0915.mjs`, **`0 / 0 / 0`** console / page / network errors on desktop `1280×800` & mobile `390×844`): `bagOpen` **`25 DC`**, `leadsUnitView` **`37 DC`**, `dailyCleanReset` **`25 DC`**, all 5 Settings tabs **`608 / 608 px`** (`overflow: false`), `ob01QuizConcepts: ["live_dead_live", "loto_safety", "workmanship_bag"]`, clean Daily Call reset verified; 8 screenshots archived (`v0915_*.png`).

## [0.9.14] - 2026-12-25

### Added
- **Mandatory OEM Reference Rule (`AGENTS.md`, `.agents/skills/blender-gltf-pipeline/SKILL.md`)**: Requires verifying real-world OEM product data, installation/service manuals, and exploded parts diagrams before modeling any future appliance, component, or tool (cabinet seams, corner posts, louver guards, service valve cutouts, and control-box bulkheads).
- **Direct Open-Bag Tool Glow & Dock Pulse (`toolBagActor.ts`, `tutorialGuidance.ts`, `App.tsx`, `styles.css`)**: Added per-tool emissive glow (`bag_tool_driver`, `bag_tool_meter`, `bag_tool_manifold`, `bag_tool_soap`), `Box3`-centered `getToolWorldPos()` micro-label projection, `requiredDockTool` on `ActiveObjectiveInfo`, and `.dock-btn-pulse` border highlight on the matching bottom dock & open-bag drawer button.
- **Solid-Mesh Raycast Occlusion & Authoritative Enclosure Guards (`sceneManager.ts`, `sim.worker.ts`)**: Added `occluderMeshes` + `raycastPool` (`firstSolidDist` blocking clicks/hovers behind walls, louvers, corner posts, closed `PANEL_ELEC`, closed `DISC_DOOR`, and closed tool bag), `isHitAllowedByEnclosureState()`, worker guards on `TOGGLE_DISCONNECT`, `TOGGLE_LOTO`, and `SET_WIRE_STATE`, and `probeRaycastAtScreen()` on `window.__SIM_DEBUG__`.
- **Playwright E2E `Test 9` (`tests/e2e/vertical-slice.spec.ts`)**: Full real-click walkthrough testing cabinet wall/cover occlusion, bag-ring click → closed bag hiding tools → unzip → glowing `5/16"` driver real-click equip → 4× screw removal → direct `PANEL_ELEC` glow (no macro beacon) & removal → closed `DISC_DOOR` → open → `DISC_HANDLE` pull → red LOTO padlock → cover & 4× screw-hole reinstall.

### Fixed
- **Sealed WeatherArmor™ Carrier 24SCA536 Cabinet (`carrier_24sca536_shell.blend`/`.glb`, `carrierSplitAc.ts`)**: Rebuilt `CABINET_SHELL` in Blender (`57.0 KB`, `3,332` tris, `21 SOCK_*` preserved) with 4 full-height stamped steel corner posts (`62 × 62 mm`), flush wraparound louvered panels sealing the front-right gap, tight lower-right service-valve cutout (`z ∈ [-0.365, -0.188], y ∈ [0.098, 0.218]`), enclosed internal electrical-bay sheet-metal bulkhead, and removed a duplicate matte-black 24V terminal strip box so the colored clickable 24V barrier strip displays cleanly. Matched procedural fallback shell.
- **Missing/Offset 60A Disconnect Door & Red Wire Sliver (`nema3r_disconnect_60a.blend`/`.glb`, `carrierSplitAc.ts`)**: Re-aligned `DISC_DOOR` pivot to left front hinge `(-0.072, 0, +0.058)` glTF (`(-0.072, -0.058, 0)` Blender) with door leaf spanning local `X ∈ [0, +0.144]` flush in front of the dead-front, lugs, and pushed-in handle (`30.6 KB`, `1,248` tris, `5 SOCK_*`), added `discHandleDecalMesh` click forwarding, and started `whipCurve` inside the bottom knockout (`y = 0.745`) with interior `L1`/`L2` waypoints so zero red insulation protrudes beneath the disconnect.
- **Access Panel & Handle Leaf-Mesh Registration (`gltfLoader.ts`, `carrierSplitAc.ts`, `tutorialGuidance.ts`)**: Added a leaf-mesh fast path to `collapseGlbNodeToTwoBucketMeshes()` so single-primitive GLBs (`PANEL_ELEC`, `DISC_HANDLE`, pocket tools) register in `raycastTargets` and material glow lists. Registered `nfpaOuterMesh` clicks straight to `PANEL_ELEC`, moved `elec_cover` out of `MACRO_TARGET_KEYS` to eliminate the floating green beacon oval in favor of subtle direct emissive surface glow, and forced `glbDiscDoorPivot.rotation.set(0, 0, 0)` on load.
- **Closed-Bag Tool Containment & `getToolWorldPos` Fix (`toolBagActor.ts`)**: Immediately hid GLB & procedural pocket tools on load and gated visibility strictly on `bagPlaced && bagOpen && openProgress >= 0.12 && bagNear`. Fixed `getToolWorldPos()` to compute `Box3().setFromObject().getCenter()` instead of adding `+0.11 m` above the tool handle.
- **Camera Framing (`packages/catalog/src/appliances/carrierSplitAc.ts`)**: Reframed `cameraPresets.electrical` to `[0.18, 0.41, 1.38, 0.18, 0.39, 0.38]` (all 4 cover screws & empty holes cleanly inside `y ∈ [184..686 px]`, clear of top/bottom HUD) and `cameraPresets.gauges` to `[1.28, 0.50, -0.14, 0.52, 0.36, -0.24]` (both Analog Yellow Jacket dials & Digital SM482V + service valves unclipped).

### Verified
- `npm run optimize:assets` + `npm run validate:assets`: **21/21 PASS** (`carrier_24sca536_shell.glb` `57.0 KB` / `3,332` tris, `nema3r_disconnect_60a.glb` `30.6 KB` / `1,248` tris, `0` Khronos errors, `0` embedded images).
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **29/29** unit tests passed.
- `npm run build`: clean Vite production build (`2.74 s`, `360.91 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.46 kB` worker).
- `npm run test:e2e`: **9/9** Playwright E2E tests passed (`1.3 m`, including full real-click `Test 9`).
- Live visual & budget QA (`verify_v0914.mjs`, **`0 / 0 / 0`** console / page / network errors on desktop `1280×800` & mobile `390×844`):
  - Desktop: `walk` **`24 DC`**, `bagClosed` **`22 DC`**, `bagOpenGlow` **`25 DC`** (`bag_tool_driver` micro glow), `panelGlow` **`24 DC`** (`elec_cover` micro glow, `macroBeaconVisible: false`), `panelRemoved` **`34 DC`**, `discClosed` **`18 DC`**, `discOpen` **`20 DC`**, `gaugesAnalog` **`37 DC`**, `gaugesDigital` **`26 DC`**, `elecBayMeter` **`44 DC`**.
  - Mobile (`390×844`): `bag` **`17 DC`** (`mobOverflow: false`), `elecBayMeter` **`32 DC`** (`mobOverflow: false`).
  - `holeProbe` (`Elec Bay`): all 4 empty screw holes `visible: true`, `kind: "screw_hole"`, `domTop: "CANVAS."` (`y = 184..686 px`).
  - Archived 12 screenshots (`v0914_walk.png`, `v0914_bag_closed.png`, `v0914_bag_open_glow.png`, `v0914_panel_glow.png`, `v0914_panel_removed.png`, `v0914_disc_closed.png`, `v0914_disc_open.png`, `v0914_gauges_analog.png`, `v0914_gauges_digital.png`, `v0914_elec_bay_meter.png`, `v0914_mobile_bag.png`, `v0914_mobile_elec_bay.png`).

## [0.9.13] - 2026-12-24

### Added
- **One-Click Local & Mobile Playtest Launcher (`Play-FieldCraft.bat`, `package.json`, `apps/web/package.json`)**:
  - Added `"play": "vite --open --host"` (`apps/web/package.json`) and root `"play": "npm -w @hvac/web run play"`.
  - Added root Windows launcher `Play-FieldCraft.bat` (auto-runs `npm install` only if `node_modules` is missing, launches Vite with `--open --host` to open the PC browser automatically and print the local Wi-Fi `Network: http://<ip>:5173` phone URL, and stays open with a clear playtest banner).
- **Playwright E2E `Test 8` (`tests/e2e/vertical-slice.spec.ts`)**: Verifies dead-center interior bag-ring click (`bagPlaced === true`), mutually exclusive Analog vs. Digital manifold housings via `window.__SIM_DEBUG__.getManifoldVisualMode()`, and `drawCalls <= 45` across `Walk`, `Bag`, `Elec Bay + Meter`, and worst-case `Unit` with both Meter & Manifold deployed.

### Fixed
- **Tool Bag Ground Ring Click Hitbox & Framing (`toolBagActor.ts`, `carrierSplitAc.ts`, `packages/catalog/src/appliances/carrierSplitAc.ts`)**:
  - Added an invisible filled `CircleGeometry(0.24, 24)` (`colorWrite: false, depthWrite: false, opacity: 0, side: DoubleSide`, `mat.visible = true` for raycasting) inside the blue placement ring (`bag_ring`), centered `getBeaconWorldPos('bag_ring')` at `(-0.58, 0.01, 0.72)`, and reframed `cameraPresets.bag` to `[-0.02, 0.64, 1.66, -0.37, 0.10, 0.76]` so the open bag, magnetic screw tray, and entire 3D Field Service Tablet sit cleanly above the bottom HUD on `1280×800` and `390×844`.
- **Analog vs. Digital Manifold Separation & Hose Rest Pose (`manifoldActor.ts`, `sceneManager.ts`)**:
  - Built rectangular rubberized Fieldpiece SM482V `digitalBodyMesh` (yellow side bumpers, brass block, hook, sight glass, 3 flare ports, rear hose parking stubs) and strictly toggled visibility vs. `glbAnalogWrap` (round Yellow Jacket 42004 dials) via `syncManifoldHousingVisibility(isProDigital)` — zero overlap or clipping.
  - Routed unhooked blue/red charging hoses into smooth downward gravity U-loops parked onto rear hose stubs instead of stiff floating L-shapes.
  - Exposed `getManifoldVisualMode()` on `window.__SIM_DEBUG__` and cleared stale hover tooltips (`onHoverObject(null)`) immediately after clicking interactive targets.
- **`<= 45` Draw-Call Consolidation Across ALL Views (`carrierSplitAc.ts`, `toolBagActor.ts`, `meterActor.ts`, `manifoldActor.ts`, `meshBatcher.ts`)**:
  - Made `VertexColoredPart.color` optional in `meshBatcher.ts` to preserve multi-tone vertex colors during merges.
  - Collapsed non-hero GLBs to 1 DC (`PanelElec`, `Disc_Body` + `DISC_HASP`, `Disc_Door`, `Disc_Handle`, `Padlock`, `DualCap_Lid`, `Comp`, `Filter_Drier`, `METER_BODY`, `MANIFOLD_BODY`).
  - Merged static bay hardware (`spadeBoot`, `wingWireNut`, `ferrules`, `groundLug`, `fuseHolder`) into `seatedWiresMesh` (1 DC total, keeping clickable translucent `FUSE_3A_BLADE`), `VALVE_SUCTION` + `VALVE_LIQUID` into `Valves_Brass` (`side: 'auto_z'` resolved in `sceneManager.ts:getHit()`), `ElecMeterBase` + `HoseSpigot` into `WallProps_Static`, `BAG_BODY` + mat/dish into `BagStation_Merged`, and `PAD_RIG_BODY` + `CYLINDER_BODY` into `PadRig_Merged` (with vertex-color R-410A tinting).
  - Distance- and state-gated interior decals/micro-details (`discInnerLblMesh`, `discHandleDecalMesh`, `contactorLegendMesh`, `haspHitboxMesh`, `contactShadowMesh`, `fusiteCoverMesh`, `btnInst`, `rigBtnInst`, `terminalInstMesh` `camDist <= 2.15`, `glbCapBulgeTop` `capBulgeFactor > 0.01 || lodScale >= 1.95 || camDist <= 2.15`, empty `trayScrewInst`, closed/far pocket tools).
- **Grounded Outdoor Exposure, Remaining Linear-RGB GLBs & Stray Wires (`graphicsPresets.ts`, `carrierSplitAc.ts`, 8 Blender `.blend`/`.glb` assets)**:
  - Lowered outdoor `play` ACES Filmic `toneMappingExposure` (`potato: 0.96`, `performance: 0.92`, `balanced: 0.88`, `max: 0.86`) and IBL intensities (`0.62 / 0.78 / 0.92`).
  - Converted the remaining 8 `v0.9.11` Blender assets (`nema3r_disconnect_60a`, `loto_padlock`, `carrier_24sca536_shell`, `dual_run_cap_45_5`, `copeland_scroll_comp`, `service_valves_drier`, `atc_fuse_holder`, `ground_lug`) to true linear RGB for grounded dark plastics, slate cabinet, and crimson LOTO padlock contrast.
  - Routed `W_DISC_L1`/`W_DISC_L2` along 7 dense `whipCurve` centerline samples (`t = 0.02..0.98`) so zero red wire exits the gray conduit whip, and rerouted `W_CAPC_FANR`/`W_FAN_FANS`/`W_T1_FANC` cleanly up the right bulkhead corner along the top shroud rim into the PSC motor hub.
  - Added optional `mode` parameter (`'career' | 'sandbox'`) to `window.__SIM_DEBUG__.loadTicketById()`.

### Verified
- `npm run typecheck`: **6/6** workspace packages passed (0 errors).
- `npm test`: **4/4** suites, **29/29** unit tests passed.
- `npm run build`: clean Vite production build (`2.66 s`, `358.26 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker).
- `npm run validate:assets`: **21/21 PASS** (`0` Khronos errors, `0` embedded images).
- `npm run test:e2e`: **8/8** Playwright E2E tests passed (`1.1 m`, including `Test 8` bag-ring interior click, analog/digital separation, and `<= 45` DC across all tested views).
- Live visual & budget QA (`verify_v0913.mjs`, `0/0/0` console/page/network errors on desktop `1280×800` & mobile `390×844`):
  - Desktop: `walk` **`24 DC`**, `bag` **`24 DC`** (`bagRingClickPlaced: true`), `gaugesAnalog` **`36 DC`** (`analogBodyVisible: true, digitalBodyVisible: false`), `gaugesDigital` **`24 DC`** (`analogBodyVisible: false, digitalBodyVisible: true`), `disc` **`17 DC`**, `topFan` **`27 DC`**, `elecBayMeter` **`45 DC`**, `unitBoth` **`44 DC`**.
  - Mobile (`390×844`): `bag` **`16 DC`** (`mobOverflow: false`), `elecBayMeter` **`26 DC`** (`mobOverflow: false`).
  - Screenshots archived to artifacts (`v0913_walk.png`, `v0913_bag.png`, `v0913_mobile_bag.png`, `v0913_gauges_analog.png`, `v0913_gauges_digital.png`, `v0913_disc.png`, `v0913_top_fan.png`, `v0913_elec_bay_meter.png`, `v0913_unit_both.png`).

## [0.9.12] - 2026-12-24

### Added
- **5 Reusable Blender Field Tool GLBs (`assets/blender/tools/` → `apps/web/public/models/tools/`)** cached via `ModelRegistry` with procedural fallbacks:
  - `veto_tool_bag.glb` (`50.7 KB`, `2,108` tris — `BAG_BODY`, hinged `BAG_FLAP`, 4 individual pocket tools `TOOL_DRIVER` / `TOOL_METER` / `TOOL_MANIFOLD` / `TOOL_SOAP`).
  - `field_tablet.glb` (`8.4 KB`, `308` tris — rugged corner-bumpered `TABLET_CHASSIS` preserving live `FieldCraft OS` screen).
  - `multimeter_clamp.glb` (`26.5 KB`, `1,292` tris — `METER_BODY` with **continuous swept curved split clamp jaws** & metallic tips + rotating `METER_DIAL`, live LCD & leads preserved).
  - `manifold_gauges.glb` (`21.6 KB`, `1,100` tris — `MANIFOLD_BODY` + `WHEEL_LOBE_GEO` 5-lobe star handwheels).
  - `pad_service_rig.glb` (`28.0 KB`, `920` tris — `PAD_RIG_BODY` recovery/vacuum/micron/scale + `CYLINDER_BODY` domed refrigerant tank).
- **4 Reusable Service Van & Residential Yard Prop GLBs (`assets/blender/props/` → `apps/web/public/models/props/`)**:
  - `service_van.glb` (`55.9 KB`, `3,408` tris — sloped hood, grille, headlights, amber signals, wing mirrors, rounded wheel arches, smooth tires flush on driveway, alloy rims, rear taillights, roof beacon, aluminum ladder rack, aligned clickable `FIELDCRAFT HVAC / R SERVICE` cargo door).
  - `electric_meter_base.glb` (`9.9 KB`, `372` tris — deepened enamel socket box + full-height galvanized conduit riser).
  - `outdoor_hose_spigot.glb` (`7.2 KB`, `288` tris — forged brass spigot + red wheel).
  - `foundation_shrub.glb` (`7.5 KB`, `156` tris — instanced `×4` low-poly evergreen cluster with mulch ring).
- **Upgraded Residential House & Backyard Scene (`carrierSplitAc.ts`)**: Layered clapboard lap siding, vertical corner trim boards, foundation curb & vents, roof fascia/gutter/downspout/splash block, recessed framed window with sloped sill & mullions, chamfered concrete pad & expansion groove, driveway joints, chamfered stepping stones, and staggered-rail privacy fence wired directly into `jobsiteVariation.ts`.
- **Fuse Holder Polish**: Updated `shared/atc_fuse_holder.glb` (`8.1 KB`, `228` tris) so the translucent purple `3A ATC` blade fuse sits proudly visible inside the electrical bay.

### Fixed
- **Giant Manifold Handwheel Scale Bug (`manifoldActor.ts`)**: Wrapped `WHEEL_LOBE_GEO` in an identity `THREE.Group()` before calling `extractSingleMergedGeometryFromGlb(wheelWrap, true)` + `computeBoundingSphere()`, preserving `@gltf-transform quantize()`'s `0.02419` scale (eliminating the `~2 m` blue/red Z-fighting slab that blocked `gauges.png` and bled behind `elec_bay.png`).
- **Quantized `Int16Array` Clamping > 1.0 m (`meshBatcher.ts`)**: Promoted non-`Float32Array` / normalized `KHR_mesh_quantization` `position` and `normal` attributes to `Float32Array` inside `mergeVertexColoredParts()` before `applyMatrix4()`, fixing the squished `service_van.glb` (now full `4.9 m × 2.34 m × 2.38 m` proportions) and protecting `electric_meter_base.glb` conduit & `pad_service_rig.glb` from `±1.0 m` clamping.
- **Blender sRGB-to-Linear Material Colors**: Converted all 9 new `v0.9.12` `.blend` files once each from raw sRGB Principled BSDF `Base Color` to true linear RGB (and deepened `MAT_Meter_Enamel` to sRGB `(0.44, 0.49, 0.54)`), restoring dark tactical Cordura charcoal, vibrant orange trim, bold yellow/red multimeter holster, lush evergreen shrubs, and crisp brass/red spigot contrast.
- **Segmented Multimeter Clamp Jaws (`multimeter_clamp.blend`)**: Replaced the 6 disconnected jaw segment boxes with two sleek continuous curved swept `bmesh` arches and flush steel jaw tips (`1,292` tris, `26.5 KB`, `-2.5 KB` vs. segmented).
- **SM482V Text Overlap (`manifoldActor.ts`)**: Shortened unconnected hose callouts to `Blue hose → 7/8"` and `Red hose → 3/8"` (`18px` monospace) for zero overlap.
- **Deterministic Closed-Bay Occlusion Culling (`carrierSplitAc.ts`)**: Changed `lastBayVisible` to `boolean | null = null` and reset to `null` at the end of `loadGlbAssets()` (fixing a 50/50 async timing race where `Walk`/`Unit`/`Van` occasionally kept the closed electrical bay un-culled at `49 DC` instead of `32 DC`).

### Verified
- `npm run optimize:assets` + `npm run validate:assets`: **21/21 PASS** (`449.0 KB` / `459,780 bytes` total, `0` Khronos errors, `0` embedded images, `43 SOCK_*` empties).
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **29/29 unit tests passed**.
- `npm run build`: clean Vite production build (`2.40 s`, `355.45 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker).
- `npm run test:e2e`: **7/7 Playwright E2E tests passed** (`51.8 s`, asserting `getLoadedGlbSummary().totalLoaded === 21` and `v0.9.12` badge).
- Live visual & budget QA (`verify_v0912.mjs`, `http://127.0.0.1:5182/?debug=1`, Sandbox mode):
  - Console / Page / Network errors: **0 / 0 / 0** on desktop (`1280×800`) and mobile (`390×844`).
  - `walkSeedA` / `walkSeedB` / `van`: **`32 DC`**, `15,824 tris`; `unit`: **`32 DC`**, `16,254 tris`; `bag`: **`35 DC`**, `24,588 tris`; `meter`: **`38 DC`**, `21,584 tris`; `gauges`: **`37 DC`**, `24,824 tris`; `elecBayClean`: `54 DC`, `24,960 tris` (desktop ceiling `100`); `elecBayBoth`: `63 DC`, `27,886 tris` (desktop ceiling `100`).
  - Mobile `390×844`: `mobile_bag` **`21 DC`**, `16,648 tris`, `mobOverflow: false`; `mobile_elec_bay` **`32 DC`**, `20,540 tris`, `mobOverflow: false`.
  - Visually inspected `v0912_bag.png`, `v0912_meter.png`, `v0912_gauges.png`, `v0912_elec_bay.png`, `v0912_van_closeup.png`, and `v0912_walk_seed_a.png`.

## [0.9.11] - 2026-12-24

### Added
- **2-Bucket Material Batcher & Cached `ModelRegistry` (`apps/web/src/render/gltfLoader.ts`, `apps/web/src/render/modelRegistry.ts`)**:
  - Added `collapseGlbNodeToTwoBucketMeshes()` separating opaque scalar-color GLB primitives by `metalness >= 0.45` into **Matte/Dielectric** (`roughness ~0.72 / metalness ~0.04`) and **Satin/Polished Metal** (`roughness ~0.26 / metalness ~0.86`) while preserving excluded animated subtrees, `SOCK_*` empties, transparent blades, and textured decals.
  - Added `extractSingleMergedGeometryFromGlb()` for ultra-lean instanced hardware mini-kit geometries.
  - Added cached `ModelRegistry` (`SHARED_MODEL_URLS`, `getSharedGlb()`, `getInstancedGeometry()`) wired into `SceneManager` (rebuilt cleanly on context loss & disposed on teardown).
- **12-Asset Modular Shared OEM Blender Kit (`assets/blender/shared/`, `assets/blender/carrier_24sca536/` → `apps/web/public/models/`)**:
  - Sequentially modeled, saved (`.blend`), exported (`.glb`), removed superseded root `eaton_c25_contactor.*`, optimized (`733.8 KB → 213.1 KB`, **`-71.0%`**), and validated (**`12/12 PASS`**, `0` Khronos errors, `0` embedded images, **`43 SOCK_*` empties**, **`11,984` tris total**):
    - `shared/eaton_c25_contactor.glb` (`29.5 KB`, `1,348` tris, `6 SOCK_*`, `PLUNGER_ARMATURE`)
    - `shared/dual_run_cap_45_5.glb` (`28.3 KB`, `1,620` tris, `3 SOCK_*`, `4-3-2` brass spades, `CAP_BULGE_TOP`)
    - `shared/nema3r_disconnect_60a.glb` (`29.9 KB`, `1,228` tris, `5 SOCK_*`, `DISC_DOOR`, `DISC_HANDLE`, `DISC_HASP`)
    - `shared/loto_padlock.glb` (`10.1 KB`, `504` tris)
    - `shared/atc_fuse_holder.glb` (`8.0 KB`, `228` tris, `2 SOCK_*`, `FUSE_3A_BLADE`)
    - `shared/hex_screw_5_16.glb` (`4.5 KB`, `104` tris) + `spade_boot_250.glb` (`4.0 KB`, `84` tris) + `wing_wire_nut.glb` (`4.2 KB`, `168` tris) + `ground_lug.glb` (`6.2 KB`, `140` tris, `1 SOCK_*`)
    - `shared/copeland_scroll_comp.glb` (`25.4 KB`, `1,464` tris, `3 SOCK_*`)
    - `shared/service_valves_drier.glb` (`10.3 KB`, `564` tris, `2 SOCK_*`)
    - `appliances/carrier_24sca536_shell.glb` (`72.7 KB`, `4,436` tris, `21 SOCK_*`, `CABINET_SHELL`, `TOP_SHROUD`, `FAN_BLADES`, `PANEL_ELEC`)
- **Seeded RNG Jobsite & Equipment Variation (`packages/sim-career/src/jobsiteVariation.ts`, `apps/web/src/render/jobsiteVariation.ts`, `DevDebugPanel.tsx`)**:
  - Added pure headless `generateJobsiteVariation(seed)` powered by Mulberry32 varying unit age/patina, cabinet finish (`Carrier Slate` / `Warm Putty` / `Sun-Faded Gray`), time-of-day lighting mood (`Crisp Morning` / `Bright Midday` / `Golden Afternoon`), house siding/trim/fence palette (`+0` DC vertex-color update on `mergedBackdropMesh`), and wire-nut colors; onboarding (`OB-01..04`) locks canonical wire colors and `nameplateWear = 0`.
  - Added live Seed readout & `Randomize Visual Seed` button inside `DevDebugPanel` (`QA` tab) plus `setVisualSeed()` / `getJobsiteVariation()` on `window.__SIM_DEBUG__`.

### Fixed
- **Bay Light Blowout & Capacitor Decal Contrast (`carrierSplitAc.ts`)**: Reduced `bayLight` from `(0xffffff, 0.55, 0.95)` to `(0xf8fafc, 0.28, 1.15, 2.0)` and tuned `capSideDecal` to `color: 0xe6ebf0, roughness: 0.52, metalness: 0.08` so the white `45/5 µF ±5%` decal stays crisp under ACES Filmic tone mapping.
- **Z-Fighting & Duplicate Fallback Triangles (`carrierSplitAc.ts`)**: Split unit-side procedural fallback parts (`bayBack`, grommets, fuse holder, ground lug, spade boots, wire nuts, cap bosses/blades, tstat strip, disconnect enclosure) into `proceduralUnitFallbackMesh`, hidden cleanly once GLBs load. Added electrical-bay interior occlusion culling and collapsed single-material GLB nodes to 1 DC while keeping 2-bucket Metal/Matte on hero close-ups.

### Known Minor Polish Note
- In `atc_fuse_holder.glb`, `FUSE_3A_BLADE` sits slightly recessed inside the black rubber `FuseHolder_Body` front lip; scheduled to nudge forward ~`8 mm` in a follow-up Blender touch-up so the translucent purple blade stands out more prominently.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **29/29 unit tests passed** (including new `generateJobsiteVariation` determinism & onboarding-safety test).
- `npm run build`: clean Vite bundle (`352.43 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker; built in `2.36 s`).
- `npm run validate:assets`: **12/12 PASS** (`213.1 KB` total, `11,984` tris, `0` img(s), `43 SOCK_*`, `0` Khronos errors).
- `npm run test:e2e`: **7/7 Playwright E2E tests passed** (`52.2 s`), confirming `v0.9.11` badge, `loadedCount: 12`, `socketCount >= 20`, deterministic `setVisualSeed`, and `drawCalls <= 45`.
- Live visual & budget QA (`http://127.0.0.1:5181/?debug=1`, Sandbox mode):
  - Console / Page / Network errors: **0 / 0 / 0** on desktop (`1280×800`) and mobile (`390×844`).
  - `elec_bay_closeup.png`: **`42 DC`**, `24,086 tris`; `disc.png`: **`26 DC`**, `19,566 tris`; `comp.png`: **`36 DC`**, `24,026 tris`; `valves.png`: **`20 DC`**, `19,402 tris`; `fan.png`: **`44 DC`**; `mobile_elec_bay.png` (`390×844`): **`31 DC`**, `22,444 tris`, `mobOverflow: false`.

## [0.9.10] - 2026-12-24

### Added
- **First Blender-Authored OEM Hero Asset — Eaton C25CNB130T Contactor (`assets/blender/eaton_c25_contactor.blend`, `apps/web/public/models/eaton_c25_contactor.glb`)**:
  - Built to millimeter spec (`81 × 50 × 59 mm`, `1 mm = 0.001 m`, origin bottom-back-center) in Blender 5.3: galvanized steel DIN baseplate with slotted mounting ears, stepped matte charcoal-black phenolic housing with `1.5 mm` chamfers, raised inter-pole arc barriers, recessed brass box lugs (`L1`, `L2`, `T1`, `T2`) with slotted hex screws, solid copper `L2–T2` shunt bar routed cleanly along the right pole shoulder, molded side 24V coil bobbins with `0.250" × 0.032"` brass quick-connect spade tabs, and a separate rigid `PLUNGER_ARMATURE` child object pivoted for `4.5 mm` pull-in travel along `-Z`.
  - Added exact Blender Empty sockets: `SOCK_TERM_CON1_L1`, `SOCK_TERM_CON1_L2`, `SOCK_TERM_CON1_T1`, `SOCK_TERM_CON1_T2`, `SOCK_TERM_CON1_COIL_A`, `SOCK_TERM_CON1_COIL_B`.
  - Compressed raw `.glb` (`80.3 KB`) to **`29.5 KB`** (`-63.3%`, `EXT_meshopt_compression`) with **`1,348` triangles** and `0` embedded image textures (`npm run optimize:assets` + `npm run validate:assets` clean).
- **Runtime Carrier Electrical Bay Swap (`apps/web/src/render/appliances/carrierSplitAc.ts`, `apps/web/src/render/sceneManager.ts`)**:
  - Loaded `eaton_c25_contactor.glb` asynchronously into `CarrierSplitAcRig` via `GlbAssetLoader` (retaining silent procedural fallback if missing), binding all 6 `SOCK_TERM_CON1_*` empties, aligning the `T1/T2/L1/L2` legend decal above the plunger bezel, driving `PLUNGER_ARMATURE` `4.5 mm` pull-in / chatter animation, and preserving probe raycasting, FLIR Ironbow tinting, tutorial glow, and clean disposal.
  - Added `collapseGlbNodeToVertexColoredMesh()` to traverse quantized descendant meshes (skipping `PLUNGER_ARMATURE` and `SOCK_*` empties) and batch multi-material primitives per animated node into **2 vertex-colored draw calls total** (net `+0` DC vs. procedural body + plunger).
  - Exposed `getGlbHeroStatus()` on `window.__SIM_DEBUG__`.

### Fixed
- **Synchronous Audio Settings Sync (`apps/web/src/App.tsx`, `tests/e2e/vertical-slice.spec.ts`)**: Updated `updateSettings` to persist and apply `audioRef.current?.applySettings(next)` synchronously before the next render frame, eliminating the race between toggling `Wind / Outdoor Breeze` mute in `SettingsModal` and reading `getAudioDiagnostics()`.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **28/28 unit tests passed**.
- `npm run build`: clean Vite bundle (`344.40 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker; built in `2.34 s`).
- `npm run validate:assets`: **`[PASS] apps\web\public\models\eaton_c25_contactor.glb | 29.5 KB | 1,348 tris | 0 img(s) | 6 SOCK_*`** (0 Khronos errors).
- `npm run test:e2e`: **7/7 Playwright E2E tests passed** (`53.3 s`), including `v0.9.10` version badge, `probeGlbFallback('/models/nonexistent_fallback_test.glb') === null`, `getGlbHeroStatus()` matching `{ contactorLoaded: true, plungerFound: true, socketCount: 6 }`, `drawCalls <= 45` on Tests 1 & 7, and synchronous `windMuted` pass on Test 4.
- Live visual & budget QA (`http://127.0.0.1:5179/?debug=1`, Sandbox mode):
  - Console / Page / Network errors: **0 / 0 / 0** on both desktop (`1280×800`) and mobile (`390×844`).
  - `desktop_elec_bay_c25.png`: **`33 DC`**, `19,658 tris`; `desktop_elec_bay_c25_closeup.png`: **`27 DC`**, `19,334 tris`; `desktop_elec_bay_c25_flir.png`: **`27 DC`** (clean FLIR Ironbow tinting); `valves`: **`16 DC`**; `gauges`: **`17 DC`**; `comp`: **`18 DC`**.
  - `mobile_elec_bay_c25.png` (`390×844`): **`22 DC`**, `19,304 tris`, `mobOverflow: false`.

## [0.9.9] - 2026-12-24

### Added
- **Antigravity Workspace Hooks (`.agents/hooks.json`, `.agents/hooks/pre-shell-guard.mjs`, `.agents/hooks/post-edit-typecheck.mjs`)**:
  - `PreToolUse` guardrail on `run_command` denying destructive commands (`rm -rf`, `git push --force`, `git reset --hard`, and recursive forced `Remove-Item` on root/parent/system paths).
  - `PostToolUse` hook on `write_file|edit_file` running incremental `npm run typecheck` whenever `.ts`/`.tsx` files change (skipping docs/JSON/CSS for speed).
- **On-Demand Agent Skills (`.agents/skills/*/SKILL.md`)**:
  - `blender-gltf-pipeline`: Blender authoring (`1 mm = 0.001 m`, `Ctrl+A`, `Y=0` bottom-front-center, chamfered Low-Poly Crisp Stylized Industrial, weighted normals, `SOCK_*` empties, `assets/blender/` → `apps/web/public/models/`, Meshopt + KTX2, `gltf-validator`).
  - `threejs-webgl-hygiene`: `three@0.187.0` pin, zero `THREE.Clock`, disposal + `KTX2Loader.dispose()`, `<= 45` mobile DC, `<= 25k` tris, `<= 64 MiB` VRAM, `InstancedMesh` bounding-sphere rules, and `webglcontextlost` recovery.
  - `mna-thermo-physics`: Pure headless package isolation, Complex MNA nodes & benchmarks, Antoine PT Dew/Bubble + altitude shift, 2026 EPA/A2L/R-290 compliance, and zero-lockout invariant.
- **Runtime GLB Loader & Asset Pipeline (`apps/web/src/render/gltfLoader.ts`, `tools/asset-pipeline/*`, `apps/web/public/basis/*`, `package.json`)**:
  - Wired `GLTFLoader` + `MeshoptDecoder` + `KTX2Loader` (with local `/basis/basis_transcoder.{js,wasm}`) and `extractNamedSockets()` mapping `SOCK_*` empties into `socketAnchors`/`terminalAnchors`, silent `null` fallback on missing `.glb` / SPA HTML responses, and explicit `ktx2Loader.dispose()` on teardown and context-loss rebuild.
  - Added `npm run optimize:assets` (`@gltf-transform` `dedup` → `prune({ keepLeaves: true })` → `quantize` → `meshopt` + `toktx` warning; `keepLeaves: true` verified to preserve empty `SOCK_*` nodes) and `npm run validate:assets` (Khronos `gltf-validator` rejecting Severity 0 errors, non-`image/ktx2` textures, or `> 25,000` tris/appliance).
  - Created `assets/blender/README.md` and `apps/web/public/models/README.md`.

### Verified
- Hooks (mock stdin JSON): `pre-shell-guard.mjs` denied `rm -rf`, `git push --force`, and `git reset --hard` and allowed `npm test`; `post-edit-typecheck.mjs` returned `{}` immediately on `README.md` and `{}` after clean `npm run typecheck` on `gltfLoader.ts`.
- Asset Pipeline (`npm run optimize:assets` & `npm run validate:assets`):
  - Clean exit `0` when `apps/web/public/models/` has no `.glb` assets yet.
  - Synthetic fixtures verified: optimized `valid_keep_sock.glb` **PASS** (preserving `SOCK_TERM_CON1_L1`), embedded PNG **FAIL** (exit `1`), and `26,000` tris **FAIL** (exit `1`).
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **28/28 unit tests passed**.
- `npm run build`: clean Vite bundle (`342.44 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker, local `basis_transcoder.{js,wasm}` emitted; built in `2.35 s`).
- `npm run test:e2e`: **7/7 Playwright E2E tests passed** (`52.7 s`), including `v0.9.9` badge assertion and `probeGlbFallback('/models/carrier_24sca536.glb') === null` with zero console/page errors.

## [0.9.8] - 2026-12-24

### Added
- **Universal Fastener/Panel State Helper & Catalog Round-Trip Test (`packages/sim-career/src/fastenerState.ts`, `packages/catalog/test/catalog.test.ts`)**:
  - Added pure headless helpers (`getRemovableFastenerGroups`, `createAssemblyState`, `removeFastener`, `removePart`, `reinstallPart`, `reinstallFastener`, `buildFastenerManifestCounts`) enforcing panel/fastener sequencing across any `ApplianceDef`.
  - Added automated Vitest invariant iterating every removable assembly in `APPLIANCE_CATALOG` proving remove → reinstall → clean `WorkspaceIntegrityCheck` closeout.
- **Pooled Instanced Batch `PartHighlightOverlay` (`apps/web/src/render/partHighlightOverlay.ts`)**:
  - Replaced single overlay meshes with pre-allocated `InstancedMesh` pools (capacity `16`, `#ifdef USE_INSTANCING` Fresnel `ShaderMaterial`, `0` DC idle / strictly `+1` DC active even for all remaining screws/holes simultaneously).
  - Updated `tutorialGuidance.ts`, `TutorialCoach.tsx`, and `sceneManager.ts` so fastener remove/reinstall steps highlight **every remaining screw/hole at once** with one concise group micro-label (`4× 5/16" Screws — Remove` / `Reinstall`), keeping non-fastener steps strictly single-target.
- **Reusable Data-Driven `FastenerMountManager` (`apps/web/src/render/fastenerMount.ts`, `carrierSplitAc.ts`, `toolBagActor.ts`)**:
  - Extracted fastener sockets, helical spin/tray-arc animations, batch overlay matrix binding, tray slot screw IDs, and forgiving proud empty-hole reinstall hitboxes (`0` DC idle, `+1` DC when empty holes await reinstall) driven directly by `ApplianceDef.parts[].requiredFasteners`.
  - Refactored `CarrierSplitAcRig` onto `FastenerMountManager` and made loose screws in the magnetic tray (`ToolBagActor.trayScrewInst`) clickable to reinstall directly into their matching sockets.

### Fixed
- **Panel Screw Reinstallation & Raycast Priority (`apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`, `apps/web/src/worker/sim.worker.ts`)**:
  - Prioritized `screw`, `screw_hole`, and `tray_screw` raycast hits within `0.05 m` of the closest hit so reinstalled panel hitboxes never swallow clicks aimed at empty screw holes.
  - Handled both empty-hole clicks and tray-screw clicks with clear panel-seated checks and wrong-tool prompts (`Equip 5/16" Nut Driver [1] to fasten screws.`).
  - Added `INSTALL_SCREW` panel-seated guard in `sim.worker.ts` and updated `SUBMIT_DIAGNOSIS` to audit all 8 appliance fasteners (`panel_elec` + `panel_top_grille`) and both panels.
- **InstancedMesh Raycast Bounding Spheres & Low-LOD Screw Visibility (`apps/web/src/render/fastenerMount.ts`, `apps/web/src/render/toolBagActor.ts`)**:
  - Set `frustumCulled = false` and called `computeBoundingSphere()` after matrix updates on `holeHitInstMesh`, `screwInstMesh`, and `trayScrewInst` so empty screw holes and loose tray screws initialized with `zeroMatrix` are never skipped by `THREE.Raycaster`.
  - Widened interactive screw LOD visibility to `camDist < Math.max(3.8, 3.8 * lodScale)` (`+1` DC total for all 8 hex screws) so screws remain visible and clickable at default `Unit` exterior distance (`2.25 m`) even on low-end/mobile `0.65×` LOD.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **28/28 unit tests passed** (including new universal catalog fastener/panel round-trip invariant).
- `npm run build`: clean Vite bundle (`283.69 kB` gzipped main JS, `7.35 kB` gzipped CSS, `84.15 kB` worker; built in `2.25 s`).
- `npm run test:e2e`: **7/7 Playwright E2E tests passed** (`48.2 s`), including new **Test 7** (real-click removal of all 4 screws dropping `batchCount` `4 → 3 → 2 → 1 → 0`, cover off/on, all 4 empty holes glowing simultaneously, wrong-tool prompt with Meter held, real-click reinstallation of all 4 screws with Nut Driver, empty tray, `panel_reinstalled` complete, and clean zero-issue invoice closeout).
- Live visual & budget QA (`http://localhost:5173/?debug=1`, desktop `1280×800` & mobile `390×844`):
  - Console / Page / Network errors: **0 / 0 / 0**.
  - `desktop_batch_remove_4screws.png`: **`39 DC`**, **`19,632 tris`**, `batchCount: 4`, `4× 5/16" Screws — Remove` (all 4 hex screws visible & glowing simultaneously).
  - `desktop_batch_remove_2screws.png`: **`40 DC`**, **`19,808 tris`**, `batchCount: 2`, `2× 5/16" Screws — Remove` (top 2 cleared, bottom 2 still lit).
  - `desktop_batch_reinstall_4holes.png`: **`43 DC`**, **`20,572 tris`**, `batchCount: 4`, `4× 5/16" Screws — Reinstall` (all 4 empty holes glowing simultaneously).
  - `desktop_batch_reinstall_done.png`: **`40 DC`**, **`19,964 tris`**, `batchCount: 0`, `TUTORIAL COMPLETE 6/6`, all 4 screws seated flush, `trayCount: 0`.
  - `mobile_batch_reinstall_4holes.png`: **`34 DC`**, **`18,838 tris`**, `mobOverflow: false`, `batchCount: 4`.

## [0.9.7] - 2026-12-24

### Added
- **Direct Part-Glow Tutorial System (`apps/web/src/render/partHighlightOverlay.ts`, `tutorialBeacon.ts`, `carrierSplitAc.ts`, `meterActor.ts`, `manifoldActor.ts`, `toolBagActor.ts`, `sceneManager.ts`, `tutorialGuidance.ts`)**:
  - Split **Macro Targets** (`bag_ring`, `bag_body`, `elec_cover`, `cover_schematic`, `pad_rig`, `tablet`, `service_van` keep the floating beacon cone/ring) from **Micro Targets** (`SCREW_ELEC_1..4`, terminals/lugs, disconnect door/T-handle/hasp, contactor, cap, 3A fuse, service valves, manifold handwheels, meter dial hide the floating beacon completely and glow directly).
  - Created reusable zero-allocation pooled `PartHighlightOverlay` (additive Fresnel `ShaderMaterial`, 2 pre-allocated meshes: box & cylinder, `0` DC idle / `<= +1` DC active, explicit `.dispose()`) so individual `InstancedMesh` screws, pins, valves, and handwheels glow cleanly without breaking instancing.
  - Added FLIR-safe emissive pulsing for standalone hero parts (`contactor_c25`, `cap_dual_45_5`, `fuse_3a_atc`, `disc_door`, `disc_handle`, `disc_hasp`, `meter_dial`, `tablet`).
  - Exposed `getHighlightState()` on `window.__SIM_DEBUG__`.
- **Customizable Tutorial Highlight Glow Settings (`apps/web/src/storage/careerDb.ts`, `SettingsModal.tsx`, `LadderSchematic.tsx`, `SchematicModal.tsx`)**:
  - Persisted `highlightColor` (`hvac_glow_color`, default `#00E5FF`, CVD default `#FFB300`) and `highlightBrightness` (`hvac_glow_bright`, `0.25..2.0`, default `1.0`).
  - Added native RGB color picker, hex readout, 5 one-click presets (`Cyan`, `Neon Lime`, `Amber`, `Magenta`, `White`), `Reset`, and `25%–200%` Glow Brightness slider with live preview pill inside `SettingsModal.tsx`. Synced live to 3D glows, macro beacons, and 2D schematic active target rings.
- **Non-Blocking 3D Target Micro-Label & Off-Screen Cam-Rail Pulse (`apps/web/src/App.tsx`, `styles.css`, `sceneManager.ts`)**:
  - Added zero-allocation screen projection emitting a click-through (`pointer-events: none`) `.target-micro-label` pill beside on-screen glowing micro-parts (e.g., `5/16" Screw #1`, `L1 • RED`, `LOTO Hasp`).
  - Automatically applies `.cam-btn-pulse` using the user's chosen glow color to the matching top `cam-rail` button when a glowing target is off-screen or in a different work zone.

### Fixed
- **Settings `Escape` While Focused on Range Slider (`apps/web/src/App.tsx`)**: Moved `Escape` handling above the `<input>` hotkey guard so pressing `Escape` closes Settings even immediately after adjusting Glow Brightness, Mouse Sensitivity, or audio sliders.
- **Micro-Label Projection Freshness (`apps/web/src/render/sceneManager.ts`)**: Called `this.camera.updateMatrixWorld()` prior to projecting `beaconVec` into screen space so `.target-micro-label` stays pixel-locked during camera transitions.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`278.04 kB` gzipped main JS, `7.35 kB` gzipped CSS, `83.70 kB` worker; built in `2.69 s`).
- `npm run test:e2e`: **6/6 Playwright E2E tests passed** (`42.9 s`), including new **Test 6** (macro beacon on `bag_ring`, direct Fresnel overlay on `SCREW_ELEC_1` with macro beacon hidden + `5/16" Screw #1` micro-label, off-screen `disc_hasp` pulsing the `Disc` `cam-rail` button, and live Settings RGB `#FF2E93` + `155%` brightness update persisting across reload).
- Live visual & budget QA (`http://localhost:5173/?debug=1`, desktop `1280×800` & mobile `390×844`):
  - Console / Page / Network errors: **0 / 0 / 0**.
  - Draw calls (`<= 45` target) & triangles (`<= 25,000` ceiling): **`27–44 DC`**, **`17,286–24,462 tris`** (`desktop_screw_glow`: `39 DC` / `19,512 tris`; `desktop_offscreen_disc_pulse`: `44 DC` / `24,462 tris`; `desktop_l1_glow`: `34 DC` / `18,930 tris`; `mobile_settings_glow`: `27 DC` / `17,286 tris`).
  - Confirmed visually: `SETTINGS CLOSED BY ESC: true`, `mobOverflow: false`, `discPulsing: true`, crisp cyan/Neon Lime (`#39FF14` at `160%`) Fresnel glows directly on `SCREW_ELEC_1` and `L1` with zero floating ring clutter, and clean Settings `Tutorial Highlight Glow` UI on both desktop and mobile.

## [0.9.6] - 2026-12-24

### Added
- **In-Schematic Mini-Meter Dock & Pinned Active Objective Strip (`apps/web/src/ui/SchematicModal.tsx`, `apps/web/src/ui/LadderSchematic.tsx`, `apps/web/src/styles.css`)**:
  - Added a docked interactive Mini-Meter strictly inside `SchematicModal` (right column `248 px` on desktop `1280×800`, compact stacked bar below the ladder on mobile `390×844`, completely absent when closed): backlit sage-green LCD (`alert` rose on fuse blown/ghost warning), `LIVE`/`GHOST`/`LoZ`/`FUSE BLOWN` status flags, 1-click range buttons (`OFF`, `600V~`, `200V~`, `LoZ`, `VDC`, `200Ω`, `20kΩ`, `CONT`, `µF`, `A~`) synced live with the 3D `MeterActor` dial, `RED`/`BLK` lead target toggles, `Clear Leads`, `CHK`, `BLD`, `ISO`, and `Replace Fuse`.
  - Pinned a slim **Active Objective Strip** directly under the `SchematicModal` header displaying current step/substep callout, inline micro-step checkmarks, and amber wrong-range dial warnings.
- **Shared Beginner Guidance & Plain-English Tooltip Engine (`apps/web/src/ui/tutorialGuidance.ts`, `TutorialCoach.tsx`, `tutorialBeacon.ts`, `carrierSplitAc.ts`, `meterActor.ts`)**:
  - Added dynamic per-substep 3D beacon + emissive highlights on the 60A disconnect LOTO sequence (`disc_door` → `disc_handle` → `disc_hasp`), enlarged invisible padlock hasp raycast hitbox (`0.068 × 0.058 × 0.056 m`), and translucent hover ghost red padlock cue (`+0` idle DC).
  - Added unified `RED → BLK` auto-advance probe placement across both 3D terminals and 2D schematic dots, synced pulsing `NEXT: PIN (RED/BLK)` SVG halos (white outer ring on `BLK`), amber wrong-range dial alerts on both `TutorialCoach`/Mini-Meter and the 3D rotary dial (`setDialAlert`), and plain-English `[Component] [Pin] • [Role]` hover tooltips.
  - Fixed `MeterActor.modeToAngleRad('OFF')` so switching to `OFF` rotates the 3D dial accurately to the `OFF` detent.

### Fixed
- **Modal Exit Click-Through Bug & Controls Audit (`apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`)**:
  - Added `180 ms` `armWorldClickGuard(180)` cooldown whenever any modal closes via `Esc`, backdrop click, or button so closing/refocusing never fires an unintended 3D raycast or opens Van Parts.
  - Enforced strict Walk Mode lock-acquisition click consumption (`walkLockConsumedClick`): clicking the canvas while `!pointerLocked` solely acquires Pointer Lock (or drag fallback) without interacting with 3D objects underneath.
  - Tightened Work Mode click-vs-drag threshold to `5 px`, ignored MMB release for clicks, enforced strict `Esc` priority (active modal → pointer lock / `260 ms` exit guard → Settings), and strictly gated hotkeys (`T`, `L`, `B`, `1`–`4`, `Q`, `Tab`, `E`) behind open modal/form checks.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`272.70 kB` gzipped main JS, `6.97 kB` gzipped CSS, `83.70 kB` worker; built in `2.50 s`).
- `npm run test:e2e`: **5/5 Playwright E2E tests passed** (`37.8 s`), including new **Test 5** (modal-exit & Walk lock click-through guard, LOTO Door → T-Handle → Hasp callouts, `SchematicModal` Active Objective Strip & Mini-Meter sync, `VAC_200` wrong-mode alert clearing on `600V~`, `RED → BLK` auto-advance, clean hide on close, and zero mobile horizontal overflow).
- Live visual & budget QA (`http://localhost:5173/?debug=1`, desktop `1280×800` & mobile `390×844`):
  - Console / Page / Network errors: **0 / 0 / 0**.
  - Desktop `Disc` LOTO hasp view: **`24 DC`**, **`17,572 tris`**, **`62 FPS`**.
  - Mobile `390×844` `SchematicModal`: **`19 DC`**, **`16,924 tris`**, **`64 FPS`**, **`mobOverflow: false`**.
  - Confirmed visually: amber beacon centered directly on bottom steel padlock hasp, side-by-side desktop Mini-Meter + amber `600V~` pulse + `NEXT: DL1 (RED)` → `NEXT: DL2 (BLK)` halo progression, and clean stacked mobile layout.

## [0.9.5] - 2026-12-24

### Added
- **4-Tier Lighting & Material Preset System (`apps/web/src/render/graphicsPresets.ts`, `apps/web/src/render/sceneManager.ts`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`)**:
  - Replaced legacy `low`/`medium`/`high` presets with `Auto | Potato | Performance | Balanced | Max` (with automatic localStorage migration `'low' -> 'potato'`, `'medium' -> 'performance'`, `'high' -> 'max'`).
  - Wired `LightingAndMaterialRig` with lazy-cached `RoomEnvironment` PMREM IBL, procedural micro-roughness maps (brushed metal, powder-coat, concrete), contact shadows, fog/glow tier toggles, and clean context-loss rebuild/disposal across all 5 scene actors (`CarrierSplitAcRig`, `ToolBagActor`, `MeterActor`, `ManifoldActor`, `MenuEnvironment`).
  - Added active tier sub-labels in Settings and `Graphics Preset` (`graphicsQuality` → `resolvedPreset`) telemetry in `DevDebugPanel` (`Perf`).
- **Walk & Precision Work Camera Feel (`apps/web/src/render/fpsController.ts`, `apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`, `apps/web/src/ui/SettingsModal.tsx`)**:
  - Added `mouseSensitivity` (`0.3×`–`2.5×`, default `1.0`, `hvac_mouse_sens`) scaling both Walk FPS mouse-look and Work `OrbitControls.rotateSpeed`.
  - Walk Mode requests Pointer Lock immediately on first desktop yard click with instant drag-look fallback; guarded `Escape` in `App.tsx` with a `260 ms` post-exit window so releasing Pointer Lock never accidentally pops Settings.
  - Precision Work Mode adds camera-relative screen-space `WASD`/Arrow panning (zero per-frame allocations, clamped to focus zone bounds), Middle-Mouse rotate (preventing Windows autoscroll), Right-Click pan, Scroll Zoom, and Left-Click micro-jitter camera restore (`<= 6 px`).
  - Exposed `setGraphicsQuality`, `setMouseSensitivity`, and live `cameraTarget` / `resolvedPreset` on `window.__SIM_DEBUG__` and `DebugStats`.
- **Dedicated `Wind / Outdoor Breeze` Audio Sub-Bus (`apps/web/src/audio/synthEngine.ts`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`)**:
  - Decoupled `windSrc` onto `windBusGain` (`windSrc -> 260 Hz BP (Q=0.7) -> 520 Hz LP -> windPresetGain -> windBusGain -> masterGain`), lowered baselines (`suburban: 0.028`, `rooftop: 0.065`, `workshop: 0.008`), added persisted `windVolume` (default `0.15`, `hvac_vol_wind`) and `windMuted` (`hvac_wind_muted`) with inline quick-mute toggle directly beneath `Unit / Fan Noise`, and exposed `Wind Bus` in `DevDebugPanel` (`Perf`).
  - Hard-zeroed `fanGain`, `fanModGain`, and (when stopped) `humGain` to exact `0` whenever `fanRpm < 5`, muted, or on the Main Menu.

### Fixed
- **Viewport-Pinned HUD Stability (`apps/web/src/styles.css`)**:
  - Pinned `.app-shell`, `.viewport-pane`, `.canvas-mount`, `.canvas-mount canvas` (`width/height: 100% !important`), `.hud-top-region`, and `.hud-bottom-stack` strictly to `100vw × 100dvh` with `overflow: hidden` so Three.js inline canvas dimensions can never clip `.cam-rail`, `.hud-top-right`, `TutorialCoach`, or the bottom Tool Dock.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`266.41 kB` gzipped main JS, `26.64 kB` CSS, `83.70 kB` worker; built in `2.27 s`).
- `npm run test:e2e`: **4/4 Playwright E2E tests passed** (`31.2 s`):
  - Test 1 — Full End-to-End Service Call (`OB-03` Weak Cap + Pitted Contactor + `v0.9.5` badge): **PASS** (`10.1 s`).
  - Test 2 — `WEBGL_lose_context` Recovery: **PASS** (`3.3 s`).
  - Test 3 — Zero Soft-Locks (`OB-01`–`OB-04` & `LAB-01`–`LAB-04`) + `Unit / Fan Noise` Bus: **PASS** (`3.7 s`).
  - Test 4 — `v0.9.5` Work Mode `W/S/A/D` Pan + Clamping, 4-Tier Graphics Presets (`Potato`/`Performance`/`Balanced`/`Max` + `Performance` DC `<= 45`), Full HUD Strict Viewport Bounds (`Disc` & `Elec Bay` at `1280×800` & `390×844`), `Wind / Outdoor Breeze` Default `15%` + Persistence + Zero-Leak (`liveFanGain === 0`, `liveWindGain === 0`): **PASS** (`12.7 s`).
- Live visual & budget QA (13 screenshots across `1280×800` desktop & `390×844` mobile at `http://localhost:5173/?debug=1`):
  - Console / Page / Network errors: **0 / 0 / 0** (`14/14` SFX loaded).
  - Draw calls (`<= 45` steady-state target): Mobile `390×844` (`performance`): **9 DC** Main Menu, **15 DC** Disc, **21 DC** Elec Bay; Desktop `1280×800`: **18 DC** Walk, **19 DC** Disc, **31 DC** Meter (`Max`), **36 DC** Elec Bay (`Potato`/`Performance`), **38 DC** Elec Bay (`Balanced`/`Max`, brief `51 DC` spike only on single demand-driven shadow rebuild frame), **44 DC** Unit Exterior (`Balanced` w/ pad & bag contact shadows).
  - Triangles (`<= 25,000` ceiling): **8,106** Main Menu; **15,834–21,356** Play views (peak `21,356 <= 25,000`).
  - Confirmed visually: clear `Potato` → `Balanced` → `Max` progression (IBL metallic/phenolic contrast, horizontal brushed aluminum capacitor grain, feathered pad/bag contact shadows, razor-sharp decals, subtle emissive LCD glow on `Max` with zero smear), updated Walk/Work hints, `Settings` (`Auto | Potato | Performance | Balanced | Max`, `Unit / Fan Noise 35%`, `Wind / Outdoor Breeze 15%`, `Mouse Sensitivity 1×`), and 100% visible, non-clipping HUD (`overflowX: false`) on both desktop and mobile.

## [0.9.0] - 2026-12-24

### Added
- **5th Mixer Bus `equipmentGain` ("Unit / Fan Noise") (`apps/web/src/audio/synthEngine.ts`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`)**:
  - Routed scroll compressor hum and condenser fan airflow onto a dedicated `equipmentGain` bus connected to `masterGain` (default `35%`, persisted via `hvac_vol_equip` / `hvac_equip_muted`), leaving all tool clicks, latches, and continuity beeps crisp on `sfxGain`.
  - Softened fan airflow EQ (`290 Hz` bandpass, `Q = 0.55`, plus `950 Hz` lowpass roll-off) while keeping `fanModGain.gain` strictly `0` when stopped or on the Main Menu.
  - Added `Unit / Fan Noise` slider with inline quick-mute toggle (`Mute` / `On`) in `SettingsModal.tsx` and exposed `equipmentVolume`, `equipmentMuted`, and `liveFanGain` in `AudioDiagnostics` and `DevDebugPanel` (`Perf` tab).
- **PWA Offline Cache (`apps/web/public/sw.js`, `apps/web/src/main.tsx`)**:
  - Added lightweight Cache-First Service Worker (`fieldcraft-3d-v0.9.0`) precaching `'/'`, `'/index.html'`, and all 14 audio SFX files, runtime-caching static assets with an LRU cap (`<= 60` entries), clearing old caches on `activate`, and skipping non-GET, cross-origin, and Vite HMR/dev requests.
  - Registered `'/sw.js'` on `window.load` with `{ updateViaCache: 'none' }` and requested persistent storage (`navigator.storage?.persist?.()`).
- **Hero Realism Close-Up Pass & E2E Test Suite (`carrierSplitAc.ts`, `verletCable.ts`, `textures.ts`, `meterActor.ts`, `tests/e2e/vertical-slice.spec.ts`)**:
  - Upgraded Eaton C25 contactor, brushed 45/5 µF dual-run cap with sidewall decal & 4-3-2 blades, NEMA 3R disconnect hood/dead-front/hasp/conduit connector, 10/12/18 AWG harness with crimp boots, inline 3A ATC fuse holder, winged wire nuts, galvanized grounding lug, tapered split True-RMS clamp jaws, smoothed Service Van tires, and elevated disconnect tutorial beacon (`-0.66, 1.08, -0.44`).
  - Added Playwright E2E suite (`npm run test:e2e`, `playwright.config.ts`, `tests/e2e/vertical-slice.spec.ts`) and lightweight QA helpers on `window.__SIM_DEBUG__` inside `apps/web/src/App.tsx` (`sendCommand`, `startCareer`, `loadTicketById`, `getInvoice`, `getAppVersion`, `getAudioDiagnostics`).

### Fixed
- **Responsive HUD & `Disc` / `Meter` Layout (`apps/web/src/App.tsx`, `apps/web/src/styles.css`)**:
  - Wrapped `.hud-top-stack` + `TutorialCoach` inside `.hud-top-region` so the coach always flows cleanly beneath wrapped camera/status controls across `1280×800`, narrow `~800px` desktop (including widened `🔒 LOTO` badge), and `390×844` mobile without clipping `⚙`.
  - Moved `mode-hint-pill` into `.hud-bottom-stack` flow above `.hud-bottom-row` so `PRECISION WORK` never overlaps multi-row `.bag-controls` when `Tap: RED` and `L: Schematic` are active at `~800px`.
- **WebGL Context-Loss Recovery Loop (`apps/web/src/render/sceneManager.ts`)**:
  - Fixed `handleContextLost` so stale `webglcontextlost` events fired when calling `forceContextLoss()` on the old canvas never re-trigger recovery and exhaust `rebuildCount`; detaches canvas listeners, disposes old `OrbitControls`/`renderLists`/`shadow.map`, rebuilds cleanly, and rebinds controls/listeners.
- **60A Disconnect Closed-Door Handle Clearance (`apps/web/src/render/appliances/carrierSplitAc.ts`)**:
  - Replaced deepened solid enclosure with a hollow 4-wall perimeter rim (`+0` DC) and recessed pull-out travel (`0.023`↔`0.072`) so the closed door sits flush with zero `ON/OFF` handle poke while keeping the dead-front shield, 4 mechanical lugs, and clickable `DL1/DL2/L1/L2` pins fully exposed when open.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`259.90 kB` gzipped main JS, `26.38 kB` CSS, `83.70 kB` worker; built in `2.22 s`).
- `npm run test:e2e`: **3/3 Playwright E2E tests passed** (`16.3 s`):
  - Test 1 — Full End-to-End Service Call (`OB-03` Weak Cap + Pitted Contactor): **PASS** (`8.6 s`).
  - Test 2 — `WEBGL_lose_context` Recovery: **PASS** (`3.1 s`).
  - Test 3 — Zero Soft-Locks (`OB-01`–`OB-04` & `LAB-01`–`LAB-04`) + Equipment Audio Bus (`Unit / Fan Noise` slider & quick-mute persistence): **PASS** (`3.4 s`).
- Live visual & budget QA (15 views across `1280×800` desktop & `390×844` mobile at `http://localhost:5173/?debug=1`):
  - Console / Page / Network errors: **0 / 0 / 0** (`14/14` SFX loaded).
  - Draw calls (`<= 45` target): **9** (Main Menu), **15–36** (Play views; `Disc` views `16–18`).
  - Triangles (`<= 25,000` ceiling): **8,106** (Main Menu), **16,238–24,468** (Play views; peak `<= 25,000`).
  - Confirmed visually: realistic Eaton C25 contactor, brushed 45/5 µF cap with curved sidewall decal & 4-3-2 spades, inline 3A ATC fuse holder, winged wire nuts, galvanized bonding ground lug, tapered split True-RMS clamp jaws with zero Carrier nameplate overlap, chrome gauge bezels & aligned flare nuts, rounded Service Van tires, tutorial beacon cleanly above sloped disconnect hood, flush closed disconnect door (zero handle poke), exposed `DL1/DL2/L1/L2` lugs & LOTO padlock when open, full HUD intact on desktop & mobile (`overflowX: false`), and working `Unit / Fan Noise` slider + quick-mute + `Perf` tab telemetry (`Equip Bus: 35%`, `Live Fan Gain: 0.033`).

## [0.8.0] - 2026-12-24

### Added
- **Tactile Fastener & Panel Animations (`apps/web/src/render/appliances/carrierSplitAc.ts`, `apps/web/src/render/toolBagActor.ts`, `apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`)**:
  - Pre-allocated zero-GC per-screw animation state inside the existing `screwInstMesh` (**`+0` draw calls**): helical CCW spin + axial extraction along the exact socket normal (**`1.2 s` manual driver / `0.35 s` M12 impact driver**), followed by a smooth cubic-out parabolic arc directly into the next open slot on the magnetic tray (reversed on reinstall).
  - Added `CarrierSplitAcRig.getSettledTrayMask()` synced into `ToolBagActor.update(...)` so tray screws appear only once each flying screw lands, eliminating duplicate mid-flight screws.
  - Replaced direct linear panel lerp with a **2-stage electrical access cover lift-and-lean transition** (Stage 1: lift clear of sheet-metal flange tabs; Stage 2: parabolic arc/flip face-up beside the unit) plus damped **rattle feedback** (`triggerPanelRattle`) when clicking a bolted `elec` or `top` panel.
- **Touch-First 3× Magnifying Loupe (`apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`)**:
  - Pointer/touch long-press (`> 180 ms`, canceled if moved `> 8 px` before firing) in Work Mode while holding probes, nut driver, or pliers pauses orbit rotation and activates a floating **`128×128 px` circular 3× magnifying loupe** offset **`72 px` above the pointer/thumb** with crosshair reticle, `3×` badge, and aimed target label.
  - Backed by a lazily allocated, reusable **`256×256` `WebGLRenderTarget`** + secondary `PerspectiveCamera` (exact 3× optical FOV) and reusable `Uint8Array` pixel buffer rendered **only while actively dragging** (`0` GPU cost when idle). Explicitly disposed on teardown and `webglcontextlost` recovery.
  - Added `getLoupeState()` and `setLoupePreview(...)` QA helpers to `window.__SIM_DEBUG__`.
- **Diegetic Pocket Reference Cards (`apps/web/src/ui/ServiceTabletModal.tsx`, `apps/web/src/styles.css`)**:
  - Added `Pocket Cards` tab inside the Field Service Tablet with 5 compact, laminated-style trade cards: **1. Ohm's & Watt's Law**, **2. C-S-R Winding Math**, **3. 4-3-2 Dual-Run Cap Guide**, **4. Superheat & Subcooling Matrix (Dew vs. Bubble)**, and **5. NFPA 70E Live-Dead-Live Steps**.
  - Resets `.tablet-body` `scrollTop = 0` on every tab switch and disables/locks the tab when `ticket.examConstraints?.disableCheatSheet` is true.

### Changed
- Synced `README.md`, `docs/ROADMAP_AND_STATUS.md`, `docs/3D_MODELING_AND_UX_STANDARDS.md`, and `apps/web/src/data/patchNotes.ts` (`APP_VERSION = '0.8.0'`) to accurately reflect the complete Carrier 24SCA536 vertical slice (including checking off the previously shipped 3D multimeter & manifold item).

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`256.09 KB` gzipped main JS, `5.99 KB` gzipped CSS, `83.70 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`, `14/14` SFX loaded)**.
  - **Main Menu**: `v0.8.0 • Patch Notes` badge & featured `LATEST UPDATE` modal verified; **`DC = 9`** (`131–170 FPS` desktop & mobile).
  - **Tactile Screws & Panel**: Bolted cover click triggered fastener guard toast; removing `SCREW_ELEC_1..4` animated into magnetic tray (**`DC = 24–25`**, `124–143 FPS`); unbolted cover lifted & flipped face-up revealing OEM wiring diagram.
  - **3× Magnifying Loupe**: Real pointer hold (`> 220 ms`) + drag activated `128×128 px` circular loupe `72 px` above pointer with crisp upright magnified 3D view; released cleanly (`display: none`). Textures allocated lazily once (`20 → 22`) and remained strictly flat at **`22`** across repeated toggles (zero leak).
  - **Pocket Cards**: All 5 cards rendered cleanly with `.tablet-body` scroll reset to top and **`0` horizontal overflow** on desktop (`714 px` grid in `757.33 px`) and `390×844` mobile (`302.67 px` single-column stack in `346 px`).
  - **Mobile `390×844` Play HUD**: **`DC = 19`**, `148–163 FPS`, `0` overflowing buttons.

## [0.7.1] - 2026-12-22

### Added
- **Hardware-Aware Auto-Detect & Customizable LOD System (`apps/web/src/render/hardwareProfile.ts`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/render/appliances/carrierSplitAc.ts`, `apps/web/src/render/toolBagActor.ts`, `apps/web/src/render/menuEnvironment.ts`, `apps/web/src/render/sceneManager.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`, `apps/web/src/App.tsx`, `apps/web/src/data/patchNotes.ts`)**:
  - Safely inspects WebGL renderer info, CPU cores, device RAM, and mobile pointer heuristics to classify hardware (`low` / `medium` / `high` / `ultra`) and pick an ideal `Auto` LOD multiplier.
  - Added persisted **`LOD Detail Preset`** (`Auto` / `Low` / `Medium` / `High` / `Ultra` / `Custom`, `hvac_lod_mode`) and **`LOD Detail Distance`** slider (`50%`–`200%`, `hvac_lod_scale`) inside `Settings → Gameplay & Display`, plus a `Detected Hardware` summary card and live `Hardware` / `LOD Scale` rows in `DevDebugPanel`.
  - Scaled culling distances across `bayLight`, `terminalInstMesh`, `ferruleInstMesh`, `screwInstMesh`, distant condenser fins, tiny tray screws, and Main Menu dust motes (`Ultra` / `200%` disables culling completely). Bumped `APP_VERSION` to `'0.7.1'`.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed**.
- `npm run build`: clean Vite bundle (`251.02 KB` gzipped main JS, `5.37 KB` gzipped CSS, `83.70 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**.
  - **Patch Notes**: Main Menu pill & hero banner verified at **`v0.7.1`**.
  - **Hardware Auto-Detect**: Detected **`HIGH • AMD Radeon (16 cores, 16 GB RAM)`** → `auto @ 1.45×` (`DC = 9`, `95–102 FPS`).
  - **Live LOD Switching**: Verified `Low` (`low @ 0.55×`, dust motes hidden, `DC = 7–8`), `Ultra` (`ultra @ 2.00×`, `Full`), `Custom` slider `135%` (`custom @ 1.35×`), and clean restore to `Auto`.
  - **Mobile `390×844`**: Clean `Settings` layout with zero overflow (`DC = 9`, `236 FPS`).

## [0.7.0] - 2026-12-22

### Added
- **Steam-Style Main Menu Version Badge & Patch Notes Hub (`apps/web/src/data/patchNotes.ts`, `apps/web/src/ui/PatchNotesModal.tsx`, `apps/web/src/ui/MainMenu.tsx`, `apps/web/src/App.tsx`, `AGENTS.md`)**:
  - Added bottom-left `v0.7.0 • Patch Notes` pill on the Main Menu opening a Steam-inspired Update & Patch Notes modal (`LATEST UPDATE` hero banner, color-coded `NEW`/`FIX`/`PERF`/`AUDIO`/`3D`/`EDU` badges, and collapsible older release history).
  - Updated `AGENTS.md` to require updating `apps/web/src/data/patchNotes.ts` alongside `docs/CHANGELOG.md` on every notable update.
- **Zero-Penalty Safe Mistake Labs (`packages/schema/src/index.ts`, `packages/catalog/src/tickets/onboardingTickets.ts`, `packages/sim-career/src/careerEngine.ts`, `apps/web/src/worker/sim.worker.ts`, `apps/web/src/ui/ServiceTabletModal.tsx`)**:
  - Added `JobTicket.isMistakeLab` and 4 guided `$0`-penalty drills (`LAB-01` Live-Ω ceramic fuse pop, `LAB-02` `L1+L2` clamp flux cancellation, `LAB-03` Ghost Voltage `10 MΩ` vs. `LoZ`, `LAB-04` unisolated cap skew & safe bleed) launchable from `Tablet → Dispatch / Sandbox`.
  - Enforced strict zero fines/callbacks/trust-loss for Mistake Lab tickets in `calculateJobInvoice` (verified with new Vitest benchmark) and unlocked Fieldpiece SC680 `LoZ` + clamp jaw freely during labs.
- **Split-the-System Hypothesis Checks & Fading Scaffolds (`apps/web/src/ui/TutorialCoach.tsx`, `apps/web/src/styles.css`)**:
  - Added interactive diagnostic reasoning checks on `OB-02`, `OB-03`, and `OB-04` triggered right after key measurements with immediate physics feedback.
  - Added automatic **Fading Scaffolds** across onboarding (`OB-01` & Labs: `Full` → `OB-02`: `Assisted` with on-demand 8s beacon → `OB-03`: `Light` → `OB-04`: `Solo Prep`).

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **27/27 unit tests passed** (including zero-penalty Mistake Lab invoice test).
- `npm run build`: clean Vite bundle (`249.10 KB` gzipped main JS, `5.37 KB` gzipped CSS, `83.70 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**.
  - **Steam-Style Patch Notes Hub**: Bottom-left `v0.7.0 • Patch Notes` pill (`DC = 9`, `Geometries = 9`), featured `LATEST UPDATE` banner, color-coded tags, collapsible older history, and clean `Esc` close.
  - **Fading Scaffolds**: Verified `OB-01` (`Full`), `OB-02` (`Assisted`), `OB-03` (`Light`), and `OB-04` (`Solo Prep`).
  - **Split-the-System Hypothesis Check (`OB-03`)**: Triggered after probing `L1↔T1` (`23.0 V` drop); verified red feedback on wrong choice & green confirmation on correct answer (`DC = 34`, `77–78 FPS`).
  - **Zero-Penalty Safe Mistake Lab (`LAB-01`)**: Launched from `Tablet → Dispatch / Sandbox`; Black Box displayed `SAFE MISTAKE LAB ($0 Penalty)` + green `$0 Safe Mistake Lab` chip and auto-advanced to Step 3 (`lab_fuse_replaced`) (`DC = 29–30`, `67–92 FPS`).
  - **Mobile `390×844` Main Menu**: `DC = 9`, **`127 FPS`**, zero horizontal overflow, `~140px` clearance between version pill and music pill.

## [0.6.0] - 2026-12-22

### Fixed / Added
- **Zero-Buzz Main Menu & Post-Disconnect Audio Fix (`apps/web/src/audio/synthEngine.ts`, `apps/web/src/ui/DevDebugPanel.tsx`)**:
  - Root cause fixed: `this.fanModGain.gain.value` started at `0.012` feeding continuously into `this.fanGain.gain`, creating audible buzzing even when `fanGain` was `0` (on Main Menu and after pulling the 60A disconnect!). Now initializes to `0`, scales strictly with `fanNorm` (drops to `0` below `5 RPM`), mutes jobsite ambience completely on Main Menu (`ambScale = 0`), zeroes `Suburban Yard` drone, and exposes `machineAudioActive` in `AudioDiagnostics`.
- **Performance, Loading Screen, Lazy Jobsite Init, Shader Pre-Compile, LODs & Graphics Quality (`apps/web/src/render/sceneManager.ts`, `apps/web/src/render/appliances/carrierSplitAc.ts`, `apps/web/src/render/toolBagActor.ts`, `apps/web/src/ui/LoadingScreen.tsx`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/App.tsx`)**:
  - Lazy-loads the Carrier condenser, tool bag, meter, manifold & beacon strictly on entering Play mode (`ensureJobsiteReady()` + `renderer.compile()` warm-up) behind a branded `LoadingScreen.tsx` with field pro-tips.
  - Added dirty-flag GPU upload guards for screw/tray/visual-mode updates, zero-GC hoisted vectors, distance-based interior LOD culling (`bayLight`, `terminalInstMesh`, `screwInstMesh`), `12 Hz` throttled Walk-mode raycasting, `~5 Hz` passive React snapshot throttling, `GraphicsQuality` presets (`Auto`/`Low`/`Medium`/`High`, `hvac_gfx_qual`), and adaptive DPR safeguard (`< 28 FPS` for `> 2.5 s`).
- **Guided Tutorial v2 (`apps/web/src/ui/TutorialCoach.tsx`, `apps/web/src/render/tutorialBeacon.ts`, `apps/web/src/ui/glossary.ts`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/styles.css`)**:
  - Added pulsing click-through **3D Target Beacon** (`1` DC, `depthTest: false`), **single-action live micro-steps**, **one-click `Show Me`** camera focus on every step, **Live Reading Translator** (plain-English meter & superheat explanations), **14-term auto-peek trade glossary chips**, and **`Guided ON / Pro OFF`** toggle (`hvac_guided`, `Apprentice` defaults ON, `Master` defaults OFF).
- **Progressive Multi-Trade Academy Roadmap & Electrical Track (`docs/ROADMAP_AND_STATUS.md`)**: Documented the 5-stage progression starting with a dedicated **Stage 0 Shop Electrical Training Bench** (`VAC/VDC/mV/Ω/CONT/µF/A~`, hopscotch drops, ladders, ghost voltage/LoZ, clamp flux, cap bleed) → **Stage 1 Hot-Side / Millivolt** → **Stage 2 Basic Coolers / 120V** → **Stage 3 Split AC & Furnaces / 240V+24V** → **Stage 4 Walk-Ins / Ice Machines / 460V 3-Ph RTUs**, plus future tutorial polish items (Diagnostic Hypothesis Checks, Safe Mistake Labs, Fading Scaffolds, and Diegetic Pocket Reference Cards).

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **26/26 unit tests passed**.
- `npm run build`: clean Vite bundle (`241.28 KB` gzipped main JS, `4.43 KB` gzipped CSS, `82.20 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**.
  - **Main Menu Lazy Load & Zero Buzz**: `Geometries: 9` (jobsite not built until Play), `DC: 9`, **`77 FPS`**, `Menu Music: PLAYING (horizon)`, **`Machine Audio: SILENT`**.
  - **Play & Post-Disconnect Silence**: Running **`92 FPS`** (`DC: 30`, `Machine Audio: ACTIVE`); post-disconnect (`Fan RPM: 0 RPM`) **`89 FPS`** (`DC: 15`, **`Machine Audio: SILENT`**).
  - **Guided Tutorial v2**: Verified 3D pulsing target beacon, live single-action micro-steps, `? Contactor` glossary chip inline definition, `Show Me` camera focus glide, Live Reading Translator on `OB-03` (`23.0 VAC` pitted contactor drop explanation), `Graphics Quality` presets, `Guided ON / Pro OFF` toggle, and clean Mobile `390×844` layout (**`126 FPS`**, **`26` DC**, zero overflow/overlap).

## [0.5.3] - 2026-12-22

### Fixed / Upgraded
- **Grounded Pad Service Rig & Tank Wall-Clipping Fix (`apps/web/src/render/manifoldActor.ts`, `apps/web/src/render/fpsController.ts`, `packages/catalog/src/appliances/carrierSplitAc.ts`)**:
  - Added a grounded dark rubber Pad Service Rig Mat flush on the lawn (`y = -0.069`), moving the Digital Charging Scale + Refrigerant Tank forward (`z = -0.28`, >10 cm clear of house wall `z = -0.495`), Vacuum Pump + Micron Gauge (`z = -0.04`), and Recovery Machine (`z = +0.16`, >22 cm clear of flipped cover). Rerouted the yellow hose to the vacuum intake tee and updated `SERVICE_RIG_AABB` + `cameraPresets.gauges` framing.
- **True Hose-Coupled Needles & Clickable Manifold Quick-Couplers (`manifoldActor.ts`)**:
  - Expanded `rigBtnInst` from `4 → 6` instances (`+0` extra DC!) adding clickable blue/red hose quick-couplers directly on the manifold bottom flare fittings (`service_port`, toggling hose connection to the 7/8" & 3/8" valves).
  - Gauge needles now rest at **`0 psig`** (`UNHOOKED`) until each hose connects, then sweep smoothly up to live system pressures. Added diegetic bottom-bar action prompts (`CLICK BLUE/RED FITTINGS OR VALVES TO HOOK HOSES` → `CLICK BLUE OR RED HANDWHEEL TO PURGE HOSES` → live `SLT | LLT | ΔT`).

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **26/26 unit tests passed**.
- `npm run build`: clean Vite bundle (`235.52 KB` gzipped main JS, `3.93 KB` gzipped CSS, `82.20 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800`): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**. Verified **zero wall/cover clipping** with all 3 pad rig stations flush on the rubber mat; unhooked gauges rest at **`0` / `UNHOOKED`** (`CLICK BLUE/RED FITTINGS OR VALVES TO HOOK HOSES`); hooking suction & liquid hoses swept needles to **`107 psig` (`Sat 40°F`)** and **`337 psig` (`Sat 108°F`)** with `CLICK BLUE OR RED HANDWHEEL TO PURGE HOSES`; clicking the blue star-wheel triggered `MANIFOLD_PURGE` revealing live `SLT 50.9°F | LLT 97.0°F | ΔT 0.0°F`. Draw calls: **`31` DC** `Gauges`, **`45` DC** `Walk` side view with all tools & open bay (`48` DC `Unit` full frustum, well under `60` hard ceiling).

## [0.5.2] - 2026-12-22

### Added / Changed
- **Microsoft Flight Simulator–Style Main Menu Soundtrack (`apps/web/src/audio/flightSimMusic.ts`)**:
  - Created `FlightSimMusicEngine` (`Horizon`), an original generative 90 BPM uplifting cinematic ambient-orchestral cue using pure Web Audio API (zero external audio files): 4.2 s stereo concert hall reverb, dotted-eighth/quarter stereo ping-pong delay, soft limiter warmth curve, 16-bar A/B progression (`Dmaj9 → Bm9 → Gmaj9#11 → A6add9/Asus4 | Bm11 → F#m7add11 → Gmaj9 → Em9/Asus4`), swelling orchestral string pads, expressive felt-piano lead melody, silky pulsing 8th-note marimba/synth arpeggio (no club drums), warm sub-cello bass, Section B French horn legato counter-melody, and soft airy shimmer.
- **Preserved `gothHouseMusic.ts` & Dual-Theme Menu Music Switcher (`apps/web/src/audio/synthEngine.ts`, `apps/web/src/storage/careerDb.ts`, `apps/web/src/ui/MainMenu.tsx`, `apps/web/src/ui/SettingsModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`, `apps/web/src/App.tsx`)**:
  - Kept `gothHouseMusic.ts` completely intact for alternate/future menus.
  - Added `MenuMusicTheme = 'horizon' | 'goth_house'` (default `'horizon'`, persisted under `localStorage` key `hvac_menu_music`), lazy per-theme engine instantiation with clean live crossfade switching in `Settings → Menu Soundtrack` (`Horizon (Sim)` / `Goth House (Alt)`), dynamic Main Menu pill label (`♪ Horizon • On` / `♪ Goth House • On`), and `musicTheme` readout in `DevDebugPanel` (`Perf`).

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **26/26 unit tests passed**.
- `npm run build`: clean Vite bundle (`235.10 KB` gzipped main JS, `3.93 KB` gzipped CSS, `82.20 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**. Verified default `♪ Horizon • On` (`PLAYING (horizon)`, `Audio Unlocked: YES (running)`, `14/14` SFX, `DC = 9`), live switch to `Goth House (Alt)` (`PLAYING (goth_house)`, `♪ Goth House • On`) and back to `Horizon (Sim)`, clean stop on `Start Career` (`stopped (horizon)`) & resume on `Esc → Main Menu` (`PLAYING (horizon)`), and clean mobile `390×844` Settings layout (`55 FPS`, `DC = 9`, zero overflow).

## [0.5.1] - 2026-12-22

### Fixed / Upgraded
- **Condenser Fan Complete Stop on Disconnect (`apps/web/src/worker/sim.worker.ts`, `apps/web/src/audio/synthEngine.ts`, `apps/web/src/render/appliances/carrierSplitAc.ts`)**:
  - Replaced pure exponential coast-down (`tau = 3.2 s`, which never hit `0` and left fan blades creeping) with aerodynamic + Coulomb bearing-friction deceleration (`(fanRpm / 1.8 + 185) * dtSec`, snapping to exact `0 RPM` below `8 RPM`). Reaches a dead stop within ~2.3 s of pulling the 60A disconnect.
  - Zeroed fan airflow audio gain cleanly below `5 RPM` and stopped blade mesh rotation below `0.5 RPM`.
  - Added Vitest benchmark verifying `fanRunning === false`, `compRunning === false`, and `fanCurrentAmps < 0.01` when `disconnectClosed: false`.
- **Real Open Circular Top Fan Shroud & Perimeter U-Coil Fins (`apps/web/src/render/appliances/carrierSplitAc.ts`)**:
  - Replaced the solid top `BoxGeometry` slab with a genuine circular-cutout `THREE.ExtrudeGeometry` shroud (`0.81 × 0.81 m`, `Ø0.69 m` centered hole), relocated the instanced condenser fins (`36` plates) into a hollow 3-sided perimeter U-coil, added the PSC motor shaft collar, and brightened/widened the 3-blade swept aluminum prop so looking down through the concentric grille rings reveals the blades, motor, fins, and scroll compressor clearly.
- **1-to-1 OEM Cover Wiring Schematic & Interactive 2D ANSI/NEMA Ladder (`apps/web/src/render/textures.ts`, `apps/web/src/ui/LadderSchematic.tsx`, `apps/web/src/ui/SchematicModal.tsx`, `packages/schema/src/index.ts`, `apps/web/src/worker/sim.worker.ts`)**:
  - Upgraded `LadderSchematic.tsx` (`460×350`) and the physical cover sticker (`768×960` vinyl decal) to match 1-to-1 with authentic Carrier 24SCA536 ANSI/NEMA layout: ganged 2-pole `DISC 60A`, 1P+shunt `CC1` with explicit `L2–T2` shunt bar, `COMP C/R/S + OL` + `45 µF HERM`, `OFM C/R/S` + `5 µF FAN`, `T1 40VA 240/24 VAC` transformer, S-wave `FU1 3A` fuse, `TSTAT Y`, `HPS 610`, `LPS 48`, `CC1` coil, wire color codes (`BK/RD/YL/BL/PR/OR/BR`), and shunt safety notice.
  - Wired `MARK_SCHEMATIC_OPENED` so `OB-02` Step 2 (`schematic_opened`) completes automatically when clicking the cover sticker or pressing `L`.
- **Guided Tutorial Coach Pop-Up (`packages/schema/src/index.ts`, `packages/catalog/src/tickets/onboardingTickets.ts`, `apps/web/src/ui/TutorialCoach.tsx`, `apps/web/src/ui/ServiceTabletModal.tsx`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`)**:
  - Added optional `why` & `actionHint` fields to `OnboardingStepDef` and authored concise real-world trade rationales for every step in `OB-01`–`OB-04`.
  - Built collapsible floating `TutorialCoach` showing **What To Do**, action hint, **Why Techs Do This**, progress bar, and closeout prompt.
- **Hollow Textured Tool Bag, 4 Recognizable Low-Poly Tools & Tablet OS Screen (`apps/web/src/render/toolBagActor.ts`, `packages/catalog/src/appliances/carrierSplitAc.ts`)**:
  - Added procedural 1200D Ballistic Cordura weave + amber double-stitching + zipper teeth + `FIELDCRAFT TECH-MC PRO` oval badge `CanvasTexture` (`bagBodyTex`, `bagFlapTex`) and a powered-on **FieldCraft OS** 3D tablet screen `CanvasTexture` (`tabletScreenTex`) with explicit disposal.
  - Replaced the solid bag body & 4 identical stretched boxes with a hollow UV-mapped U-shell and 4 distinct low-poly tool meshes (`5/16"` nut driver, Klein MM325 multimeter, Yellow Jacket dual-gauge manifold, Big Blu squeeze bottle) plus anti-slip rubber mat ribs and tighter `Bag` camera preset.
- **QA Polish Fixes (`toolBagActor.ts`, `styles.css`)**:
  - Repositioned the 3D FieldCraft OS tablet cleanly onto the right side of the expanded mat (`-0.20, 0.016, 0.875`) and tuned max flap swing (`1.62 rad`) so the open flap never clips the tablet.
  - Docked `.dev-overlay` cleanly above the bottom tool bar (`bottom: 84px`) on mobile (`≤ 720px`) so `?debug=1` never overlaps the `TutorialCoach` header.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, **26/26 unit tests passed**.
- `npm run build`: clean Vite bundle (`232.95 KB` gzipped main JS, `3.92 KB` gzipped CSS, `82.20 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50`)**. Verified `Fan RPM`: `825 RPM` → `93 RPM` immediately post-disconnect → **`0 RPM`** after ~4 s; Open Top Shroud clearly exposes blades/motor/compressor; 1-to-1 cover decal & `460×350` Ladder Modal verified (`MARK_SCHEMATIC_OPENED` advances `OB-02`); `TutorialCoach` verified on desktop & mobile (collapse/expand & step auto-advance); ALL views GREEN `≤ 45` DC (`9` DC Menu, `31` DC Walk, `35` DC Fan, `24` DC Bag open, `34` DC Elec Bay + Meter, `29` DC Gauges, `36` DC worst-case yard walk with both Meter & Manifold, `27` DC Mobile `390×844`).

## [0.5.0] - 2026-12-21

### Added / Upgraded
- **Multi-Waypoint Factory Wiring Harness & Tangent-Aligned Ferrules (`apps/web/src/render/verletCable.ts`, `apps/web/src/render/appliances/carrierSplitAc.ts`)**:
  - Upgraded `VerletCable` to accept arbitrary spline waypoint arrays (`CatmullRomCurve3`) and compute curve-tangent `ferruleQuat` rotation so every instanced white heat-shrink ferrule collar aligns flush along its conductor.
  - Separated `socketAnchors` (unique per `socketName`) from `terminalAnchors` (primary probe node IDs) so disconnect LOAD lugs never collide with or overwrite contactor `L1`/`L2` lugs.
  - Routed all 13 catalog conductors (`W_DISC_L1/L2` through the liquid-tight conduit whip; motor/comp/fan leads through the upper-left rubber grommet; 24V `Y`/`HPS`/`LPS`/`COIL_A`/`COIL_C` through the lower-right & lower-left bushings) plus ground bond (`W_GND_BOND`) and 24V fuse pigtails (`W_R_FUSE_IN`, `W_FUSE_OUT_STRIP`) — zero missing wires, zero mid-air shortcuts, zero metal clipping.
- **Carrier 24SCA536 & Service Van OEM Geometry Realism (`carrierSplitAc.ts`, `fpsController.ts`)**:
  - Added stamped horizontal louver ribs, top discharge orifice lip, 4 radial wire-grille cross-spokes, black PSC fan motor + 4 silver mounting nuts, and copper U-bend coil header bundle.
  - Control bay: 3 black rubber entry grommets, zip-tie loom saddles, splash-proof black inline ATC fuse holder, bonded green ground bracket, stepped Eaton C25 contactor with DIN ears & visible copper `L2–T2` shunt bar, contoured dual-run capacitor steel strap with rolled crimp rim & 3 black phenolic insulator bosses, and 24V barrier strip dividers + red/yellow wire nuts.
  - Compressor, valves & disconnect: 4 black rubber isolation feet, welded upper/lower shell seam rings, hex Fusite terminal fence, swept copper discharge tube with inline red `HPS` & blue `LPS` pressure switches, forged brass king valves with hex stem caps & flare nuts, Armaflex wall escutcheon, swaged copper cones on Sporlan C-083-S drier, sloped NEMA 3R disconnect hood, bottom 90° elbow, and molded T-handle pull grip.
  - Service Van & house: radiator grille, headlights, amber turn signals, cab side windows, wing mirrors, rear red taillights, silver alloy hubcaps, clapboard siding ribs, and white window cross mullions (all batched inside `staticBackdropParts`, `+0` extra DC!).
- **Tool Bag, 3D Multimeter & 3D Manifold Realism (`toolBagActor.ts`, `meterActor.ts`, `manifoldActor.ts`)**:
  - Sculpted Veto Pro Pac-style bag (pan base, amber piping, side pockets, D-rings, arched handle) and corner-bumpered rugged tablet.
  - Added ribbed rubber grips, **split True-RMS spring-loaded clamp jaws** + red thumb trigger, shrouded banana jacks, and probe handle finger-guard collars to `MeterActor` (stays `5` DC).
  - Upgraded `ManifoldActor` (stays `5` DC) with **5-lobe ergonomic star-grip** instanced handwheels, ribbed brass sight-glass collar, **knurled brass hex flare nuts** at both ends of all 3 hoses, finned Recovery Machine vents + mini dial, Vacuum Pump oil sight glass + gas ballast knob + brass intake tee, Micron Gauge bezel, and Scale readout bezel + domed refrigerant cylinder.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`219.08 KB` gzipped main JS, `3.45 KB` gzipped CSS, `77.64 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800`): **0 console errors, 0 page errors, 0 failed network requests (`50/50` HTTP OK)**. Verified **ALL views GREEN `≤ 45` DC**: Frame-1 Walk Mode `31` DC (`114 FPS`), Elec Bay + 3D Meter `35–40` DC (`109–119 FPS`), Gauges `28` DC (`116 FPS`), Valves `20` DC (`105 FPS`), Worst-Case Yard Walk (both Meter + Manifold + Van + Fence) **`38` DC** (`113 FPS`, `17,372` tris).

## [0.4.0] - 2026-12-21

### Added
- **First-Person Walk & Collision Controller (`apps/web/src/render/fpsController.ts`)**: Added `ControlMode = 'walk' | 'work'` with `WASD`/Arrows movement, `Shift` brisk walk, smooth `C` crouch (`1.62 m ↔ 0.88 m`), Pointer Lock mouse look + mouse drag-look fallback, smooth sliding AABB collisions (yard bounds, condenser/pad, deployed pad service rig, parked service van), subtle vertical head-bob, `grass`/`concrete` footstep triggers, and `setPoseFromCamera()` stand-up alignment.
- **Expanded Residential Backyard & Parked Service Van (`apps/web/src/render/appliances/carrierSplitAc.ts`)**: Batched an `18 × 18 m` lawn, full residential house wall with dark foundation skirt / roof soffit / recessed backyard window, concrete driveway + stepping walkway, cedar privacy fence, and a stylized white **FieldCraft HVAC/R Service Van** (sky-blue livery stripe, tires, amber roof beacon, brushed-aluminum ladder rack + extension ladder) straight into `staticBackdropParts` (`+0` extra draw calls!). Added a clickable yard-facing sliding cargo door (`CanvasTexture` with `FIELDCRAFT HVAC/R SERVICE` & `[E] VAN PARTS STOCK`, `+1` DC) opening the Service Tablet directly to `Van Parts`.
- **Hybrid Walk ↔ Precision Work Integration (`apps/web/src/render/sceneManager.ts`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`, `apps/web/src/ui/ServiceTabletModal.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`)**:
  - Desktop automatically enters `'walk'` mode on `Start Career`; mobile/touch automatically uses tap-to-focus `OrbitControls`.
  - Press `E` (or click a zone/button) to enter cursor-unlocked Precision Work Mode; press `Q` or `Tab` to stand back up and walk again. `Escape` cleanly releases Pointer Lock first without accidentally popping Settings.
  - Added subtle center `.fps-reticle`, `[E]` interaction prompt, minimal bottom hint pills (hidden on mobile/touch), `Walk [Q]` cam-rail button, `initialTab` prop on `ServiceTabletModal`, and `Control` + `Pos (m)` telemetry in `DevDebugPanel`.
- **Footstep Audio Synthesis (`apps/web/src/audio/synthEngine.ts`)**: Added gesture-gated `playFootstep(surface, crouched)` for soft grass brushing and crisp concrete taps.

### Fixed
- **Initial Walk Spawn Framing & Van Polish (`fpsController.ts`, `carrierSplitAc.ts`)**: Fixed the initial spawn yaw sign bug (`-0.48` → `+0.56` rad at `(1.65, 1.62, 2.85)`) so Frame 1 looks straight at the Carrier condenser, 60A disconnect, tool bag ring, concrete walkway, and parked Service Van. Pulled the van cleanly clear of the house wall (`vz = 2.82`), aligned its windshield tilt and tire contact with the driveway (`y = -0.036`), extended the walkway flush to the pad, and disposed `vanDoorTex` explicitly on teardown.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`218.11 KB` gzipped main JS, `3.45 KB` gzipped CSS, `77.64 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`0/50` failed)**. Verified Frame-1 Walk Mode spawn (`104 FPS`, **`30` DC**), `WASD` movement & condenser collision blocking, `C` crouch (`1.62 m ↔ 0.89 m`), `E` → Precision Work → `Q` stand-up round-trip, worst-case yard view with **both** 3D Meter & 3D Manifold deployed (**`30–39` DC** GREEN `≤ 45`), Service Van cargo door opening `Van Parts` tab, and automatic Mobile `390×844` touch orbit fallback (**`27` DC**, `128 FPS`, zero desktop HUD clutter, zero overflow).

## [0.3.0] - 2026-12-21

### Added
- **Purely 3D In-World Interactive Multimeter (`apps/web/src/render/meterActor.ts`)**: Magnetically hung beside the Carrier electrical bay (`-0.015, 0.37, 0.418`). Features a yellow/black protective holster, single combined faceplate + live backlit LCD `CanvasTexture` (`512×980`), clickable rotating rotary dial (`Left/Right-click` cycles modes skipping `LoZ` if locked), 4 instanced rubber function buttons (`CHK`, `BLD`, `ISO`, `CLM/FUSE`), and draped 3D red/black test leads snapping to exact terminal pins.
- **Purely 3D In-World Manifold Gauge Set & Pad Service Rig (`apps/web/src/render/manifoldActor.ts`)**: Hung on the right cabinet rim directly above the service valves (`0.44, 0.46, -0.28`, facing `+X`). Renders authentic Yellow Jacket 42004 blue/red compound analog dials with smooth painted sweeping yellow needles (or Fieldpiece SM482V 4-port digital LCD in Pro/Sandbox mode), instanced rotating blue/red handwheels, blue/red/yellow charging hoses, and ground-resting Recovery Machine, Deep Vacuum Pump, Micron Gauge, and Digital Scale + Refrigerant Cylinder with clickable status buttons.
- **Clickable Flip-Open OEM Wiring Schematic Pop-Up (`apps/web/src/ui/SchematicModal.tsx`)**: Removing the electrical cover now flips it face-up beside the unit so the real OEM wiring schematic sticker faces the player; clicking the sticker (or pressing `L`) pops up the live-tracking ANSI/NEMA 2D Ladder diagram synchronized with 3D leads and closes back to full-screen 3D (`Esc` / `×`).
- **Rugged Field Service Tablet (`apps/web/src/ui/ServiceTabletModal.tsx`)**: Added a clickable 3D rugged tablet on the rubber work mat (`toolBagActor.ts`) and keyboard hotkey `T` housing 5 tabbed apps (`Work Order`, `Van Parts`, altitude-aware `PT Chart`, `Dispatch / Sandbox`, and `Shop & Quiz`), resetting `scrollTop = 0` on tab switch.
- **Camera Presets (`packages/schema/src/index.ts`, `packages/catalog/src/appliances/carrierSplitAc.ts`)**: Added `'meter'` and `'gauges'` close-up presets and tuned `'electrical'` / `'valves'` framing.

### Changed / Optimized
- **Removed Docked Side/Bottom Panel & Heavy Top Bar (`apps/web/src/App.tsx`, `apps/web/src/styles.css`)**: Permanently removed `.side-pane`, `.top-bar`, and superseded `InstrumentPanel.tsx`, `HubModal.tsx`, and `CheatSheetDrawer.tsx`. Both desktop (`1280×800`) and mobile (`390×844`) now render a **100% × 100% full-screen 3D viewport** with slim translucent flex-stacked corner rails (`.hud-top-stack`, `.hud-bottom-stack`) that never overlap or clip `Fan` on narrow screens. Added keyboard shortcuts `T` (Tablet), `L` (Schematic when cover is off), `B` (Bag), and `1`–`4` (Driver / Meter / Gauges / Soap).
- **Aggressive Draw-Call Batching (`carrierSplitAc.ts`, `textures.ts`, `toolBagActor.ts`, `meterActor.ts`, `manifoldActor.ts`)**: Merged 7 static backdrop/structural meshes into 1 vertex-colored mesh, merged `basePan` into `mergedShell`, merged `topRim` + fan grille rings, combined Carrier nameplate + GHS A2L diamond into `frontCabinetDecal`, instanced brass service valves, merged work mat + magnetic tray dish, painted live LCD directly into `MeterActor`'s faceplate texture, painted smooth sweeping needles into `ManifoldActor`'s dial canvas, merged manifold + pad rig + cylinder into 1 mesh, and instanced the 2 manifold handwheels. Dropped worst-case full-frustum view (both Meter + Manifold deployed) from **`61` DC → `44` DC (GREEN `≤ 45`)**.

### Fixed
- **`ManifoldActor` Constructor Order**: Passed `inst` directly into `updateWheelMatrices(0, 0, inst)` inside `buildHandwheels()` to prevent an `undefined` `setMatrixAt` TypeError during scene init.
- **`MeterActor` LCD Bezel Z-Occlusion**: Removed the overlapping bezel box covering the combined faceplate+LCD canvas texture so the backlit sage-green LCD renders crisply.
- **`ManifoldActor` Hook Alignment**: Extended the vertical steel hanger rod to sit flush with the brass manifold block.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`213.59 KB` gzipped main JS, `3.18 KB` gzipped CSS, `77.64 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests (`50/50` HTTP OK)**. Verified **all views GREEN `≤ 45` DC**: Exterior `30` DC (`126 FPS`), Elec Bay + Meter `35` DC (`98 FPS`), Meter close-up `32` DC (`111 FPS`, razor-sharp LCD), Gauges close-up `27–28` DC (`106–118 FPS`, sweeping yellow needles), Worst-Case Full-Frustum `Unit` with both Meter + Manifold `44` DC (`133 FPS`), Mobile `390×844` Meter `20` DC (`144 FPS`, zero overlap & zero overflow). Verified `L` Schematic modal, `T` Service Tablet (all 5 tabs), and `14/14` SFX samples loaded.

## [0.2.2] - 2026-12-21

### Added
- **Dedicated Nocturnal 3D Workshop Environment (`apps/web/src/render/menuEnvironment.ts`)**: Built a standalone late-night HVAC Service Shop Bay / Diagnostic Workbench for the Main Menu matching the 114 BPM lo-fi ambient goth house soundtrack — dark sealed concrete floor, corrugated steel walls, twilight-indigo transom windows, unobstructed backlit `BAY 04 // NIGHT SHIFT` (`72°F  44% RH  24/7 DISPATCH`) status board, crimson rolling tool chest, oiled butcher-block workbench holding a Veto-style tool bag, dual-run capacitors, spare contactor, glowing `240.2 VAC` clamp multimeter LCD, backlit `118 / 342 PSI` manifold gauges, coiled copper tubing, chrome wrenches, blue vacuum pump, 3 refrigerant cylinders (`R-454B`, `R-410A`, recovery), breathing warm pendant lamp, and soft radial bokeh dust motes. Strictly batched via `mergeVertexColoredParts` into **9 draw calls**.
- **Scene Mode Isolation & Auto-Resize (`apps/web/src/render/sceneManager.ts`)**: Isolated `menuEnv.root` vs. `jobsiteGroup` (`rig.root` + `bagActor.root` + daytime lights), replaced `setMenuOrbit()` with `setSceneMode('menu' | 'play')`, swapped sky/fog/exposure cleanly between modes, early-returned `null` in raycast `getHit()` on menu screen, added `ResizeObserver` on the canvas container, and exposed `sceneMode` on `DebugStats` and `getSceneMode()` on `window.__SIM_DEBUG__`.

### Changed
- **Dedicated Full-Screen Main Menu Layout (`apps/web/src/App.tsx`, `apps/web/src/styles.css`, `apps/web/src/ui/MainMenu.tsx`, `apps/web/src/ui/DevDebugPanel.tsx`)**: Unmounted `.top-bar`, `.side-pane`, `.cam-rail`, `.bag-controls`, `.bag-drawer`, `.status-toast`, and hover tooltips whenever `screen === 'menu'`; silenced jobsite compressor/fan audio & transient cues on the Main Menu; added full-bleed `.app-shell.menu-screen` CSS rules; left-aligned the frosted menu card on desktop landscape so the workshop shines on the right while keeping it centered on mobile portrait; added `Scene` readout in `DevDebugPanel` `Perf` tab.

### Fixed
- **Menu Environment Visual Polish (`apps/web/src/render/menuEnvironment.ts`)**: After live screenshot inspection, moved upper-shelf parts bins outward and raised the `BAY 04 // NIGHT SHIFT` status board (`y = 1.98`) so nothing clips the text, replaced square point sprites with a procedural soft radial glow texture for dust motes, warmed/lifted workshop lighting, and pulled back desktop/mobile camera framing.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`206.61 KB` gzipped main JS, `2.97 KB` gzipped CSS, `77.64 KB` worker).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` desktop & `390×844` mobile): **0 console errors, 0 page errors, 0 failed network requests**. Verified full-screen Main Menu DOM isolation (`.top-bar`/`.side-pane`/`.cam-rail`/`.bag-controls`/`.status-toast` all `0`), **`Scene: menu` (`9` DC, `8,106` tris, `9` geometries, `8` textures, `100 FPS`)**, left-aligned desktop & centered mobile framing with zero overflow, seamless `Start Career` → `Scene: play` (`39` DC, `5,814` tris, `14/14` SFX loaded) and `Escape` → `Main Menu` round-trip.

## [0.2.1] - 2026-12-21

### Added
- **Developer / Debug Mode (`apps/web/src/ui/DevDebugPanel.tsx`)**: Collapsible floating monospace QA inspector toggled via Settings → `Developer / Debug Mode (F9)`, `F9`, `Ctrl+Shift+D`, or `?debug=1`.
  - **`Perf` Tab**: Live FPS, draw calls (color-coded to `≤ 45` target / `60` ceiling), triangles, geometries, textures, context-loss flag, viewport/DPR, audio context & decoded sample counts (`loaded/14`), fallback file list, and quick sim/SFX/context-loss test buttons.
  - **`Physics` Tab**: Live MNA & thermo summary plus scrollable `nodeVoltagesToGnd` list with explicit `NaN` detection.
  - **`QA` Tab**: One-click `Instant Open Bay`, `Instant Button Up`, `Clear All Faults`, `+$1,000 Cash`, `Unlock All Tools`, `Reset Save`, `OB-01`–`OB-04` jumps, and Black Box triggers.
  - **`Log` Tab**: Last 40 timestamped `SimCommand`s, events, and window errors with `Clear Log` and `Copy Debug JSON`.
- **Audio Diagnostics (`synthEngine.ts`)**: Added `getDiagnostics()` exposing `unlocked`, `ctxState`, `loadedCount`, `totalCount`, `failedFiles`, `musicRunning`, and `preset`.
- **`devMode` Setting (`careerDb.ts`)**: Persisted `hvac_dev` in `localStorage` and honored `?debug=1` query parameter.

### Changed / Optimized
- **Draw-Call Batching (`meshBatcher.ts`, `carrierSplitAc.ts`, `toolBagActor.ts`, `sceneManager.ts`)**: Slashed live WebGL draw calls from **`117` desktop / `94` mobile** down to **`39` exterior / `30` open Elec Bay (GREEN `≤ 45`)** by enabling demand-driven shadows (`shadowMap.autoUpdate = false`), adding `InstancedMesh` per-instance raycasting, batching 23 terminal pins, 8 hex screws, 13 ferrules, 4 pocket tools, 8 tray screws, and 6 soap bubbles into `InstancedMesh`es, and merging static cabinet/fan/compressor/valve/wire/bag geometries into vertex-colored meshes.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`201.61 KB` gzipped main JS, `2.87 KB` gzipped CSS).
- Live browser QA at `http://localhost:5173/?debug=1` (`1280×800` & `390×844`): **0 console/page errors**, **`14/14`** SFX samples decoded, **`30–39` draw calls** (GREEN `≤ 45`), **`5,642–5,814` triangles**, **`38–44` geometries**, **`11` textures**, all 25 MNA nodes finite (zero `NaN`), QA shortcuts (`Instant Open Bay`, `+$1,000`, `Unlock All Tools`), `Settings` toggle, `F9` hotkey, and mobile drawer overflow check all passed.

## [0.2.0] - 2026-12-21

### Added
- **Open-Licensed Realistic Sound Library (`apps/web/public/audio/sfx/`)**: Bundled 14 studio-recorded hardware/mechanical audio files (~1.39 MB total, documented in `ATTRIBUTION.md`): 8 MIT multi-sample MP3 sprites from `joshwcomeau/button-sounds` (`hi75-knob`, `guitar-toggle-on/off`, `lock-closed/open`, `sd-metallic`, `low-thumps`, `camera-latch`) and 6 CC0 Kenney clips (`clothBelt.ogg`, `metalClick.ogg`, `metalLatch.ogg`, `metalPot1.ogg`, `switch12.wav`, `click1.wav`).
- **Hybrid Audio & Jobsite Ambience Engine (`apps/web/src/audio/synthEngine.ts`)**: Added 4 mixer buses (`master`, `music`, `sfx`, `ambience`), lazy async sample decoding with random sprite variation and procedural fallback, multi-harmonic 60/120/180 Hz compressor hum, 3-blade BPF condenser fan airflow, and 3 ambient soundscapes (`Suburban Yard`, `Commercial Rooftop`, `Quiet Workshop`).
- **Lo-Fi Ambient Atmospheric Goth House Menu Music (`apps/web/src/audio/gothHouseMusic.ts`)**: Pure Web Audio API 114 BPM generative soundtrack (dark plate stereo reverb, tape saturation, vinyl crackle, muted deep-house kick, dusty hats, `Cm9 → Abmaj7 → Fm9 → G7#5b9` pads, sidechained sub-bass, dotted-eighth ping-pong delay plucks) crossfading automatically on Main Menu vs. active job.
- **Streamlined Main Menu (`apps/web/src/ui/MainMenu.tsx`)**: Minimal-text frosted glass menu over live slowly orbiting 3D Carrier 24SCA536 (`Start/Continue Career`, `Sandbox`, `Daily Call`, `Settings`, plus bottom-right music pill).
- **Escape Settings Menu (`apps/web/src/ui/SettingsModal.tsx`)**: Global `Escape`-key (and top-bar `⚙` button) Settings modal with Master/Music/SFX/Ambience sliders, Mute All, ambience preset selector, difficulty selector (`Apprentice` / `Journeyman` / `Master`), Okabe-Ito `CVD` toggle, `Main Menu` return, and `Export Save`.
- **Extended Settings Persistence (`apps/web/src/storage/careerDb.ts`)**: Persisted `masterVolume`, `musicVolume`, `sfxVolume`, `ambienceVolume`, and `ambiencePreset` in `localStorage`.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`196.04 KB` gzipped main JS, `2.43 KB` gzipped CSS, all 14 SFX files copied to `dist/audio/sfx/`).
- Live browser QA at `1280×800` and `390×844`: 0 console/decode errors, all 14 `/audio/sfx/*` requests returned HTTP 200 OK, Main Menu + goth house music pill verified, `Escape` Settings modal open/close/Main Menu return verified, mobile top bar (`⚙` included) wraps cleanly with zero horizontal scrollbar.

## [0.1.0] - 2026-12-21

### Added
- **Documentation & Governance Suite**: Added always-on workspace rule [AGENTS.md](../AGENTS.md), front door [README.md](../README.md), and structured docs (`ARCHITECTURE.md`, `PHYSICS_AND_COMPLIANCE.md`, `3D_MODELING_AND_UX_STANDARDS.md`, `ADDING_CONTENT_GUIDE.md`, `ROADMAP_AND_STATUS.md`, `CHANGELOG.md`) enforcing documentation-first edits and project quality gates.
- **Monorepo Scaffold & Contracts**: Configured npm workspaces (`packages/*`, `apps/*`), strict TypeScript base config, Vitest test runner, and `@hvac/schema` (domain types, runtime worker protocol, Zod validators).
- **Headless Physics & Career Kernels**:
  - `@hvac/sim-electrical`: Complex MNA AC/DC solver, Carrier 24SCA536 circuit, Pitco SG14 millivolt loop, virtual True-RMS DMM/clamp (10 MΩ vs 3 kΩ LoZ, live-Ω ceramic fuse rupture, parallel-load µF skew, L1+L2 clamp cancellation).
  - `@hvac/sim-thermo`: 3-parameter Antoine PT engine (R-410A, R-454B, R-32, R-404A, R-134a, R-290; Bubble/Dew + altitude shift), coupled vapor-compression cycle with frost/HPS/LPS/recovery/vacuum/decay hold/FLIR surface temps, EPA 40 CFR 84.102/84.106 leak-rate engine, and SNAP Rule 26 R-290 ceilings.
  - `@hvac/sim-career`: Workspace integrity auditor, Zero-Lockout invariant verifier, career/invoice/van stock economy, seeded Mulberry32 Daily Challenge generator, delayed callback engine, and 3-parameter FSRS scheduler.
- **Catalog (`@hvac/catalog`)**: Carrier 24SCA536 (`R-454B` A2L) and 24SCA436 (`R-410A`) definitions, 12 realistic faults, 4 guided onboarding tickets, baseline/mid/pro real-world tool catalog, and 20 cited quiz items.
- **3D Simulator App (`@hvac/web`)**:
  - Dedicated Web Worker simulation loop (`10 Hz` MNA + immediate event solve, `2 Hz` thermo + `4×` Time-Lapse).
  - Millimeter-accurate procedural Three.js `0.187.0` Carrier 24SCA536 assembly, procedural Canvas decals, elastic Verlet cables with Okabe-Ito `CVD` encoding, tactile 3D Tool Bag + magnetic tray, X-Ray & FLIR Ironbow modes, `window.__SIM_DEBUG__`.
  - Procedural Web Audio synthesizer (`< 12 KB`) with iOS silent-WAV unlock shim.
  - Responsive Preact HUD with interactive multimeter/manifold gauges, bidirectional 3D ↔ 2D ANSI/NEMA SVG ladder schematic, Cheat Sheet / PT Chart drawer, Career/Daily/Sandbox/Tool Shop/Quiz Hub modal, Black Box failure replay, and IndexedDB persistence + JSON export.

### Fixed
- **PSC Capacitor Wiring Topology**: Wired `CAP_C` to `T2` (shunted `L2`) rather than `T1` in `condenserCircuit.ts` and `carrierSplitAc.ts`, restoring exact resonant voltage (`372.1 V` healthy / `333.7 V` pitted) and phase shift (`92.7°` healthy / `117.7°` weak).
- **Schema Exports**: Re-exported Zod validators from `packages/schema/src/index.ts`.
- **Browser QA Fixes**:
  - Made `Probe Ghost Trap` button in `LadderSchematic.tsx` update both `RED` (`GHOST_FLOAT`) and `BLACK` (`GND`) probes atomically in one `SET_METER_PROBES` command and switch to `Meter & Gauges`.
  - Gated `navigator.vibrate()` in `synthEngine.ts` behind `this.unlocked` to eliminate the initial-load browser intervention console error.
  - Allowed `.top-bar` in `styles.css` to wrap cleanly on narrow mobile viewports (`390×844`) with zero horizontal scrollbar.
  - Reset `.tab-body` `scrollTop = 0` when switching side-panel tabs.
  - Added interior fill `PointLight` and centered `electrical` camera preset (`[0.24, 0.46, 0.98] → [0.23, 0.40, 0.33]`) so the Eaton C25 contactor, capacitor, and fuse are brightly lit and unobstructed.

### Verified
- `npm run typecheck`: 6/6 workspace packages passed (0 errors).
- `npm test`: 4/4 suites, 25/25 unit tests passed.
- `npm run build`: clean Vite bundle (`190.09 KB` gzipped main JS, `2.08 KB` gzipped CSS, `77.64 KB` worker).
- Live browser QA at `1280×800` and `390×844`: 0 console errors, verified `117.2 V` ghost voltage warning, `25.6 V` pitted contactor drop, FLIR & X-Ray modes, clean mobile header wrap, and centered bright Elec Bay framing.
