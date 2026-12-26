---
name: blender-gltf-pipeline
description: >-
  Rules and workflow for authoring, saving, exporting, optimizing, and
  validating FieldCraft 3D Blender assets (.blend to Meshopt+KTX2 .glb) via
  /blender or the CLI asset pipeline. Use whenever modeling HVAC/R equipment,
  components, or tools in Blender or running optimize:assets / validate:assets.
---

# FieldCraft 3D — Blender to glTF 2.0 Pipeline

Field transferability is the core mandate: every model must preserve real-world OEM millimeter proportions so a technician recognizes fasteners, terminal blocks, service ports, and wiring layouts immediately.

## 1. Safety & Session Rules

- **Never** call `read_factory_settings()` in Blender (it unloads the Blender Lab MCP add-on).
- **Mandatory OEM Manual Verification**: Before modeling ANY appliance, component, or tool, verify real-world OEM product data, installation/service manuals, and exploded parts diagrams to confirm exact millimeter proportions, corner posts, louver seams, service-valve cutouts, control-box bulkheads, panel access openings, and terminal layouts. Record the verified specs in `docs/3D_MODELING_AND_UX_STANDARDS.md`.
- Work with `1 unit = 1 meter` (`1 mm = 0.001 m`).
- Save source files to `assets/blender/<asset_name>.blend`.
- Export runtime binaries to `apps/web/public/models/<asset_name>.glb`.

## 2. Geometry, Origin & Art Direction

- **Style**: **Low-Poly Crisp Stylized Industrial** — clean beveled silhouettes (`1–2 mm` chamfers), weighted face normals so specular rim highlights define edges without heavy 4K normal-map stacks.
- **Origin**: Place the world origin at the appliance's **bottom-front-center floor/pad contact** (`Y = 0` in glTF / Three.js, `Z = 0` in Blender before Y-up export).
- **Transforms**: Always apply Scale and Rotation (`Ctrl+A` → *All Transforms*) before exporting.
- **Moving Pivots**: Align each moving part's origin to its true mechanical axis (fan hub, door hinge pin, contactor plunger travel axis, valve stem).
- **Never export flexible cables/hoses**: Keep conductors, multimeter leads, charging hoses, and copper tubing procedural in Three.js (`VerletCable` / `CatmullRomCurve3` + `TubeGeometry`).
- **Batch repeated hardware**: Fasteners and aluminum coil fins are batched via `THREE.InstancedMesh` or `FastenerMountManager` at runtime.

## 3. Triangle & Material Budgets

| Budget | Mobile Target | Hard Ceiling |
| :--- | :--- | :--- |
| Appliance triangles | `<= 20,000` | **`25,000` tris** |
| Tool bag + tools | `<= 10,000` | `12,000` tris |
| Scene total | `<= 45,000` | `45,000` (mobile) / `85,000` (desktop) |
| Draw calls / frame | `<= 45` | `60` (mobile) / `100` (desktop) |
| VRAM | `<= 64 MiB` | `64 MiB` (mobile) / `128 MiB` (desktop) |

Material roughness/metalness baselines (`MeshStandardMaterial` friendly):
- Polished brass / copper: `roughness 0.20–0.25`, `metalness 0.88–0.92`
- Brushed aluminum / stainless steel: `roughness 0.25–0.38`, `metalness 0.72–0.85`
- Painted galvanized sheet metal: `roughness 0.42–0.48`, `metalness 0.30–0.40`
- Matte molded ABS / rubber: `roughness 0.70–0.92`, `metalness 0.05`

Use **vertex colors / baked AO** wherever possible. For texture decals (nameplates, wiring diagrams, GHS A2L, NFPA 70E labels), export **KTX2 (`KHR_texture_basisu`)**: ETC1S for painted trim/AO, UASTC for sharp text decals. Avoid embedded PNG/JPEG/WebP textures in `.glb`.

## 4. Mandatory `SOCK_*` Empty Naming Contract

Place Blender **Empty** nodes directly in the exported hierarchy so `apps/web/src/render/gltfLoader.ts` binds them automatically into `socketAnchors` and `terminalAnchors`:

- **Fasteners**: `SOCK_SCREW_<panelId>_<n>` (`+Z` extraction axis) — e.g. `SOCK_SCREW_PANEL_ELEC_1`
- **Electrical Terminals**: `SOCK_TERM_<partId>_<pinName>` — e.g. `SOCK_TERM_CON1_L1`, `SOCK_TERM_CAP1_HERM`, `SOCK_TERM_COMP1_C`
- **Refrigerant Service Ports**: `SOCK_PORT_<side>_<threadType>` — e.g. `SOCK_PORT_SUC_SAE14`
- **Amp-Clamp Targets**: `SOCK_CLAMP_<wireId>`
- **Swappable Part Mounts**: `SOCK_PART_<slotId>` — e.g. `SOCK_PART_CAP1`, `SOCK_PART_CON1`

Cross-check every socket name against the corresponding `ApplianceDef` in `packages/catalog/src/appliances/`.

## 5. Export, Optimize & Validate Workflow

1. Save source file: `assets/blender/<name>.blend`.
2. Export `.glb` (glTF 2.0 Binary, `+Y Up`, Apply Modifiers, Include Punctual Lights off unless required, Include Custom Properties off, Selected/Scene Objects as needed) to `apps/web/public/models/<name>.glb`.
3. Run the optimizer (`dedup` → `prune` → `quantize` → `EXT_meshopt_compression` + KTX2 when `toktx` is installed):
   ```bash
   npm run optimize:assets
   ```
4. Run the mandatory Khronos validation gate (rejects any Severity 0 error, any non-`image/ktx2` embedded texture, or any model `> 25,000` triangles):
   ```bash
   npm run validate:assets
   ```
5. Keep `apps/web/src/render/appliances/*.ts` procedural fallback intact until the `.glb` passes `validate:assets` and live desktop (`1280×800`) + mobile (`390×844`) visual QA via `/browser` or Playwright.
6. Record real OEM dimensions in `docs/3D_MODELING_AND_UX_STANDARDS.md` and note changes in `docs/CHANGELOG.md`.
