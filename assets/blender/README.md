# Blender Source Assets (`assets/blender/`)

Store editable Blender source files (`.blend`) for FieldCraft 3D appliances, swappable components, and tools here.

## Conventions

- Scale: **`1 unit = 1 meter` (`1 mm = 0.001 m`)**, origin at **bottom-front-center floor/pad contact**.
- Apply all scale/rotation transforms (`Ctrl+A`) before exporting.
- Insert named `SOCK_SCREW_*`, `SOCK_TERM_*`, `SOCK_PORT_*`, `SOCK_CLAMP_*`, and `SOCK_PART_*` Empties matching `ApplianceDef` in `packages/catalog/src/appliances/`.
- Export binary `.glb` files to `apps/web/public/models/`, then run:
  ```bash
  npm run optimize:assets
  npm run validate:assets
  ```

See `.agents/skills/blender-gltf-pipeline/SKILL.md` for the complete runbook.
