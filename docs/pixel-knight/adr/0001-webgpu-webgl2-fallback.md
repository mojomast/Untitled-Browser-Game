# WebGPURenderer with a WebGL2 fallback

- Status: Accepted for the Pixel Knight Neon pilot (2026-12-01)
- Not a SPEC.md decision

## Context

The pilot's lighting, TSL materials, and post stack are written against three.js r187's WebGPU path (`three/webgpu`, `three/tsl`, `RenderPipeline`). Players and CI machines do not all expose WebGPU. A headless browser on this project already falls back, and the playable build has to do the same without a second scene graph.

## Decision

`createGame` in `src/game.ts` constructs `WebGPURenderer` from `three/webgpu`. `?gl=1` sets `forceWebGL`. After `renderer.init()`, the backend is read from `renderer.backend.isWebGPUBackend`. WebGPU uses compute particles. WebGL2 uses the instanced path inside `ParticleSystem` (`src/particles.ts`). The same TSL graph in `src/post.ts` and `src/materials.ts` compiles to WGSL or GLSL. Picture style and quality still go through `createPost`.

## Consequences

- One scene graph and one post graph. The fallback is a flag, not a second renderer class in game code.
- `Ultra` GTAO and GPU compute particles only exist when the backend is WebGPU. The sim does not branch on the backend.
- The bundle includes `three/webgpu`. Startup pays for that even when the browser falls back.
- A Godot or Unity port would replace this module, not the content tables. See the coupling section in [ARCHITECTURE.md](../ARCHITECTURE.md).
