# System Architecture (`ARCHITECTURE.md`)

FieldCraft 3D is an npm workspaces monorepo (`packages/*`, `apps/*`) designed so **100% of physics, regulatory compliance, and career rules run headless** without any DOM or Three.js dependencies.

## 1. Package Dependency Graph

Dependencies strictly flow downward toward `@hvac/schema`:

```mermaid
flowchart TD
  Schema["@hvac/schema (Types + Zod Validators)"]
  Elec["@hvac/sim-electrical (Complex MNA + Meter)"]
  Thermo["@hvac/sim-thermo (Antoine PT + Cycle + EPA)"]
  Career["@hvac/sim-career (Bag + Zero-Lockout + FSRS)"]
  Catalog["@hvac/catalog (Appliances, Faults, Tools, Quizzes)"]
  Web["@hvac/web (Web Worker + Three.js + Preact UI)"]

  Schema --> Elec
  Schema --> Thermo
  Schema --> Career
  Schema --> Catalog
  Career -.->|"tested against"| Catalog
  Elec --> Web
  Thermo --> Web
  Career --> Web
  Catalog --> Web
```

## 2. Exact Module Inventory

### `packages/schema` (`@hvac/schema`)
- `src/index.ts` — Re-exports `validators.ts` and defines all domain contracts (`ApplianceKind`, `PITCO_SG14_APPLIANCE_ID`, `getApplianceKind`, `PITCO_TERMINAL_IDS`, `PITCO_PART_IDS`, `PitcoGasKnobState`, `FryerSurfaceTemps`, `FryerSnapshot`, `Season`, `TimeOfDay`, `WeatherMood`, `EnvironmentSeedSource`, `YardLayoutPreset`, `KitchenLayoutPreset`, `EnvironmentLayoutPreset`, `ClimateSeasonRange`, `ClimateRegionProfile`, `CareerCalendarState`, `ScenarioEnvironmentConfig`, `SandboxEnvironmentPatch`, `SignOffGateItem`, `SignOffGate`, `ApplianceDef`, `PartNode`, `WireConnection`, `SchematicRung`, `ToolDef`, `ToolBagSlot`, `FaultSpec`, `OnboardingStepDef` with optional `why`/`actionHint`, `JobTicket` with optional `environment`, `QuizItem`, `CareerProfile` with optional `calendar`, `FsrsCardState`, `WorkmanshipManifest`, `DelayedCallbackRecord`, `EpaLeakLogRecord`, `BlackBoxEvent`, `MeterMode`, `MeterReading`, `SimCommand` including 8 Pitco commands, `SET_ENVIRONMENT`, `SET_SANDBOX_ENVIRONMENT`, & `COMPLETE_TICKET`, `SimSnapshot` with `signOffGate`, `workspace.requireManualDoorOpen`, optional `fryer` & `environment`, `InvoiceBreakdown`).
- `src/validators.ts` — Zod schemas (`SignOffGateItemSchema`, `SignOffGateSchema`, `ApplianceKindSchema`, `PitcoGasKnobStateSchema`, `SeasonSchema`, `TimeOfDaySchema`, `WeatherMoodSchema`, `EnvironmentSeedSourceSchema`, `YardLayoutPresetSchema`, `KitchenLayoutPresetSchema`, `EnvironmentLayoutPresetSchema`, `ClimateSeasonRangeSchema`, `ClimateRegionProfileSchema`, `CareerCalendarStateSchema`, `ScenarioEnvironmentConfigSchema`, `SiteTypeSchema`, `PartClassSchema`, `SchematicSymbolTypeSchema`, `CameraPresetKeySchema`, `RefrigerantIdSchema`, `SafetyClassSchema`, `WireColorSchema`, `ToolCategorySchema`, `PartNodeSchema`, `WireConnectionSchema`, `FaultSpecSchema`, `QuizItemSchema`, `ToolDefSchema`, `ApplianceDefSchema`).

### `packages/sim-electrical` (`@hvac/sim-electrical`)
- `src/complex.ts` — Complex arithmetic helpers (`Complex`, `cMake`, `cAdd`, `cSub`, `cMul`, `cDiv`, `cAbs`, `cArgDeg`, `cConj`, `cScale`, `cNeg`, `cPolar`).
- `src/mnaSolver.ts` — `MnaSolver` class implementing complex Gaussian elimination with partial pivoting for AC (`ω = 2π·60`) and DC (`ω = 0`) passes.
- `src/condenserCircuit.ts` — Carrier 24SCA536 electrical model (`solveCondenserElectrical`, `measureDeadResistanceOhm`, `measureDeadCapacitanceUf`, `DEFAULT_WIRE_IDS`).
- `src/millivoltCircuit.ts` — Legacy compact Pitco millivolt loop math kernel (`solveMillivoltLoop`).
- `src/pitcoCircuit.ts` — Full 9-node Pitco SG14 DC millivolt MNA solver (`solvePitcoMillivoltCircuit`, `measurePitcoDeadResistanceOhm`, `evaluatePitcoMeter`, `PITCO_WIRE_IDS`, `PITCO_WIRE_ENDPOINT_SPECS`, `createDefaultPitcoWireStates`).
- `src/meterModel.ts` — Virtual True-RMS multimeter & clamp stamped directly into MNA (`evaluateMeter`).
- `test/mna.test.ts` — 23 deterministic benchmark & torture tests covering Carrier AC/MNA, miswiring, physical removal, and all 8 Pitco SG14 millivolt fault states + meter modes.

### `packages/sim-thermo` (`@hvac/sim-thermo`)
- `src/antoinePt.ts` — `REFRIGERANT_PT_SPECS` (6 refrigerants, Bubble/Dew Antoine coefficients), `atmosphericPsia`, `satPsigFromTempF`, `satTempFFromPsig`, `calculateSuperheatF`, `calculateSubcoolingF`, `psigToInHgVac`.
- `src/vaporCycle.ts` — First-order thermal-inertia vapor-compression model (`createInitialVaporCycleState`, `stepVaporCycle`) including frost growth, HPS/LPS hysteresis, recovery/vacuum/decay hold, and FLIR surface temperatures.
- `src/oilVatModel.ts` — 45 lb commercial gas fryer oil vat thermal & runaway model (`createInitialOilVatState`, `stepOilVat` with kitchen `ambientTempF` `74..104°F` coupling, `canResetHiLimit`, `HI_LIMIT_TRIP_TEMP_F = 450`, `HI_LIMIT_RESET_TEMP_F = 405`, `OIL_SMOKE_START_TEMP_F = 375`, FLIR surface temps).
- `src/epaCompliance.ts` — `calculateEpa2026LeakRate` (40 CFR 84.102/84.106), `validateR290ChargeLimit` (SNAP Rule 26 / UL 60335-2-89), and `EPA_STATUTORY_PENALTIES_2026`.
- `test/thermo.test.ts` — 17 tests covering Antoine PT points, altitude shift, fault coupling, FLIR calibration, evacuation/decay, EPA/SNAP rules, Pitco oil vat cycling/runaway/ambient coupling, and 30-seed zero-NaN outdoor (`50–112°F`) & kitchen (`74–104°F`) stress tests.

### `packages/sim-career` (`@hvac/sim-career`)
- `src/toolBag.ts` — `runWorkspaceIntegrityCheck`, `getMaxQuickPocketsForBag`.
- `src/zeroLockout.ts` — `verifyZeroLockoutInvariant`.
- `src/climateProfiles.ts` — Regional seasonal climate profiles (`DEFAULT_CLIMATE_REGION_ID = 'us_temperate_baseline'`, `CLIMATE_REGION_PROFILES` incl. `us_az_southwest`, `us_mn_upper_midwest`, `us_fl_subtropical`, `getClimateRegionProfile`).
- `src/calendar.ts` — Live in-game Career Calendar & single-source-of-truth date↔season sync (`createInitialCareerCalendar` starting Jun 15 / `dayOfYear: 166` / `summer`, `advanceCareerCalendar`, `seasonFromDayOfYear`, `seasonFromMonth`, `parseDateIso`, `seasonFromDateIso`, `formatDateIsoLabel`, `defaultDateLabelForSeason`, `seasonFromDateLabel`, `isDateLabelConsistentWithSeason`, `formatCalendarDate`).
- `src/scenarioGenerator.ts` — Deterministic Mulberry32 scenario environment generator (`TUTORIAL_FIXED_ENVIRONMENTS` locking `OB-01..04`, `FRY-01..03`, `LAB-01..04`; `YARD_LAYOUT_PRESETS`; `KITCHEN_LAYOUT_PRESETS`; `getDailySeedForDate`; `generateScenarioEnvironment`).
- `src/careerEngine.ts` — `rankFromLevel`, `createInitialCareerProfile` (seeded with Carrier + 5 Pitco spare SKUs + initial `calendar`), `buildDailyScorecard`, `calculateJobInvoice`, `applyInvoiceToProfile` (advances calendar `+1` day on completed non-Mistake-Lab calls), `purchaseTool`.
- `src/faultGenerator.ts` — Deterministic Mulberry32 PRNG (`generateSeededTicket`, `generateSeededPitcoTicket`, `generateDailyChallengeTicket`).
- `src/jobsiteVariation.ts` — Deterministic seeded visual variation (`generateJobsiteVariation`: unit age/patina, cabinet finish, lighting mood, house siding/fence palette, wire-nut colors, onboarding-safe nameplate wear & Tier 2+ wire-color quirk hook).
- `src/callbackEngine.ts` — `scheduleCallbacksFromManifest` (2–5 in-game day callbacks).
- `src/fsrs.ts` — 3-parameter FSRS (`createNewFsrsCard`, `fsrsRetrievability`, `reviewFsrsCard`, `selectPostJobQuizItems`).
- `test/career.test.ts` — 14 tests covering integrity checks, closeout gates, callbacks, Mistake Labs, variation, career reset, FSRS decay, regional climate profiles, 12-call calendar rollover & seasonal consistency, and 32-seed Yard/Kitchen preset determinism & bounds.

### `packages/catalog` (`@hvac/catalog`)
- `src/appliances/carrierSplitAc.ts` — `CARRIER_24SCA536_DEF`, `CARRIER_24SCA436_DEF`.
- `src/appliances/pitcoSg14.ts` — `PITCO_SG14_DEF` (`pitco_sg14_gas_fryer`, 6 OEM parts, 9 `SOCK_TERM_*` sockets, 6 millivolt wires, `DC_MV` rungs, 7 kitchen camera presets).
- `src/index.ts` — Exports `APPLIANCE_CATALOG` (`[CARRIER_24SCA536_DEF, CARRIER_24SCA436_DEF, PITCO_SG14_DEF]`) and all fault/ticket/tool/quiz registries (including `FRYER_ONBOARDING_TICKETS`).
- `src/faults/splitAcFaults.ts` — `SPLIT_AC_FAULTS` (12 realistic electrical, refrigerant, airflow, and mechanical faults).
- `src/faults/pitcoSg14Faults.ts` — `PITCO_SG14_FAULTS` (8 realistic non-spoiler commercial gas fryer faults).
- `src/tickets/onboardingTickets.ts` — `ONBOARDING_TICKETS` (`OB-01` through `OB-04`, locked `tutorial_fixed` `open_patio`) and `MISTAKE_LAB_TICKETS` (`LAB-01` through `LAB-04`, zero-penalty safe mistake drills).
- `src/tickets/fryerOnboardingTickets.ts` — `FRYER_ONBOARDING_TICKETS` (`FRY-01` Safety/Pilot/OC vs. Load mV, `FRY-02` 2D Millivolt Ladder/Series Drops/Photo Swap, `FRY-03` Weak Thermopile/Runaway `450°F` Hi-Limit/Safe Relight, locked `tutorial_fixed` `wide_chain_cookline`).
- `src/tickets/pitcoTickets.ts` — `PITCO_SANDBOX_TICKET` and `PITCO_DISPATCH_TICKETS` (`PITCO-01` through `PITCO-03`).
- `src/tools/toolCatalog.ts` — `TOOL_CATALOG` (baseline, mid-tier, and pro tools with late-2026 street prices).
- `src/quizzes/quizBank.ts` — `QUIZ_BANK` (30 concept-linked questions incl. 6 `hot_side_mv` Pitco/NFPA 54 items with authoritative citations).
- `test/catalog.test.ts` — 12 tests (Zod validation for every catalog item, fastener round-trip across all appliances, Zero-Lockout proof across Carrier + Pitco, complaint spoiler audit, Pitco contract & van stock checks, and strict quiz-to-ticket alignment across all 7 tutorials `OB-01..04` + `FRY-01..03`).

### `apps/web` (`@hvac/web`)
- `index.html`, `vite.config.ts`, `tsconfig.json`, `package.json` — Vite 6 + Preact + `three@0.187.0`.
- `src/main.tsx`, `src/styles.css`, `src/App.tsx` — Root shell, layout, modal orchestration, keyboard/pointer routing.
- `src/worker/simEngine.ts` & `src/worker/sim.worker.ts` — Extracted pure headless simulation controller (`createSimEngine`) wrapped by a thin dedicated module Web Worker owning authoritative simulation state.
- `src/worker/simClient.ts` — Typed `SimClient` pub/sub bridge wrapping `Worker.postMessage`.
- `src/render/gltfLoader.ts` — Runtime `GlbAssetLoader` (`GLTFLoader` + `MeshoptDecoder` + `KTX2Loader` backed by `/basis/` transcoders), SPA-fallback header guard returning `null` silently on missing `.glb` files so procedural rigs stay active, automatic `SOCK_*` binding into `socketAnchors`/`terminalAnchors`, **2-bucket material batcher** (`collapseGlbNodeToTwoBucketMeshes`: `Matte/Dielectric` vs `Satin/Polished Metal`), `extractSingleMergedGeometryFromGlb()`, and explicit `ktx2Loader.dispose()` teardown.
- `src/render/modelRegistry.ts` — Cached shared OEM `.glb` & instanced-geometry registry (`SHARED_MODEL_URLS`, `ModelRegistry.getSharedGlb()`, `getInstancedGeometry()`) preventing duplicate fetches and safely cloning materials/geometries per consumer across future appliances.
- `src/render/jobsiteVariation.ts` — Zero-DC vertex-color palette updater (`applyVariationToStaticBackdrop`) and seeded lighting mood controller (`applyVariationToSceneLighting`).
- `src/render/fastenerMount.ts` — Reusable `ApplianceDef`-driven fastener socket & empty-hole reinstall hitbox manager (`FastenerMountManager`) powering helical spin, tray arcs, clickable tray screws, generous invisible `material.visible = false` (`0` DC) seated-screw & empty-hole raycast proxies, and batch overlay targets.
- `src/render/partHighlightOverlay.ts` — Pooled `InstancedMesh` additive Fresnel highlight shell (capacity `16`, `0` DC idle / `+1` DC active).
- `src/render/meshBatcher.ts` — Geometry batching helper (`mergeStaticGeometries`, `mergeVertexColoredParts`) keeping draw calls well under `≤ 45` mobile target on all screens.
- `src/render/menuEnvironment.ts` — Dedicated nocturnal HVAC Service Shop Bay / Diagnostic Workbench 3D environment (`MenuEnvironment`) for the Main Menu screen (**9 draw calls**, procedural concrete/LED status board/multimeter LCD/manifold dials/soft bokeh dust motes, dedicated warm pendant + twilight rim lighting, responsive desktop & mobile camera poses).
- `src/render/meterActor.ts` — Purely 3D in-world interactive True-RMS multimeter (`MeterActor`, magnetically hung beside the open electrical bay) with dynamic backlit LCD `CanvasTexture`, clickable rotating rotary dial (`OFF`–`600V~`–`LoZ`–`VDC`–`200Ω`–`20kΩ`–`CONT`–`µF`–`A~`), 4 instanced rubber function buttons (`CHK`, `BLD`, `ISO`, `CLM/FUSE`), and draped 3D red/black test leads reaching exact terminal anchors.
- `src/render/manifoldActor.ts` — Purely 3D in-world interactive manifold gauge set (`ManifoldActor`, hung on right cabinet rim above service valves) with dynamic analog Yellow Jacket 42004 dials + sweeping 3D needles or glowing Fieldpiece SM482V digital LCD, rotating blue/red handwheels, blue/red/yellow hoses, and ground-resting pad service rig (Recovery Machine, Vacuum Pump, Micron Gauge, Charging Scale + Refrigerant Cylinder with clickable status controls).
- `src/render/fpsController.ts` — First-person walk & sliding AABB collision controller (`ControlMode = 'walk' | 'work'`, `WASD`/Arrows + `Shift` + `C` crouch `1.62 m ↔ 0.88 m`, Pointer Lock + drag-look fallback, smooth stand-up alignment from Precision Work Mode, `grass`/`concrete` footstep cadence).
- `src/render/hardwareProfile.ts` — Pure WebGL/CPU/RAM hardware detector returning `{ tier, gpuLabel, cores, memoryGb, isMobile, recommendedLodScale }` for `Auto` LOD selection.
- `src/render/graphicsPresets.ts` — 4-tier lighting & material preset system (`Auto` → `Potato` / `Performance` / `Balanced` / `Max`), procedural micro-roughness maps, lazy-cached `RoomEnvironment` PMREM IBL, `LightingAndMaterialRig`, and context-loss rebuild/disposal.
- `src/render/tutorialBeacon.ts` — Pulsing click-through 3D target beacon (`1` DC when visible, `depthTest: false`) guiding beginners to the exact active tutorial part/screw/valve.
- `src/render/sceneManager.ts` — Vanilla Three.js WebGL 2 renderer wiring `LightingAndMaterialRig` across all actors, isolating `menuEnv.root` vs. lazy-loaded `jobsiteGroup` (`ensureJobsiteReady()` + `renderer.compile()` shader warm-up), `GraphicsQuality` presets + adaptive DPR safeguard, `12 Hz` throttled Walk-mode aim raycasting with cached `raycastTargets`, Hybrid desktop Walk Mode (instant Pointer Lock + drag-look fallback) + Precision Work Mode (screen-space `WASD`/Arrow pan, MMB rotate, `<= 6 px` click restore, `mouseSensitivity`), interactive wire drag-to-snap (`wireDragPlane`, `#22c55e` snap glow via pooled `PartHighlightOverlay`, `kind: 'wire_snap'` tooltip) / tuck / mid-span slack nudge + `resolveContactorTerminal()` fallback, `setUiOverlayInteracting()` overlay input lock, demand-driven shadows, `ResizeObserver`, `InstancedMesh` per-instance raycasting, context-loss rebuild watchdog, and `window.__SIM_DEBUG__` (incl. `getBayWireAudit()` w/ `grommetViolationCount`, `getWireDragState()`, `projectWireSpadeToScreen()`, `getCameraPos()`).
- `src/render/textures.ts` — Procedural `CanvasTexture` decal generator (nameplate, inner wiring schematic, NFPA 70E, GHS A2L, cap lid, contactor legend, disconnect label, concrete pad).
- `src/render/verletCable.ts` — Multi-waypoint PBD/Verlet elastic wire builder (`CatmullRomCurve3` + `TubeGeometry`) with ferrule ID collar, Okabe-Ito `CVD` encoding, `pinAnchorWorldPos`, `bayAtStart` reverse-grommet handling, `outwardDir`, `detachedSide`, `WIRE_COLLIDER_MARGIN = 0.0025`, container-first `resolvePointAgainstWireColliders()` (incl. `minZLimit` lateral push-out) + `clampPointToBounds()`, exact zero-allocation `resolveSegmentMidpoint()`, dense whip spine sampling (`preCurve`), spine-preserving `setDynamicEndpoints()`, always-visible insulated female quick-connect `spadeTipMesh`, drag-to-snap / loose-wire tuck / connected mid-span slack nudge (`beginDrag`, `updateDrag`, `commitTuck`, `nudgeMidSpan`, `commitMidSpanNudge`), in-bay lifted reconnect arcs, and render-time bounds clamping.
- `src/render/toolBagActor.ts` — Hollow textured 1200D Cordura Veto-style open-top bag (`mergeUvGeometries` preserving UVs, amber stitching, zipper, `FIELDCRAFT TECH-MC PRO` badge, flush-pivoted `BAG_FLAP`), 4 distinct low-poly pocket tool meshes (5/16" nut driver, multimeter, dual-gauge manifold, Big Blu bottle) kept permanently visible inside the open-top cavity whenever `bagPlaced === true` (batched into 1-DC `BagStowedTools_Merged` while closed, hiding individually only when equipped/deployed, clickability strictly gated on `bagOpen`), anti-slip rubber work mat, round magnetic tray with 8 screw slots, rugged 3D tablet with powered-on OS screen `CanvasTexture`, and `getBagToolsVisibility()`.
- `src/render/appliances/carrierPartSwapController.ts` — Shared Carrier AC swap controller (`CARRIER_SWAP_BOX_POS`, `CARRIER_OLD_MAT_POS`, 1-DC merged `CARRIER_SWAP_TRAYS_MERGED`, charred/oxidized/soot-pitted pull-out arcs, pulsing emerald Ghost Sockets, Hold-LMB drag w/ 2-pass Minkowski AABB collision clamping, magnetic snap-in, gravity drop back to box, click-fallback selection, `getDebugState()`, `reset()`, `dispose()`).
- `src/render/appliances/carrierSplitAc.ts` — Millimeter-accurate Carrier 24SCA536 3D rig (12 shared OEM GLBs + procedural fallback) wiring `carrierPartSwapController`, batch terminal/mount-screw overlays, X-Ray transparency & FLIR Ironbow mapping.
- `src/render/appliances/pitcoSg14.ts` — Millimeter-accurate Pitco SG14 commercial gas fryer 3D rig (`pitco_sg14_shell.glb` + `pitco_sg14_parts.glb` + procedural fallback), left-hinged `FRYER_DOOR` solid raycast occlusion & interior culling, 1-DC `InstancedMesh` (`PitcoTerminals_Inst`) for all 9 `SOCK_TERM_*` pins, 6 live-anchored `VerletCable` millivolt wires, standing pilot & tube burner flames, oil ripple/smoke FX, X-Ray, and FLIR Ironbow mapping.
- `src/render/environments/yardLayout.ts` — Data-driven modular residential backyard (`YARD_LAYOUT_SPECS`: `open_patio`, `side_yard_alley`, `left_corner_alcove`, `right_breezeway_shrubs`; `CARRIER_PROTECTED_ZONES`; `validateLayoutClearance`; `stripLegacyCarrierBackdrop`; `syncServiceVanForPreset`) batching 5 modular yard GLBs into **2 static DC** (`YardStatic_Matte` + `YardStatic_Metal`), **1 seasonal foliage DC** (`YardFoliage_Matte`), **1 lawn skirt DC**, and `PORCH_SCONCE_LAMP` (`0 DC` day / `1 DC` golden hour & dusk/night + warm local `PointLight` + dusk bay fill).
- `src/render/environments/kitchenLayout.ts` — Data-driven modular commercial kitchen cookline (`KITCHEN_LAYOUT_SPECS`: `wide_chain_cookline`, `tight_diner_corner`, `cluttered_prep_alcove`; `PITCO_PROTECTED_ZONES`; `validateKitchenLayoutClearance`) batching all static GLB instances into ONE shared 2-bucket `KitchenStatic_Matte` + `KitchenStatic_Metal` pair (**2 DC**) with explicit geometry/material disposal on layout switches, warm under-hood `PointLight`, clickable manual gas shutoff lever, and NFPA 54 union soap bubbles.
- `src/render/environments/atmosphereController.ts` — Pure Three.js `AtmosphereController` & `SEASON_VISUAL_PALETTES` (`spring`/`summer`/`fall`/`winter`) driving sky/fog/sun/hemi/exposure, seasonal foliage & lawn tint, weather moods (`clear`/`overcast`/`breezy`/`heatwave`/`chilly`), outdoor `dusk_night` twilight (`#0b1526`) + glowing porch sconce + readable bay fill, and crisp indoor Pitco under-hood lighting.
- `public/sw.js` — Lightweight Cache-First PWA Service Worker (`fieldcraft-3d-v0.9.0`) precaching `'/'`, `'/index.html'`, and all 14 `/audio/sfx/*` clips, runtime-caching static assets with an LRU cap (`<= 60` entries), clearing old caches on `activate`, and skipping Vite HMR/websocket/non-GET traffic. Registered in `src/main.tsx` with `{ updateViaCache: 'none' }` alongside `navigator.storage?.persist?.()`.
- `public/audio/sfx/` & `public/audio/ATTRIBUTION.md` — 14 lazy-loaded open-licensed hardware/mechanical sound assets (~1.39 MB total: MIT `joshwcomeau/button-sounds` multi-sample MP3 sprites + CC0 Kenney `.ogg`/`.wav` clips).
- `public/audio/overrides.json` & `src/audio/audioLoader.ts` — Optional zero-404 drop-in custom audio override manifest/loader (`sfx/*.ogg|mp3`, `music/*.ogg|mp3`) + `FileMusicTrack` looper.
- `src/audio/terrariaMusic.ts` — Default generative 124 BPM bright, upbeat Terraria-inspired melodic adventure Main Menu soundtrack (`Adventure`, G Major / C Lydian: warm marimba/square-triangle lead, bouncy syncopated bassline, sparkling arpeggios, light acoustic shaker/kick groove, short room reverb & stereo slap delay).
- `src/audio/flightSimMusic.ts` — Preserved alternate generative 90 BPM uplifting cinematic ambient-orchestral Main Menu soundtrack (`Horizon`, MSFS-style).
- `src/audio/gothHouseMusic.ts` — Preserved alternate generative 114 BPM chill lo-fi ambient atmospheric goth house soundtrack (`Goth House`, available via Settings & ready for reuse on future menus).
- `src/audio/synthEngine.ts` — Hybrid sample + physical acoustics audio engine with **5 mixer buses + dedicated `windBusGain` sub-bus** (`masterGain`, `musicGain`, `sfxGain`, `equipmentGain`, `ambienceGain`, `windBusGain`), `AudioOverrideLoader` integration (`overridesLoaded` diagnostic), 3-theme menu soundtrack switcher (`adventure` / `horizon` / `goth_house`), upgraded organic procedural SFX (`cash_register`, `xp_tick` / `playXpTick`, `reward_tick`, major-9th `level_up`, 3-formant vocal `"Ouch!"` + 5-swell heavy breathing `safety_shock`), 3 jobsite ambience presets (`suburban`, `rooftop`, `workshop`), harmonic scroll compressor hum & softened 3-blade BPF condenser fan airflow (`290 Hz` BP + `950 Hz` LP roll-off) routed strictly to `equipmentGain` with immediate exact-`0` silencing below `5 RPM`, softened outdoor breeze (`260 Hz` BP `Q=0.7` + `520 Hz` LP) routed to `windBusGain`, `liveFanGain` & `liveWindGain` diagnostics, iOS silent-WAV unlock shim, and gesture-gated haptics.
- `src/storage/careerDb.ts` — IndexedDB (`fieldcraft_hvacr_db`) career persistence, `localStorage` boot/audio settings (`masterVolume`, `musicVolume`, `sfxVolume`, `equipmentVolume` / `hvac_vol_equip` default `0.35`, `equipmentMuted` / `hvac_equip_muted`, `windVolume` / `hvac_vol_wind` default `0.15`, `windMuted` / `hvac_wind_muted`, `ambienceVolume`, `ambiencePreset`, `menuMusicTheme` / `hvac_menu_music`, `graphicsQuality` / `hvac_gfx_qual` supporting `'auto' | 'potato' | 'performance' | 'balanced' | 'max'` with auto-migration from legacy `'low'/'medium'/'high'`, `lodMode` / `hvac_lod_mode`, `lodDistanceScale` / `hvac_lod_scale`, `mouseSensitivity` / `hvac_mouse_sens` default `1.0`, `guidedHints` / `hvac_guided`, `colorblindMode`, `audioMuted`, `difficulty`, `devMode` / `?debug=1`), JSON export/import.
- `src/data/patchNotes.ts` — Single source of truth for `APP_VERSION` and Steam-style `PATCH_NOTES` release feed (kept synced with `docs/CHANGELOG.md` via `AGENTS.md`).
- `src/data/roadmapData.ts` — Structured stage-bar (`ROADMAP_STAGES`) and categorized feature-status catalog (`ROADMAP_CATEGORIES`) mirroring `docs/ROADMAP_AND_STATUS.md` for the `Roadmap & Features` tab inside `PatchNotesModal.tsx`.
- `src/ui/PatchNotesModal.tsx` — Steam-news-inspired Update & Patch Notes + `Roadmap & Features` two-tab modal opened from the Main Menu bottom-left version pill (`Esc` to close, collapsible older releases, `scrollTop = 0` on tab switch).
- `src/ui/MainMenu.tsx` — Minimal, streamlined frosted-glass Main Menu on its own dedicated full-screen view (hiding `.top-bar`, `.side-pane`, `.cam-rail`, and jobsite overlays) over the nocturnal 3D workshop environment with bottom-left version/patch-notes pill and bottom-right music pill.
- `src/ui/SettingsModal.tsx` — `Escape`-key (and top-bar `⚙`) Settings menu for audio bus sliders, jobsite ambience preset, difficulty, Okabe-Ito `CVD`, Developer/Debug Mode (`F9`), Main Menu return, and save export.
- `src/ui/DevDebugPanel.tsx` — Collapsible floating Developer / Debug QA inspector (`F9`, `Ctrl+Shift+D`, Settings toggle, or `?debug=1`) with `Perf` (WebGL budgets & audio decode diagnostics), `Physics` (MNA node voltages + `NaN` detector + thermo state), `QA` (one-click bay/cash/tools/ticket/Black Box shortcuts), and `Log` ring buffer.
- `src/ui/ServiceTabletModal.tsx` — Rugged Field Service Tablet (`T` or click 3D tablet on mat) housing 5 tabbed apps: `Work Order`, `Van Parts`, `PT Chart`, `Dispatch / Sandbox`, and `Shop & Quiz`.
- `src/ui/SchematicModal.tsx` — Floating pop-up wrapper for `LadderSchematic` triggered strictly by clicking the real OEM wiring diagram sticker glued inside the removed electrical cover (or pressing `L` once the cover is removed), dispatching `MARK_SCHEMATIC_OPENED`.
- `src/ui/LadderSchematic.tsx` & `src/ui/PitcoLadderSchematic.tsx` — Live bidirectional 3D ↔ 2D ANSI/NEMA SVG ladder schematics (`460×350`) for Carrier 24SCA536 (240V/24V) and Pitco SG14 (self-powered DC millivolt loop with live trace, 9 probe nodes, and quick diagnostic probe pairs).
- `src/ui/LoadingScreen.tsx` — Branded lightweight transition overlay shown during lazy jobsite construction & `renderer.compile()` shader warm-up with rotating HVAC/R field pro-tips.
- `src/ui/glossary.ts` — 14-term plain-English trade glossary feeding auto-peek inline chips inside `TutorialCoach`.
- `src/ui/TutorialCoach.tsx` — Guided Tutorial v3 floating card with Fading Scaffolds (`Full` → `Assisted` → `Light` → `Solo Prep`), Split-the-System Diagnostic Hypothesis Checks, Safe Mistake Lab support (`$0` penalty), live single-action micro-steps, 3D beacon sync, one-click `Show Me` camera framing, Live Reading Translator, clickable trade glossary chips, and `Guided ON / Pro OFF` toggle.

## 3. Web Worker Simulation Loop & Protocol

- `sim.worker.ts` runs a continuous `100 ms` (`10 Hz`) interval tick advancing `elapsedSimSec` and multiplying physics `dt` by `timeLapse` (`1` or `4`).
- Electrical MNA solves at **10 Hz** plus immediately on every incoming `SimCommand` (probe move, disconnect pull, wire detach, part swap). Condenser fan RPM uses smooth spin-up and Coulomb bearing-friction coast-down reaching exact `0 RPM` within ~2.3 s of losing power.
- Thermodynamic/frost integration runs at **2 Hz** (accumulating `dtSec >= 0.5`), or immediately on environment/fault commands (`SET_AMBIENT`, `SET_ELEVATION`, `SET_REFRIGERANT`, `TOGGLE_FAULT`, `STEP_SIM`).
- Communication uses discriminated unions in `@hvac/schema`:
  - Main → Worker: `SimCommand` (`LOAD_TICKET`, `SET_TIME_LAPSE`, `SET_AMBIENT`, `SET_ELEVATION`, `SET_REFRIGERANT`, `TOGGLE_FAULT`, `PLACE_BAG`, `TOGGLE_BAG_OPEN`, `EQUIP_TOOL`, `STOW_TOOL`, `QUICK_POCKET_SWAP`, `REMOVE_SCREW`, `INSTALL_SCREW`, `TOGGLE_PANEL`, `TOGGLE_DISCONNECT`, `TOGGLE_LOTO`, `TOGGLE_THERMOSTAT_Y`, `SET_WIRE_STATE`, `STAGE_PART`, `DETACH_WIRE`, `SELECT_WIRE`, `LAND_WIRE`, `TOGGLE_MOUNT_SCREW`, `REMOVE_MOUNTED_PART`, `INSTALL_STAGED_PART`, `SET_METER_MODE`, `SET_METER_PROBES`, `CLAMP_WIRE`, `PROBE_TO_PROBE_CHECK`, `REPLACE_METER_FUSE`, `DISCHARGE_CAPACITOR`, `TEST_CAP_INSULATED_SHORT`, `TOGGLE_JUMPER`, `CLEAR_JUMPERS`, `MANIFOLD_CONNECT`, `MANIFOLD_PURGE`, `START_RECOVERY`, `START_VACUUM`, `START_VACUUM_DECAY`, `ADD_REFRIGERANT`, `VENT_REFRIGERANT`, `APPLY_SOAP_BUBBLES`, `CLEAN_CONDENSER`, `REPLACE_PART`, `DISMISS_BLACK_BOX`, `MARK_SCHEMATIC_OPENED`, `MARK_PHOTO_TAKEN`, `TOGGLE_FRYER_DOOR`, `TOGGLE_GAS_SUPPLY`, `SET_GAS_KNOB`, `HOLD_PILOT_IGNITE`, `SET_FRYER_TSTAT_TEMP`, `RESET_HI_LIMIT`, `TOGGLE_DRAIN_VALVE`, `REPLACE_FRYER_PART`, `SUBMIT_DIAGNOSIS`, `STEP_SIM`).
  - Worker → Main: `{ type: 'SNAPSHOT', snapshot: SimSnapshot, invoice?: InvoiceBreakdown }`.

## 4. Persistence Architecture

- **IndexedDB** (`fieldcraft_hvacr_db`, store `profile`, key `active_career_v1`): stores `CareerProfile` (rank, XP, cash, trust, in-game day, completed tickets, owned/equipped tools, van parts stock, pending callbacks, EPA leak logs, FSRS card states, daily completion dates).
- **`localStorage`**: tiny synchronous boot flags (`hvac_cb`, `hvac_muted`, `hvac_diff`, `hvac_dev`, `hvac_vol_*`, `hvac_amb_preset`).
- **JSON Export/Import**: `exportCareerJson` / `importCareerJson` in `careerDb.ts` protect player progress against Safari 7-day tab cache eviction.

- `tools/asset-pipeline/optimize-assets.mjs` & `validate-assets.mjs` — `npm run optimize:assets` (`@gltf-transform` `dedup` → `prune` → `quantize` → `meshopt` + `toktx` warning/guidance) and `npm run validate:assets` (Khronos `gltf-validator` rejecting Severity 0 errors, non-`image/ktx2` embedded textures, or `> 25,000` tris/appliance).
- `assets/blender/` & `apps/web/public/models/` & `apps/web/public/basis/` — Editable `.blend` source folder, runtime `.glb` binary target folder, and local offline Basis KTX2 transcoder JS/WASM files.
- `.agents/hooks.json` & `.agents/hooks/` — Antigravity `PreToolUse` destructive-shell guard (`pre-shell-guard.mjs`) and `PostToolUse` incremental `.ts`/`.tsx` typecheck hook (`post-edit-typecheck.mjs`).
- `.agents/skills/*/SKILL.md` — On-demand domain skills (`blender-gltf-pipeline`, `threejs-webgl-hygiene`, `mna-thermo-physics`).
- `tests/e2e/vertical-slice.spec.ts` — 23-test Playwright end-to-end suite (`npm run test:e2e`, configured in `playwright.config.ts`) testing full `OB-03` service call closeout, `WEBGL_lose_context` recovery, zero soft-locks / zero `NaN` across `OB-01`–`OB-04` and `LAB-01`–`LAB-04`, `Unit / Fan Noise` & `Wind` audio bus persistence, Permanent Open-Top Tool Bag Visibility Invariant (`getBagToolsVisibility()`), full real-click `OB-01 → OB-02 → OB-03 → OB-04` career progression, Daily Call clean-slate reset, 3-strike safety game over + `Retry Job`, `Reset All Progress`, `Test 19` Pitco SG14 Commercial Gas Fryer walkthrough, `Test 20` Real-Click Fryer Tutorials (`FRY-01 → FRY-02 → FRY-03`), Training Track Selector, Clearance Volume Bounds (`0` violations across all 4 Yard & 3 Kitchen presets), Sandbox Procedural Environments/Seasons/Dusk-Night memory-flat switching, `Test 21` Quantitative Warmup-Plateau GPU, Audio & `.glb` Leak Verification, `Test 22` Standard Camera Controls (no magnifier, Right-Drag pan, Left-Drag orbit, Scroll zoom), OB-02 Ghost Socket Fuse Swap & Roadmap Tab Overflow Checks, and `Test 23` Carrier AC Mandatory `OB-03` Discharge, Real-Click Cap Wire Pull, Solid Wire Draping & Unified Part Swap (`<= 45 DC`, clean ticket resets).

## 5. QA & Debug Harness (`window.__SIM_DEBUG__`)

Exposed by `SceneManager` and merged with lightweight E2E QA helpers inside `App.tsx` for automated verification and profiling:
- `getStats()` → `{ sceneMode, controlMode, crouched, pointerLocked, playerPos, drawCalls, triangles, geometries, textures, glbFallbackCount, activeAmbientLoops, fps, hardwareTier, gpuLabel, graphicsQuality, resolvedPreset, cameraTarget, lodMode, effectiveLodScale, contextLost }`
- `setGraphicsQuality(q)` / `setMouseSensitivity(s)` / live `cameraTarget` & `resolvedPreset` getters → direct QA controls for lighting tiers, sensitivity, and camera pan verification
- `setControlMode(m)` / `enterWorkMode(preset?)` / `enterWalkMode()` / `toggleCrouch()` → direct QA switching for Hybrid Walk / Precision mode
- `getSceneMode()` → `'menu' | 'play'`
- `getSnapshot()` → latest `SimSnapshot`
- `setCameraPreset(key)` → transitions camera to named preset (`exterior`, `bag`, `disconnect`, `electrical`, `meter`, `compressor`, `valves`, `gauges`, `top_fan`)
- `stepSim(dtMs)` → dispatches `STEP_SIM` to advance deterministic physics steps
- `triggerContextLoss()` → exercises the `webglcontextlost` recovery watchdog
- `inspectParts()` → lists all registered 3D terminal anchor node IDs
- `probeGlbFallback(url)` → exercises `GlbAssetLoader` against a URL (returns `null` cleanly when missing)
- `getGlbHeroStatus()` → returns `{ loadedCount, totalExpected, contactorLoaded, capLoaded, disconnectLoaded, compLoaded, valvesLoaded, shellLoaded, plungerFound, socketCount }`
- `setVisualSeed(seed, options?)` / `getJobsiteVariation()` → sets or inspects deterministic Mulberry32 jobsite variation (`App.tsx` / `SceneManager`)
- `sendCommand(cmd)` → dispatches a `SimCommand` directly to the simulation worker (`App.tsx`)
- `startCareer()` → launches the active Career ticket from Main Menu (`App.tsx`)
- `getLoadedGlbSummary()` → returns `{ applianceCount, toolCount, propCount, pitcoCount, kitchenCount, yardCount, totalLoaded, totalExpected: 33, glbFallbackCount, glbFallbackReasons }` (`totalLoaded` includes `yardCount` — 33 total validated GLBs)
- `setEnvironment(env)` / `getEnvironmentState()` → switches or inspects active `ScenarioEnvironmentConfig`, `AtmosphereController` summary, active yard/kitchen layout presets, and `carrierClearanceViolations`/`kitchenClearanceViolations` (`SceneManager`)
- `loadTicketById(ticketId)` → loads any `OB-01`–`OB-04`, `FRY-01`–`FRY-03`, `LAB-01`–`LAB-04`, `PITCO-01`–`PITCO-03`, or `PITCO-SANDBOX` ticket (`App.tsx`)
- `getInvoice()` → returns latest `InvoiceBreakdown | null` (`App.tsx`)
- `getAppVersion()` → returns `APP_VERSION` (`App.tsx`)
- `getAudioDiagnostics()` → returns live `AudioDiagnostics | null` including `equipmentVolume`, `equipmentMuted`, and `liveFanGain` (`App.tsx`)
- `getBagToolsVisibility()` → returns `{ bagPlaced, bagOpen, tools: Array<{ id, visible, clickable }> }` verifying the permanent open-top tool bag visibility invariant (`SceneManager` / `ToolBagActor`)
- `captureViewportSnapshot()` → synchronously renders and returns an `800×500` JPEG data URL of the WebGL viewport (`SceneManager`)
- `getPartSwapState()` / `focusPartSwapView()` / `getDetachedWirePositions()` → inspects Carrier AC bag-side box/salvage-mat/Ghost-Socket/drag/snap state, frames Tool Bag staging + open electrical bay, and returns settled detached Verlet wire world points for solid-collision checks (`SceneManager` / `CarrierPartSwapController` / `CarrierSplitAcRig`)
- `snapSessionPhoto()` / `getSessionPhotos()` → triggers/reads current-session wiring camera snapshots (`App.tsx`)
