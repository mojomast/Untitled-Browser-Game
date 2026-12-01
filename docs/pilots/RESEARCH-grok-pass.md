# Research notes — Grok pass on Pilot B2 (Little Fox Neon)

**Survey date:** 2026-11-30 (task brief) / written 2026-12-01.  
**Scope:** browser-game UI/UX and three.js r187 practice, applied as a proposal on `pilot/little-fox-neon`. This does not lock [SPEC.md](../../SPEC.md). The previous graphics and combat research stays in [little-fox-neon.md](little-fox-neon.md).

## (a) Browser game UI, HUD, and input

Sources read for this pass:

- Google Playables design certification: typography, touch targets, button states, keyboard, tutorials, pause ([Playables design best practices](https://developers.google.com/youtube/gaming/playables/certification/best_practices_design)).
- HTML5 game UI patterns: every input is first-class, HUD in the corners, one primary action, pause on Escape and Start, pause when the tab hides, toasts vs modals ([HTML5 Game Design](https://html5gamesstudio.com/guides/html5-game-design)).
- HUD accessibility: scale the whole HUD if per-element layout is too costly, pair health with a readable form, always give audio and visual feedback ([Head-Up Display guidelines](https://www.accessiblegamedesign.com/guidelines/HUD.html)).
- Game Accessibility Guidelines basics as summarized by Unity: remap or at least full keyboard reach, readable type, contrast, no information by color alone or by sound alone, separate volume, large touch targets, difficulty options, saved settings ([Video Game UI Basics](https://unity.com/blog/video-game-ui-ux-basics)).
- BBC GEL games framework: touch, mouse, and keyboard (including an exit), 4.5:1 body text, visible focus, hit areas, replayable onboarding, a way to stop non-essential motion and audio ([BBC GEL Games framework](https://www.bbc.co.uk/gel/features/games-framework)).

Practices this pass treats as current:

1. **Readability.** Body UI text aims for about 4.5:1 against its paper background (WCAG 2.1/2.2, as cited by Playables and GEL). Small HUD chips use dark ink on a light paper pill, not thin type over the 3D scene. A saved **Large HUD** scale (already in the Neon pass) stays the low-cost version of a fully movable HUD.
2. **Corners for status, middle for play.** Hearts, timer, score, relics, and the objective line sit at the top. The hint sits at the bottom. Modals are for decisions (charms, pause, how-to). Toasts are for news (parry, brazier, relic) and do not block the fox.
3. **Pause must say Paused.** A pause card names the state and offers Resume. Escape and gamepad Start open and close it. Escape is not `preventDefault`'d, so the browser can still leave fullscreen (Playables). Hiding the tab pauses a live run so a backgrounded game does not eat the timer.
4. **Onboarding is contextual and replayable.** Short coach marks teach move, attack, dodge, parry, the fen, and Foxfire Pounce once, then stay dismissed in `localStorage`. A How to play card can be opened again from the title and from pause. The in-world manual page is unchanged in role.
5. **One primary action.** Title and results lead with a single filled button. Replay seed, how-to, and blessings are quieter.
6. **Input parity.** Keyboard, mouse, gamepad, and touch can play and can reach pause, attack, dodge, block, and pounce. Touch targets are at least 48px with space between them. Menus use real buttons with `:focus-visible`.
7. **Accessibility settings that persist.** Master volume, quality tier, reduced shake, reduced flash, a **Reduced motion** switch (shake, flash, particle density, and decorative bobbing), high-contrast telegraphs, large HUD, gentle mode, and touch controls (`auto` / `on` / `off`). Reduced motion does not freeze the compute grass: that sway is slow and tied to the sim; the cuts are the ones most likely to cause discomfort (camera trauma, bloom flashes, dense particles, UI bob).
8. **Safe areas and short screens.** HUD insets use `env(safe-area-inset-*)`. Overlay cards scroll instead of clipping blessings and modifiers off a short laptop window.

## (b) three.js r187, TSL, and the WebGL2 fallback

Sources:

- [WebGPURenderer docs](https://threejs.org/docs/pages/WebGPURenderer.html) and the [WebGPURenderer manual](https://threejs.org/manual/pages/webgpurenderer): WebGPU by default, WebGL2 fallback, `forceWebGL` for testing. TSL compiles to WGSL or GLSL.
- [Post-processing with WebGPURenderer](https://threejs.org/manual/pages/webgpu-postprocessing.html): `RenderPipeline` (the r183 rename of `PostProcessing`), `pass` + `setMRT(mrt({ output, emissive, ... }))`, and half-float attachments by default so extra MRTs should stay few.
- [GTAONode](https://threejs.org/docs/pages/GTAONode.html): `ao(depth, normal, camera)`. `distanceExponent` and `distanceFallOff` are deprecated since r186 because of quadratic ray stepping. This project already calls `ao()` without those uniforms; the pass keeps that.
- [StorageInstancedBufferAttribute](https://threejs.org/docs/pages/StorageInstancedBufferAttribute.html) and [Three.js compute shaders](https://threejsresources.com/webgpu/compute-shaders): `Fn().compute(count)` plus `instanceIndex` into an `instancedArray` / storage attribute. `renderer.compute()` after init. Compute wins when the result stays on the GPU.
- Zach Simms, 2026-09-26, [Shaders, post-processing & WebGPU](https://www.zachsimms.com/typescript/three-js/shaders-postprocessing/): same split, and the WebGL2 fallback only emulates compute that reads and writes its own element.
- [WebGL backend compute PR #27367](https://github.com/mrdoob/three.js/pull/27367): transform feedback, `instanceIndex` only. Atomics, shared memory, barriers, and storage textures are WebGPU-only.

Practices this pass keeps:

1. **No new compute features that the fallback cannot run.** Grass and weather particles stay 1:1 `instanceIndex` kernels. The fen, Reed Lurkers, braziers, bell, and mothkeeper are ordinary meshes and `InstancedMesh` tufts. Particle wrap bounds were extended so weather can drift into the new south fen (`z` about 27 instead of 17.5) without adding atomics or a second kernel.
2. **Do not read the particle buffer back.** Quest and combat state stay on the CPU. The GPU sim never decides whether a brazier is lit.
3. **Keep the grass budget close to the previous High-tier count.** The main meadow loop is unchanged (so the seeded layout does not reshuffle). The fen adds a small separate clump (64 tufts) from its own RNG. Quality tiers still scale `mesh.count`.
4. **Post stack stays the existing four tiers.** Low and Medium skip the expensive AO/denoise path. This pass does not turn on SSGI, TRAA, or extra MRT attachments. r186 GTAO deprecated uniforms stay unused.
5. **Test the fallback on purpose.** `?webgl=1` and `forceWebGL: true` remain the software path. A lost WebGPU device still reloads into that path. Hardware WebGPU was not available in this environment.

## What the pass took from the notes

| Finding | Where it landed |
|---|---|
| Pause label, Resume, Escape, Start, hidden-tab pause | `#pause` and `mode: 'pause'` |
| Replayable onboarding, toasts vs modals | Coach marks + How to play + existing toasts |
| Volume and reduced motion saved locally | `PlayerSettings` in `localStorage` key `little-fox-neon-v1` |
| 48px touch controls plus keyboard and gamepad | `#touch-ui`, `Input` virtual pad, Q / R3 pounce |
| HUD scale, contrast, not color-only | Existing Large HUD and telegraph toggle; objective text |
| instanceIndex compute only | Particle bounds extended; no new kernels |
| Quality budget | Fen content is meshes; +64 grass tufts; density slider unchanged |
