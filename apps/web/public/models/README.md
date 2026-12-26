# Runtime glTF 2.0 Models (`apps/web/public/models/`)

Place optimized **Meshopt + KTX2** `.glb` appliance and component binaries here.

The runtime loader (`apps/web/src/render/gltfLoader.ts`) fetches models from `/models/<name>.glb` and automatically falls back to procedural Three.js geometry when a `.glb` is not yet present—so missing files cause **zero** errors or regressions.

## Mandatory Quality Gate

Every `.glb` committed here must pass:
```bash
npm run optimize:assets
npm run validate:assets
```

`validate:assets` rejects any file with Khronos `gltf-validator` Severity 0 errors, non-KTX2 embedded textures, or `> 25,000` triangles.
