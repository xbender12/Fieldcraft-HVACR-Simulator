# Physics & Regulatory Compliance Specification (`PHYSICS_AND_COMPLIANCE.md`)

All diagnostic readings in FieldCraft 3D emerge directly from mathematical solvers verified by automated Vitest benchmarks.

## 1. Complex Modified Nodal Analysis (`@hvac/sim-electrical`)

### Formulation
`MnaSolver` (`packages/sim-electrical/src/mnaSolver.ts`) solves:

$$\begin{bmatrix} \mathbf{Y} & \mathbf{B} \\ \mathbf{C} & \mathbf{D} \end{bmatrix} \begin{bmatrix} \mathbf{v} \\ \mathbf{i}_e \end{bmatrix} = \begin{bmatrix} \mathbf{i}_{\text{ext}} \\ \mathbf{e} \end{bmatrix}$$

using complex Gaussian elimination with partial pivoting (`gMin = 1e-12` to prevent singular floating nodes).
- **AC Phasor pass**: `ω = 2π · 60` rad/s. Resistors stamp `1/R`, capacitors stamp `jωC`, motor/coil inductors stamp `1 / (R_w + jωL_w)`.
- **DC pass**: `ω = 0` for millivolt loops and cold ohmmeter resistance tests (voltage sources shorted out, `1 mA` DC test current injected).
- **Ideal transformers**: `(v_p+ - v_p-) - ratio · (v_s+ - v_s-) = 0`.

### Carrier 24SCA536 Electrical Topology (`condenserCircuit.ts`)
- **Nodes**: `GND`, `DISC_LINE_L1`, `DISC_LINE_L2`, `L1`, `L2`, `T1`, `T2`, `CAP_C`, `CAP_HERM`, `CAP_FAN`, `COMP_C`, `COMP_INT`, `COMP_S`, `COMP_R`, `FAN_C`, `FAN_S`, `FAN_R`, `SEC_R`, `SEC_FUSE_OUT`, `TSTAT_Y`, `HPS_OUT`, `LPS_OUT`, `COIL_A`, `SEC_C`, `GHOST_FLOAT`.
- **Real 1-Pole + Shunt Safety Trap**: `L2` is permanently shunted to `T2` (`0.005 Ω`). Only `L1↔T1` breaks when the contactor coil de-energizes — `T2` remains live at `120 VAC` to ground whenever the disconnect is closed.
- **Correct PSC Load Wiring**:
  - `T1` → `COMP_C`, `FAN_C`
  - `T2` (shunted `L2`) → `CAP_C`, `COMP_R`, `FAN_R`
  - `CAP_HERM` → `COMP_S` (Start winding)
  - `CAP_FAN` → `FAN_S` (Start winding)
  - *(Wiring `CAP_C` to `T1` instead of `T2` shorts out the capacitor loop — never regress this topology.)*
- **Indoor 24V Control Transformer**: Referenced to `GND` on `SEC_C` so pulling the outdoor 60A disconnect kills 240V `L1/L2` while 24V control stays alive (matching real split-system behavior).
- **Calibrated Component Values** (nominal `loadFactor = 1.0`):
  - Compressor running AC impedances: `Z_R = 13.98 + j 10.94 Ω`, `Z_S = 21.935 + j 28.038 Ω`
  - Compressor LRA impedance (`capHermUf < 8` or locked rotor): `Z_R = 2.9 + j 1.9 Ω`, `Z_S = 16.0 + j 20.0 Ω`
  - Compressor cold DC windings: `R_CR = 1.1 Ω`, `R_CS = 1.9 Ω`, `R_SR = 3.0 Ω` (`COMP_C → COMP_INT` opens on internal overload so `C–S = OL`, `C–R = OL`, `S–R = 3.0 Ω`!)
  - Contactor coil: `14.5 Ω + j 32 Ω` (pull-in `>= 18 VAC`, chatter `14–17 VAC`, drop-out `< 15 VAC`)
  - Contactor pole (`L1–T1`): `0.02 Ω` healthy, `1.8 Ω` pitted
  - 3A ATC fuse trips when secondary current `> 3.2 A`
  - Stray conduit capacitance (`DISC_LINE_L1 → GHOST_FLOAT`): `1.2 nF` (`|Z_c| = 2.21 MΩ` at 60 Hz)

### Virtual True-RMS Multimeter & Clamp (`meterModel.ts`)
- `VAC_*` / `VDC_*`: stamps `10 MΩ` across probes (exposes stray ghost voltages).
- `VAC_LOZ`: stamps `3 kΩ` across probes (collapses ghost voltage immediately).
- `OHMS_*` / `CONT`: checks live voltage first — if `|V_ab| > 15 V`, sets `fuseBlown = true` and emits `BlackBoxEvent('meter_fuse_blown')`. On dead circuits, injects `1 mA` DC and adds `0.2 Ω` test-lead resistance (`<= 0.3 Ω` NFPA 70E probe check).
- `CAP_UF`: rejects live circuits (`> 15 V`); injects `1 VAC` at 60 Hz and computes `C = Im(Y_meas) / ω` — flags parallel winding skew if `Re(Y_meas) > 0.005 S` (wire not isolated).
- `AMPS_CLAMP`: reads RMS branch current magnitude; clamping `BUNDLE_L1_L2` sums opposing phasors to `~0.0 A`.

### Verified Numerical Benchmarks (`packages/sim-electrical/test/mna.test.ts`)

| Scenario | Verified Benchmark |
| :--- | :--- |
| Healthy 240V Condenser (`45/5 µF`) | `T1–T2 ≈ 239.7 V`, `HERM–C ≈ 372.1 V`, drop `≈ 0.3 V`, `I_comp ≈ 14.6 A`, shift `≈ 92.7°` |
| Weak Capacitor (`18/5 µF`) | `T1–T2 ≈ 239.8 V`, `HERM–C ≈ 291.1 V`, shift `≈ 117.7°` |
| Open HERM Cap (`0/5 µF`) | Stalls off-run, `HERM–C ≈ 236 V`, `I_comp > 40 A` (LRA) |
| Pitted Contactor (`1.8 Ω`) | Pole drop **`≈ 25.6 V`**, `T1–T2 ≈ 214.9 V`, `HERM–C ≈ 333.7 V` |
| Stray Ghost Voltage (`1.2 nF`) | Standard 10 MΩ: **`117.17 VAC`** (warning) → LoZ 3 kΩ: **`0.16 VAC`** |
| Live-Ω Probe (`240 VAC`) | Blows HRC ceramic fuse + emits `meter_fuse_blown` Black Box event |
| C-S-R + Hot Overload | `R_SR ≈ R_CR + R_CS` (`3.0 Ω`); overload gives `C–S = OL`, `S–R = 3.0 Ω` |
| Clamp `L1 + L2` Pair | Phasor sum cancels to `< 0.5 A` |
| Pitco SG14 Millivolt Loop (legacy `0.25 Ω` vs `2.75 Ω`) | `146.1 mA`, valve `292.1 mV` (pulls in) vs corroded `187.1 mV`, safety drop `257.2 mV` (fails `< 200 mV`) |
| Pitco SG14 9-Node MNA Healthy (`720 mV` / `2.2 Ω`) | Unloaded (pilot coil `10.4 Ω`) **`~594 mV`** → loaded `TP↔TH_TP` **`330.8 mV`**, `TH↔TH_TP` **`290.2 mV`** (pulls in `>= 200 mV`) |
| Pitco SG14 9-Node MNA Weak Thermopile (`460 mV` / `3.8 Ω`) | Holds pilot unloaded **`~337 mV`** → collapses under load to **`152 mV` (`TP`) / `133 mV` (`TH`)** (`< 200 mV`, fails pull-in) |
| Pitco SG14 9-Node MNA Corroded Spades (`+2.5 Ω`) | `HL_1↔HL_2` drop **`~133 mV`**, `TSTAT_1↔TSTAT_2` drop **`~106 mV`**, valve `TH↔TH_TP` **`179.5 mV`** (`< 200 mV`) |
| Pitco SG14 9-Node MNA Open Main Coil / Dead Ω | Open coil holds `TH >= 350 mV` at `0 mA`; live Ω rejects `> 150 mV` as `LIVE mV` (never blows 600V fuse); isolated `TH↔TH_TP` reads **`2.2 Ω`** (`2.0 Ω + 0.2 Ω` lead) |

### Pitco SG14 9-Node Millivolt Topology (`pitcoCircuit.ts`, `v0.10.0`)
- **Nodes** (DC pass `ω = 0`, reference `TH_TP`): `TP`, `TH_TP`, `TH`, `HL_1`, `HL_2`, `DRAIN_1`, `DRAIN_2`, `TSTAT_1`, `TSTAT_2` (plus internal `TP_SRC`, `TP_LEAD_POS`, `TP_LEAD_NEG`).
- **Dynamic 6-Wire Harness**: `W_TP_VALVE_POS`, `W_TP_VALVE_NEG`, `W_TP_HL1`, `W_HL2_DRAIN1`, `W_DRAIN2_TSTAT1`, `W_TSTAT2_TH` stamped directly from player-landed endpoints.
- **Coils & Switches**: `10.4 Ω` pilot safety holding coil (`TP ↔ TH_TP`, holds `>= 150 mV`), `0.08 Ω` healthy series contacts (450°F manual-reset Hi-Limit `PP10084`, drain-valve interlock switch, `200–400°F` operating thermostat; corroded spades add `+1.4 Ω` HL & `+1.1 Ω` TSTAT), and `2.0 Ω` main gas valve operator coil (`TH ↔ TH_TP`, pulls in `>= 200 mV`).
- **8 Fault Modes**: `pitco_weak_thermopile`, `pitco_tripped_hi_limit`, `pitco_welded_tstat`, `pitco_open_tstat`, `pitco_clogged_pilot` (`280 mV` / `2.8 Ω` lazy yellow flame), `pitco_corroded_spades`, `pitco_open_drain_switch`, and `pitco_failed_gas_valve`.

## 2. Thermodynamics & Antoine PT Engine (`@hvac/sim-thermo`)

### 3-Parameter Antoine Saturation Equation (`antoinePt.ts`)
Fitted directly against NIST REFPROP 10.0 / CoolProp 8.0 / Chemours tables (`-20°F` to `120°F`):

$$P_{\text{psia}}(T_C) = \exp\!\left(A + \frac{B}{T_C + C}\right), \qquad T_C(P_{\text{psia}}) = \frac{B}{\ln(P_{\text{psia}}) - A} - C$$

| Refrigerant | Class / GWP | Bubble `A, B, C` | Dew `A, B, C` | Glide @ 40°F | 40°F Sea-Level Ref |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `R-410A` | A1 / 2088 | `13.3721, -2329.62, 270.28` | `13.3911, -2341.71, 270.98` | `0.2°F` | Bub `118.8` / Dew `118.4 psig` |
| `R-454B` | A2L / 466 | `13.1987, -2267.46, 266.83` | `13.4429, -2408.80, 274.25` | `2.3°F` | Bub `112.0` / Dew `107.0 psig` |
| `R-32` | A2L / 675 | `13.4470, -2350.54, 270.85` | *(Pure)* | `0.0°F` | `121.0 psig` |
| `R-404A` | A1 / 3922 | `12.9826, -2286.23, 268.92` | `12.9790, -2273.67, 267.04` | `0.9°F` | Bub `86.9` / Dew `85.4 psig` |
| `R-448A` | A1 / 1387 | `12.9756, -2253.27, 265.90` | `13.4811, -2490.87, 271.70` | `10.1°F` | 25°F: Bub `64.8` / Dew `50.7 psig` |
| `R-449A` | A1 / 1397 | `13.5015, -2569.66, 285.15` | `11.9120, -1671.60, 220.00` | `9.1°F` | 25°F: Bub `64.0` / Dew `50.4 psig` |
| `R-134a` | A1 / 1430 | `12.6436, -2183.50, 245.44` | *(Pure)* | `0.0°F` | `35.0 psig` |
| `R-290` | A3 / 3 | `12.3068, -2134.72, 264.30` | *(Pure)* | `0.0°F` | `63.9 psig` |

- **Zeotropic Blend Rule**: **Superheat** ALWAYS uses **Dew** saturation temp (`T_suc - T_sat_dew`); **Subcooling** ALWAYS uses **Bubble** saturation temp (`T_sat_bubble - T_liq`).
- **Altitude & Vacuum**: `P_atm(elevationFt) = 14.696 * (1 - 6.87535e-6 * elevationFt)^5.2561` (`12.23 psia` at `5,000 ft` → `+2.47 psi` higher gauge reading). Sub-atmospheric pressure converts via `inHg vac = -P_psig / 0.491154`.

### Vapor-Compression Cycle Coupling (`vaporCycle.ts`)
- First-order thermal inertia (`tau = 4.5–8 s`) acceleratable by `4×` Time-Lapse.
- Feeds `compressorLoadFactor` (`0.8..1.38`) back into MNA compressor running impedance so dirty condensers or hot ambients visibly raise amp draw.
- **Fault signatures**:
  - Dirty condenser (`condenserBlockagePct`) → degrades coil UA → head pressure surges `+60–150 psig` → can trip HPS.
  - Undercharge (`chargeLossOz`) → drops suction pressure, raises SH, collapses SC, drops `T_evap < 32°F` → grows frost `frostThicknessMm`.
  - Restricted drier (`drierRestrictionLevel`) → creates `> 6–11.5°F` ΔT across Sporlan drier (`drierInTempF - drierOutTempF`).
  - Mechanical HPS cutout `>= 610 psig` (resets `<= 420 psig`); LPS cutout `<= 48 psig` (resets `>= 95 psig`).
  - Recovery pulls to `0 oz` before vacuum pump is permitted; vacuum pulls toward `280 µm` (or `1400 µm` with unfixed leak); decay test passes at `<= 500 µm` after `60 s`.
  - Computes real surface temperatures (`contactorL1F`, `capacitorCanF`, `compressorShellF`, `condenserTopF`, `drierInF`, `drierOutF`) driving the FLIR Ironbow overlay.

### Commercial Gas Fryer Oil Vat Thermal & Runaway Model (`oilVatModel.ts`, `v0.10.0` / `v0.11.0`)
- Models a **45 lb** Pitco SG14 tube-fired oil vat at **`4.0" W.C.` NG** (`10.0" W.C.` LP) nominal manifold pressure:
  - First-order heating (`3.55 °F/s` scaled by manifold pressure) vs. ambient/pilot cooling with **`±5°F`** operating thermostat hysteresis (`200–400°F` dial, default `350°F`).
  - **Kitchen Ambient Temperature Coupling (`v0.11.0`)**: Accepts optional `ambientTempF` (clamped **`74–104°F`**, default `86°F`) driven by `ScenarioEnvironmentConfig` / `SET_ENVIRONMENT`, subtly modulating heat-up and cooldown thermal losses while preserving finite guards across all temperatures.
  - **Career Calendar & Regional Seasonal Climate (`v0.11.0`, `climateProfiles.ts`, `calendar.ts`, `scenarioGenerator.ts`)**: Advances in-game dates (`Jun 15` start, leap-year safe) across Career calls and maps seasons (`spring`/`summer`/`fall`/`winter`) into realistic regional ambient bands (`50–112°F` clamped outdoor AC, `74–104°F` commercial kitchen) fed straight into `stepVaporCycle` and `stepOilVat`. Guided tutorials (`OB-01`–`OB-04`, `FRY-01`–`FRY-03`, `LAB-01`–`LAB-04`) lock deterministic `tutorial_fixed` conditions.
  - **Welded-Thermostat Runaway Cascade**: Oil surpasses **`375°F`** smoke point (`vatOilSmokeLevel` drives instanced smoke puffs), flue stack climbs **`> 900°F`**, and **`450°F` PP10084 manual-reset Hi-Limit** trips open (killing pilot & main gas). Manual reset (`canResetHiLimit`) stays locked until oil cools **`< 405°F`** (`45°F` cooldown differential).
  - Computes 6 real-time FLIR surface temperatures (`vatOilF`, `flueStackF`, `heatTubesF`, `gasValveBodyF`, `pilotAssemblyF`, `hiLimitBulbF`) and supports NFPA 54 non-corrosive soap-bubble union testing (`APPLY_SOAP_BUBBLES`).

### Commercial Medium-Temp Walk-In Cooler Model (`walkinCircuit.ts`, `walkinCoolerModel.ts`, `v0.16.0` Pass 2)
- **Two-Zone 208/240 VAC Single-Phase Pump-Down MNA (`walkinCircuit.ts`)**: Zone 1 (rooftop condensing unit: `DISC_L1/L2` → `HPC_IN/OUT` → `LPC_IN/OUT` → `CON_COIL_A/B`, 3-pole contactor, compressor + 25 µF start kit, condenser fan) and Zone 2 (indoor box: Paragon 8145 defrost time clock `TIMER_1/N/3/4` → `TSTAT_1/2` → liquid-line solenoid `SOL_1/2`, evap fans `EFAN_1/2`). Supports cold Ω continuity checks, live-Ω meter fuse blow (`> 15 VAC`), pitted contactor pole drop, and `0.2 Ω` lead resistance.
- **Thermo & Multi-Refrigerant Coupling (`walkinCoolerModel.ts`)**: Supports **`R-404A`**, **`R-448A`** (`~10.1°F` glide), **`R-449A`** (`~9.1°F` glide), and **`R-134a`** with refrigerant-specific Johnson P70 LPC/HPC cut-out/cut-in limits (`WALKIN_DIAGNOSTIC_THRESHOLDS`), liquid-only charge warnings on zeotropic blends, pump-down cycle (`cooling` / `pumping_down` / `pumped_down` / `defrost` / `hpc_lockout` / `off`), off-cycle defrost (`360 min` / `25 min`), sight-glass flashing, filter-drier ΔT (`> 5°F`), FLIR surface temperatures, and 21 fault modes (`WALKIN_COOLER_FAULTS`).

## 3. 2026 U.S. Regulatory Compliance Rules (`epaCompliance.ts`)

1. **EPA 40 CFR Part 84, Subpart C (effective Jan 1, 2026)**:
   - Lowers HFC / GWP > 53 leak-repair trigger from 50 lb ODS down to **`>= 15 lb` full charge** for covered commercial refrigeration, chillers, and IPR. **Explicit Scope Exclusion (`40 CFR 84.106(a)(3)(ii)`):** residential and light-commercial AC/heat pump subsectors (split ACs, heat pumps, light-commercial RTUs) are **exempt** from Subpart C leak-repair rules even at `>= 15 lb`.
   - Formulas:
     - **Annualizing**: `(addedLbs / fullChargeLbs) * (365 / min(daysSinceLastAddition, 365)) * 100`
     - **Rolling Average**: `((lbsAddedPast365Days + addedLbs) / fullChargeLbs) * 100`
   - Triggers: **10%** (comfort cooling), **20%** (commercial refrigeration), **30%** (IPR).
   - Exceeding trigger starts a **30-day** repair clock (**120 days** for IPR shutdown) with initial + **10-day follow-up** verification tests.
   - Chronic leakers (`>= 125%` of full charge/year) require a **March 1 EPA HAWK** report (`40 CFR 84.106(j)`; first CY 2026 reports due March 1, 2027; `>= 3`-year record retention).
   - Statutory penalty reference (`40 CFR § 19.4`, 90 FR 1375): up to **`$59,114/day`** administrative (`$472,901` cap) / **`$124,426/day`** judicial.
2. **A2L Mildly Flammable (`R-454B`, `R-32`) — UL 60335-2-40 (4th Ed.) & ASHRAE 15-2022**:
   - Light green-gray cylinders with red shoulder/band, left-hand reverse cylinder threads (**`CGA 164 / CGA 166`**, `1/4"` LH adapter required), **resettable pressure relief valves** (never rupture discs), **liquid charge only** (vapor charging `R-454B` flags blend fractionation warning + safety violation), A2L-rated recovery/vacuum gear, `150–375 psig` Carrier N₂ pressure test max.
   - **RDS Mitigation (`UL 60335-2-40 Annex LL`)**: triggers at **`25% LFL (+0%, −1%)`**, detector signal **`<= 30 s`**, actuation **`<= 15 s`**, indoor circulation blower **`>= 5 min`** floor (Carrier Puron Advance holds `>= 10 min` + 5-min ON delay). `R-454B` RCL = **`3.1 lb/1,000 ft³`**.
3. **A3 Propane (`R-290`) — EPA SNAP Rule 26 (`89 FR 50410`) & UL 60335-2-89 (2nd Ed.)**:
   - Per-circuit ceilings: **`304 g`** (`8 × LFL`) closed-door/drawer commercial cabinets; **`494 g`** (`13 × LFL`) open display cases without doors (household `57 g`). Illegal to retrofit R-404A/R-134a to R-290; `40 CFR 82.154(a)(1)` exempts small venting clear of ignition; tubing cutters only + full dry N₂ purge–evacuate–purge before brazing.
4. **EPA Section 608 / ESCO 10th Edition (Aug 28, 2026 Test Bank) & NFPA 70E 2024/2027 Transition (`v0.9.16`)**:
   - Updated EPA 608 test bank effective **August 28, 2026** (retiring 2018 exam by **January 1, 2027**). Type II high-pressure recovery: **`0 in. Hg` (`0 psig`)** for `< 200 lb`, **`10 in. Hg`** for `>= 200 lb`. Type I small appliances: **`90%` (operating) / `80%` (dead)** or **`4 in. Hg`**.
   - **NFPA 70E-2024 Art. 120.6(7)** (and **2027 14th Ed.** effective May 6, 2026): Live–Dead–Live mandatory **at each point of work** (phase-to-phase AND phase-to-ground, `>= 50 V`).
5. **OSHA 1910.147(d)–(e) Return-to-Service & FLIR/Fault Calibration (`v0.9.16`)**:
   - `runWorkspaceIntegrityCheck` blocks Apprentice closeout whenever the personal red LOTO padlock remains attached, the 60A disconnect block is pulled OUT, the NEMA 3R door is left open, or active tools remain unreturned (Journeyman/Master applies a `$45`/tool deduction without carrying tools into the next job).
   - `ac_open_fan_cap` drives `fanRunning = false`, `fanRpm = 0`, `fanWobble = true` (gated by energized contactor & closed disconnect), strained 120 Hz stall hum, motor end-bell **`> 180°F`** on FLIR, and rapid head-pressure surge (`+62°F` condensing loss) toward the `610 psig` HPS cutout with metallic `overload_click` SFX.
   - `vaporCycle.ts` FLIR calibration: pitted `1.8 Ω` contactor **`> 180°F`**, `compOverloadTripped` dome **`> 165°F`**, restricted drier renders visibly cold on Ironbow (`st.drierOutF - drierDeltaTF * 1.4`).
   - `QUIZ_BANK` (**24 items**) & Pocket Cards synced against [docs/HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md](./HVACR_DIAGNOSTIC_CUES_AND_STANDARDS.md) (`±5%` rated cap tolerance / `> ±6%` condemn, `> 1.5 VAC` contact drop condemn, `selectPostJobQuizItems` strict `linkedConceptIds` filtering).
6. **Dynamic Player-Landed Wiring & 3-Strike Bare-Hand Safety (`v0.9.21`)**:
   - `WIRE_ENDPOINT_SPECS` feeds actual player-landed endpoints (`fromNodeId` / `toNodeId`) straight into `stampCondenserNetwork()`. Swapping `W_HERM_COMPS` (`COMP_S`) onto `CAP_FAN` (5 µF) or landing `W_T1_CAPC` onto `T1` instead of `T2` triggers real MNA compressor LRA stall (`> 35–40 A`) and fan failure without scripted triggers; removing the contactor, capacitor, or fan motor omits its MNA branch cleanly (`1e9 Ω` bleed resistors prevent singularities).
   - Pulling or landing bare-handed high-voltage wires, mounting fasteners, or components while `disconnectClosed === true` (or touching capacitor terminals while `capStoredVolts > 20 V`) increments `safetyStrikes` (`0 → 3` per ticket), triggering arc/vocal/heartbeat feedback on Strikes 1–2 and terminating the call on Strike 3 (`safetyGameOver = true`).
