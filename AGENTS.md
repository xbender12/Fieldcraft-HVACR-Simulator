# FieldCraft 3D — Agent & Contributor Directives (`AGENTS.md`)

> **Always-on workspace rule.** Every contributor and AI coding agent working in this repository MUST follow these directives on every task.

## 1. Mandatory Documentation-First Workflow

1. **Before editing ANY code, schema, asset, or config:**
   - Read the relevant documentation file(s) in `docs/` first so your change aligns strictly with existing schemas, physics models, OEM scale/socket conventions, and UX rules.
   - Use the Documentation Map below to pick the right docs for the task.
2. **After making ANY change (features, fixes, refactors, new equipment, faults, tools, or quizzes):**
   - Update every affected document in `docs/` (and `README.md` if commands, features, or structure changed) **in the same task**.
   - Append a dated entry to `docs/CHANGELOG.md` describing what changed and how it was verified.
   - Update `APP_VERSION` and prepend a matching entry to `PATCH_NOTES` in `apps/web/src/data/patchNotes.ts` so the in-game Steam-style Main Menu version badge and Patch Notes hub never drift out of sync.
   - Never leave docs stale or out of sync with actual source files, scripts, or test benchmarks.

## 2. Gold-Standard Non-Negotiable Invariants

1. **Strict Package Isolation**
   - `packages/schema`, `packages/sim-electrical`, `packages/sim-thermo`, `packages/sim-career`, and `packages/catalog` MUST have **zero DOM, browser, or Three.js imports**.
   - Dependencies flow strictly one way: `@hvac/schema` → `@hvac/sim-*` & `@hvac/catalog` → `@hvac/web`.
2. **Physics Realism Over Scripted Triggers**
   - All voltages, drops, currents, phase shifts, ghost voltages, blown meter fuses, C-S-R ohms, and millivolt loops MUST emerge from the Complex MNA solver (`@hvac/sim-electrical`).
   - All pressures, superheat (Dew), subcooling (Bubble), frost growth, drier ΔT, HPS/LPS trips, and FLIR surface temperatures MUST emerge from the Antoine PT + vapor-compression kernel (`@hvac/sim-thermo`).
   - Treat [docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md](./docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md) as the single source of truth for realistic customer complaints, visual/audible/FLIR cues, cascading failure physics, return-to-service closeouts, and 2026 U.S. code citations.
   - Never hardcode fake "click wire to pass" or static canned meter readouts.
3. **Real-World OEM Modeling Accuracy**
   - **Mandatory OEM Reference Check**: Before modeling ANY appliance, component, or tool (procedural or Blender `.glb`), verify real-world OEM product data, installation/service manuals, and exploded parts diagrams for exact millimeter dimensions, nameplate specs, cabinet construction (corner posts, louver seams, service valve cutouts, control-box bulkheads, panel access openings), terminal/pin layouts, and wire color conventions.
   - Scale: **`1 mm = 0.001 m`**, origin **`Y = 0`** at appliance bottom-front-center floor contact.
   - Preserve exact named socket conventions (`SOCK_SCREW_*`, `SOCK_TERM_*`, `SOCK_PORT_*`, `SOCK_CLAMP_*`, `SOCK_PART_*`) so procedural Three.js rigs and future Blender Meshopt+KTX2 `.glb` swaps share one contract.
4. **Strict Zero-Lockout Tool Economy**
   - Every fault across every career tier MUST remain 100% diagnosable and repairable using strictly `tier === 'baseline'` tools (plus low-fee shop loaners).
   - Every upgrade tool MUST reference a valid `zeroLockoutBaselineId` with `tier === 'baseline'`. Verified automatically by `verifyZeroLockoutInvariant` in `npm test`.
5. **Three.js `0.187.0` & WebGL Hygiene**
   - Keep `three` and `@types/three` pinned to `"0.187.0"`. Default to `WebGLRenderer` (WebGL 2).
   - **Never** use deprecated `THREE.Clock`; drive animation deltas with `performance.now()` clamped to `dt <= 0.05`.
   - Dispose all non-shared `BufferGeometry`, `Material`, `Texture`, and invoke `renderer.renderLists.dispose()` on teardown.
   - Pause the render loop when `document.hidden === true`, handle `webglcontextlost` with visibility-aware rebuild (capped at 3 rebuilds), and never `console.log()` Three.js objects.
   - Target mobile draw calls `<= 45` (hard ceiling `60`) using `InstancedMesh` and shared materials.
6. **Accessibility, Audio & Mobile-First UX**
   - Dual-channel wire encoding: authentic field insulation colors + toggleable **Okabe-Ito `CVD` mode** + white heat-shrink ferrule ID collars.
   - Full-screen **diegetic 3D viewport** (`100vw × 100vh` on both desktop `1280×800` and mobile `390×844`): zero docked side/bottom menus, zero horizontal overflow in floating HUD rails.
   - Reset scrollable modal `.tab-body` / `.tablet-body` `scrollTop = 0` on tab switch.
   - Gate `AudioContext` unlock and `navigator.vibrate()` behind user gesture (`this.unlocked`) so zero browser intervention errors appear on startup.
7. **Honest Documentation & Verified Quality Gates**
   - Keep `Implemented` vs. `Planned` clearly separated in all docs.
   - Do not finish any code task without passing:
     - `npm run typecheck` (0 errors across all 6 workspaces)
     - `npm test` (100% Vitest pass)
     - `npm run build` (clean Vite production build)
     - Live browser verification at desktop (`1280×800`) and mobile (`390×844`) for any UI or 3D change (0 console/page errors).
8. **Clean Git Checkpoint Before `/swarm` Runs**
   - Before launching any `/swarm` run, verify `git status` is clean and create a checkpoint commit (e.g., `git commit -m "chore: pre-swarm checkpoint"`) so any bad multi-agent pass can be cleanly rolled back.

## 3. Quick Documentation Map

| Document | Read Before Editing |
| :--- | :--- |
| [README.md](./README.md) | Onboarding, npm scripts, project overview |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Monorepo structure, Web Worker protocol, IndexedDB, `window.__SIM_DEBUG__` |
| [docs/PHYSICS_AND_COMPLIANCE.md](./docs/PHYSICS_AND_COMPLIANCE.md) | `@hvac/sim-electrical`, `@hvac/sim-thermo`, Antoine PT, 2026 EPA/A2L/R-290 rules |
| [docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md](./docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md) | Authoring faults, customer complaints, sensory/FLIR/audio cues, return-to-service gates, or 2026 compliance quizzes across all 11 equipment classes |
| [docs/3D_MODELING_AND_UX_STANDARDS.md](./docs/3D_MODELING_AND_UX_STANDARDS.md) | Three.js rigs, OEM dimensions, sockets, Verlet wires, HUD, audio, mobile UX |
| [docs/ADDING_CONTENT_GUIDE.md](./docs/ADDING_CONTENT_GUIDE.md) | Adding appliances, faults, tools, tickets, or quizzes + Definition of Done |
| [docs/ROADMAP_AND_STATUS.md](./docs/ROADMAP_AND_STATUS.md) | Checking what is implemented (`v0.9.16`) vs. planned next |
| [docs/CHANGELOG.md](./docs/CHANGELOG.md) | Recording every notable change after finishing a task |
