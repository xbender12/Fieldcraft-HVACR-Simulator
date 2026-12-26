# Adding Content & Quality Gate Guide (`ADDING_CONTENT_GUIDE.md`)

Use these playbooks whenever expanding FieldCraft 3D so every addition matches the vertical slice's realism, consistency, and test coverage.

## Playbook A — Adding a New Appliance

1. **Read Docs First**: Review `docs/PHYSICS_AND_COMPLIANCE.md`, `docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md`, and `docs/3D_MODELING_AND_UX_STANDARDS.md`.
2. **Research Real OEM Hardware**: Look up actual millimeter dimensions, nameplate data (`V/Ph/Hz`, `RLA/LRA/FLA`, `MCA/MOP`, factory charge), terminal layouts, wire colors, and typical field failure modes.
3. **Verify Schema (`packages/schema`)**: Add any missing `PartClass`, `SchematicSymbolType`, or `SimCommand` union values and mirror them in `validators.ts`. Keep zero DOM/Three.js imports.
4. **Build Headless Physics Kernel (`packages/sim-electrical` / `packages/sim-thermo`)**:
   - Model real circuits using `MnaSolver` (e.g., `millivoltCircuit.ts` for Pitco SG14, defrost timer + DTFD for Walk-In Freezer).
   - Add deterministic Vitest benchmarks verifying healthy and faulted states to tight numerical tolerances.
5. **Author Data Catalog (`packages/catalog`)**:
   - Create `src/appliances/<appliance>.ts` exporting an `ApplianceDef` with exact `SOCK_*` names, `blockedByPartIds` clearances, `wires`, `schematicRungs`, and `cameraPresets`.
   - Add to `APPLIANCE_CATALOG` so `packages/catalog/test/catalog.test.ts` automatically validates it against `ApplianceDefSchema`.
6. **Build Millimeter-Accurate 3D Rig (`apps/web/src/render/appliances/<appliance>.ts`)**:
   - Scale `1 mm = 0.001 m`, origin `Y = 0` at bottom-front-center.
   - Use the shared **`FastenerMountManager`** (`apps/web/src/render/fastenerMount.ts`) driven by `ApplianceDef.parts[].requiredFasteners` / `SOCK_SCREW_*` for all removable panels so helical screw animations, proud empty-hole reinstall hitboxes, clickable tray screws, and batch fastener glow work automatically without hardcoding screw indices.
   - For Blender-authored `.glb` upgrades, follow `.agents/skills/blender-gltf-pipeline/SKILL.md`: save `.blend` to `assets/blender/`, export `.glb` to `apps/web/public/models/`, run `npm run optimize:assets` + `npm run validate:assets`, and load via `GlbAssetLoader` (`apps/web/src/render/gltfLoader.ts`) keeping procedural geometry as fallback.
   - Add procedural `CanvasTexture` decals for nameplate, inner wiring diagram, and safety labels.
   - Ensure interior bays have a subtle fill light and camera presets frame components without post obstruction.
   - Implement `updateFromSnapshot` (including X-Ray & FLIR handling) and recursive `.dispose()`.
7. **Wire Worker, UI & 2D Ladder**: Hook into `sim.worker.ts`, add/select SVG ladder schematic component, expose repair/part controls.
8. **Verify & Document**: Complete the Definition of Done below, add the OEM dimension table to `docs/3D_MODELING_AND_UX_STANDARDS.md`, update `docs/ROADMAP_AND_STATUS.md`, and append to `docs/CHANGELOG.md`.

## Playbook B — Adding a New Fault

1. **Check the Field Bible First**: Read the matching equipment class table in `docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md` for authentic customer complaints, visual/audible/FLIR cues, cascading failure physics, and return-to-service checks.
2. Add a `FaultSpec` entry to `packages/catalog/src/faults/` with:
   - Exact `parameterMutations` applied by `applyFaultMutations()` in `apps/web/src/worker/sim.worker.ts`.
   - Realistic customer `symptoms`, accurate `rootCauseExplanation`, and `recommendedRepairAction`.
   - `requiredBaselineTools` — MUST contain only categories that have a `tier === 'baseline'` tool!
   - `compatibleSecondaryFaultIds` (only physically compatible pairings).
   - `linkedConceptIds` matching `QUIZ_BANK` entries so post-job debriefs teach the exact fault encountered.
2. Add the corresponding repair path in `REPLACE_PART` (or interactive action) inside `sim.worker.ts` and `App.tsx`.
3. Add/update unit tests confirming the physics signature appears under the fault and clears cleanly after repair.
4. Update `docs/ROADMAP_AND_STATUS.md` fault count and `docs/CHANGELOG.md`.

## Playbook C — Adding a New Tool Upgrade

1. Add a `ToolDef` entry in `packages/catalog/src/tools/toolCatalog.ts` anchored to a real late-2026 street price.
2. Set `zeroLockoutBaselineId` to an existing `tier === 'baseline'` tool ID in the same category.
3. Describe concrete gameplay ROI (`speedMultiplier`, `capabilities`, `roiCalls`).
4. Run `npm test` to confirm `ToolDefSchema` and `verifyZeroLockoutInvariant` pass.
5. Update `docs/CHANGELOG.md` (and `docs/3D_MODELING_AND_UX_STANDARDS.md` if adding a new 3D pocket mesh).

## Playbook D — Adding Quiz Items / Certification Tracks

1. **Verify Against the 2026 Code Appendix**: Cross-check every numerical limit, legal exemption, effective date, and citation against `docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md` before writing a question.
2. Add `QuizItem` objects to `packages/catalog/src/quizzes/quizBank.ts` with:
   - Valid `track` (`epa608_core`, `epa608_type1/2/3`, `a2l_r290`, `electrical_ladder`, `hot_side_mv`).
   - Matching `conceptId` so `selectPostJobQuizItems` surfaces it after related jobs.
   - Authoritative `authoritativeCitation` (e.g., `NFPA 70E 2024 Art. 120.6`, `40 CFR 84.106`, `UL 60335-2-40`, `SNAP Rule 26`).
2. Run `npm test` to validate against `QuizItemSchema`.
3. Update `docs/ROADMAP_AND_STATUS.md` and `docs/CHANGELOG.md`.

## Definition of Done (Mandatory Before Closing Any Task)

- [ ] Relevant `docs/*.md` files were read **before** editing.
- [ ] Zero DOM/Three.js imports leaked into `packages/*`.
- [ ] Zero hardcoded scripted diagnostic overrides (physics drives readings).
- [ ] `npm run typecheck` passes with 0 errors across all 6 workspaces.
- [ ] `npm test` passes 100% (including new tests for new physics/faults/catalog entries).
- [ ] `npm run build` succeeds cleanly.
- [ ] For UI or 3D changes: verified live in browser at both **`1280×800`** desktop and **`390×844`** mobile with **zero console/page errors**, no horizontal header overflow, and visually inspected screenshot(s).
- [ ] Affected `docs/*.md` (and `README.md` if applicable) updated in the same task.
- [ ] Dated entry appended to `docs/CHANGELOG.md`.
