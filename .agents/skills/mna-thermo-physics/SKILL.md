---
name: mna-thermo-physics
description: >-
  Headless simulation architecture rules for @hvac/schema, @hvac/sim-electrical,
  @hvac/sim-thermo, @hvac/sim-career, and @hvac/catalog. Use whenever editing
  circuits, MNA nodes, Antoine PT curves, EPA 2026 compliance, faults, tools,
  or Web Worker simulation logic.
---

# FieldCraft 3D — MNA, Thermo & Career Physics Kernel

All electrical, thermodynamic, regulatory, and career rules run **100% headless** inside the Simulation Web Worker (`apps/web/src/worker/sim.worker.ts`) with deterministic unit test coverage.

## 1. Strict Package Isolation

- `packages/schema`, `packages/sim-electrical`, `packages/sim-thermo`, `packages/sim-career`, and `packages/catalog` MUST have **zero DOM, browser, `window`, `document`, or Three.js imports**.
- Dependencies flow strictly one way:
  `@hvac/schema` → (`@hvac/sim-electrical`, `@hvac/sim-thermo`, `@hvac/sim-career`, `@hvac/catalog`) → `@hvac/web`.
- Never hardcode fake "click wire to pass" triggers or static canned meter readouts. Every reading must emerge from the solver.

## 2. Complex MNA Electrical Solver (`@hvac/sim-electrical`)

- Uses `MnaSolver` with complex Gaussian elimination + partial pivoting for AC (`ω = 2π·60`) and DC (`ω = 0`) passes.
- **Carrier 24SCA536 Node Conventions** (must match `SOCK_TERM_*` and `LadderSchematic.tsx`):
  - Line / Disconnect: `DISC_LINE_L1`, `DISC_LINE_L2`, `L1`, `L2`, `T1`, `T2` (**1P+shunt**: `L2` shunts straight to `T2` and `CAP_C` — `T2` stays live whenever disconnect is IN!)
  - 24V Class 2 Control: `SEC_R`, `SEC_FUSE_OUT`, `TSTAT_Y`, `HPS_OUT`, `LPS_OUT`, `COIL_A`, `SEC_C`
  - Dual-Run Capacitor (`45/5 µF`): `CAP_C` (4-blade), `CAP_HERM` (3-blade), `CAP_FAN` (2-blade)
  - Motors & Safety: `COMP_C`, `COMP_S`, `COMP_R`, `FAN_C`, `FAN_S`, `FAN_R`, `GHOST_FLOAT`, `GND`
- **Verified Numerical Benchmarks** (do not regress `packages/sim-electrical/test/mna.test.ts`):
  - Healthy `45/5 µF` cap node voltage: **~372.1 V**; weak `18 µF` cap: **~291.1 V**.
  - Pitted contactor pole drop (`L1 ↔ T1`): **~25.6 VAC** (healthy `< 0.5 VAC`).
  - Ghost voltage (`GHOST_FLOAT ↔ GND`): **~117.17 VAC** on `10 MΩ` vs. **~0.16 VAC** on `3 kΩ` `LoZ`.
  - Live-Ω across energized terminals ruptures the meter ceramic fuse (`fuseBlown = true`).
  - Paired `L1+L2` clamp sums opposite magnetic flux near `0.0 A`; single conductor shows true draw.
  - Pitco SG14 millivolt loop (`millivoltCircuit.ts`): healthy vs. oxidized high-limit spade drop.

## 3. Antoine PT & Thermodynamic Engine (`@hvac/sim-thermo`)

- 3-parameter Antoine PT equations (`antoinePt.ts`) for **6 refrigerants**: `R-410A`, `R-454B`, `R-32`, `R-404A`, `R-134a`, and `R-290`.
- **Separate Dew vs. Bubble curves** (zeotropic blends like `R-454B` have temperature glide):
  - **Superheat** = Suction Line Temp − **Dew** Saturation Temp.
  - **Subcooling** = **Bubble** Saturation Temp − Liquid Line Temp.
- Always pass site `elevationFt` into `atmosphericPsia(elevationFt)` so PT charts and gauges shift accurately at altitude.
- Thermal/frost integration runs at `2 Hz` inside the worker (`dtSec >= 0.5` accumulator or immediate on fault/env commands); electrical MNA solves at `10 Hz` plus immediately on every `SimCommand`.
- Fan coast-down uses Coulomb bearing friction reaching exact **`0 RPM`** within `~2.3 s` of losing power.

## 4. 2026 Regulatory Compliance Rules

- **EPA 40 CFR 84.102 / 84.106** (`epaCompliance.ts`): Applies to appliances with `>= 15.0 lb` HFC charge (e.g., commercial walk-in coolers/freezers). Tracks annualizing & rolling-average leak rates and statutory triggers.
- **UL 60335-2-40 / ASHRAE 15-2022 (A2L)**: `R-454B` / `R-32` units use left-hand `A2L_CGA670_LH` fittings and require RDS mitigation awareness.
- **EPA SNAP Rule 26 / UL 60335-2-89 (R-290 / A3)**: `validateR290ChargeLimit` enforces closed-door `<= 304 g` charge ceilings.

## 5. Career & Zero-Lockout Invariants (`@hvac/sim-career`, `@hvac/catalog`)

- **Strict Zero-Lockout Tool Economy**: Every fault across every tier must remain 100% diagnosable and repairable using strictly `tier === 'baseline'` tools (plus low-fee shop loaners). Every upgrade tool must set a valid `zeroLockoutBaselineId`.
- **Safe Mistake Labs (`isMistakeLab: true`)**: Must enforce `$0` fines, `$0` wasted-parts deductions, `0` trust delta, and `null` delayed callbacks.
- **Fastener/Panel Round-Trip**: Use `packages/sim-career/src/fastenerState.ts` (`getRemovableFastenerGroups`, `removeFastener`, `removePart`, `reinstallPart`, `reinstallFastener`, `buildFastenerManifestCounts`). Every new `ApplianceDef` in `APPLIANCE_CATALOG` is automatically validated against `ApplianceDefSchema` and round-trip closeout invariants in `packages/catalog/test/catalog.test.ts`.

## 6. Verification Gate

After any physics, fault, tool, or catalog change, run:
```bash
npm run typecheck
npm test
```
Both must pass with **0 errors** and **100% test pass**.
