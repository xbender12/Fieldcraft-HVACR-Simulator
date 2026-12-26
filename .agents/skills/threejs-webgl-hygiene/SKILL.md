---
name: threejs-webgl-hygiene
description: >-
  Three.js 0.187.0 WebGL 2 engineering standards, memory disposal rules, mobile
  draw-call/VRAM budgets, and context-loss recovery protocol for FieldCraft 3D.
  Use whenever editing apps/web/src/render/*, shaders, loaders, or render loops.
---

# FieldCraft 3D — Three.js 0.187.0 & WebGL Hygiene

`apps/web` targets **WebGL 2 (`WebGLRenderer`)** as the lean, stable default on desktop and mobile (including iOS Safari 26+ PWAs with strict memory limits).

## 1. Version & Banned APIs

- Pin both `three` and `@types/three` strictly to **`0.187.0`** in `apps/web/package.json`.
- **Never** use deprecated `THREE.Clock`. Drive animation deltas using `performance.now()` clamped to **`dt <= 0.05` s**.
- **Never** call `console.log()` on Three.js objects (`Mesh`, `Scene`, `Material`, `Texture`, `WebGLRenderer`) — it pins references and prevents Safari garbage collection.
- **Never** enable heavy full-screen post-processing, motion blur, TAA, or 32-bit float HDR buffers on mobile.

## 2. Performance & VRAM Ceilings

| Metric | Mobile Target / Ceiling | Desktop Ceiling |
| :--- | :--- | :--- |
| Draw calls / frame | `<= 45` (hard ceiling `60`) | `<= 100` |
| Scene triangles | `<= 45,000` (`<= 25,000` / appliance) | `<= 85,000` |
| GPU VRAM | `<= 64 MiB` | `<= 128 MiB` |
| Skeletal bones | `<= 24` total active | `<= 24` total active |
| Morph targets | `<= 2` active per viewport | `<= 2` active per viewport |
| DPR cap | `1.0–1.5` (preset controlled) | `<= 2.0` |

Batch repeated geometry via `mergeVertexColoredParts` / `THREE.InstancedMesh`. Use demand-driven shadow maps (`shadowMap.autoUpdate = false`, flipping `needsUpdate = true` only when panels/tools move).

## 3. InstancedMesh & Raycast Rules

- After mutating `InstancedMesh` matrices from an initial zero-scale state, always call `mesh.computeBoundingSphere()` (and set `frustumCulled = false` when instances spread dynamically or represent overlays/hitboxes).
- Avoid breaking instancing to highlight a single instance: use the pooled additive Fresnel `PartHighlightOverlay` (`apps/web/src/render/partHighlightOverlay.ts`, `0` DC idle / `+1` DC active).
- Keep reusable `Vector3` / `Quaternion` / `Matrix4` scratch fields hoisted on class instances — **zero per-frame allocations** inside `tick()` / `update()`.
- For interactive panel fasteners, always route through `FastenerMountManager` (`apps/web/src/render/fastenerMount.ts`) and keep screws visible/clickable across the full unit work range (`camDist < Math.max(3.8, 3.8 * lodScale)`).

## 4. Explicit GPU Disposal

On every scene, appliance, or loader teardown:
1. Traverse the removed subtree and call `.dispose()` on every non-shared `BufferGeometry`, `Material`, and `Texture` (`map`, `roughnessMap`, `emissiveMap`, `CanvasTexture`).
2. Detach shared textures (`microMaps`, `envMap`) **before** disposing actor materials so shared assets are not prematurely freed.
3. Dispose offscreen `WebGLRenderTarget`s (loupe, PMREM targets), `OrbitControls`, and `KTX2Loader` (terminates Basis Web Workers).
4. Call `renderer.renderLists.dispose()` before `renderer.dispose()`.

## 5. Lifecycle & `webglcontextlost` Recovery

- Pause the `requestAnimationFrame` loop immediately when `document.hidden === true`, and reset `lastPerfMs = performance.now()` on resume.
- Listen for `webglcontextlost` with `ev.preventDefault()`, ignore stale events from already-detached canvases, and run a visibility-aware rebuild timer (`1000 ms`, capped at **`MAX_REBUILDS = 3`**):
  1. Detach all canvas listeners.
  2. Dispose old `OrbitControls`, `shadow.map`, `glbLoader` (`KTX2Loader`), and `renderLists`, then call `forceContextLoss()` + `renderer.dispose()`.
  3. Recreate `WebGLRenderer`, reattach listeners, rebuild `OrbitControls` + `GlbAssetLoader` + `LightingAndMaterialRig`, and re-apply the current `GraphicsQuality` preset.
- Verify recovery via `window.__SIM_DEBUG__.triggerContextLoss()` and Playwright Test 2.

## 6. Verification Checklist

Before finishing any rendering edit:
1. `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`.
2. Inspect desktop (`1280×800`) and mobile (`390×844`) views via `/browser` or Playwright (`?debug=1`), confirming `0` console/page/network errors and `drawCalls <= 45` / `triangles <= 25,000`.
