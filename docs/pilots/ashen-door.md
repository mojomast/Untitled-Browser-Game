# Pilot A — Ashen Door

**A proposal, not a decision.** This branch is one of several directions for usr-frank to look at. Nothing here is **Decided:** in [SPEC.md](../../SPEC.md). Feel numbers, the crypt, the crow, and the toon look are placeholders.

## Pitch

A short, single-player crypt in the vein of *Death's Door*: cool fog, a small crow with a lantern, and one door that stays shut until the room is dealt with.

You walk a moonlit hall. A shield knight blocks the way and shrugs off hits to the front of the shield. Three braziers have to be lit with a lantern spark; the grate then lifts. Past it, a crow-reaper mini-boss telegraphs sweeps, a dash, and a slam. Die and the crypt resets. Beat the reaper and the door at the back of the chamber wakes.

A careful run is a few minutes. Standing in the knight's attacks, or in the reaper's, ends it sooner.

## Controls

Keyboard and mouse. The mouse aims the beak, the sword, and the spark. Walking still uses the keys, so you can strafe while you aim.

| Input | Action |
|---|---|
| W A S D or arrows | Move. W is north, into the crypt. |
| Mouse | Aim. |
| Tap the mouse, or J | A three-hit cut. The third hit is heavier. |
| Hold the mouse, or F | Lantern spark. It lights a brazier it passes close to, and it stings. The shield stops it. |
| Space, Shift, or K | Roll. Short, with a few invulnerable frames. A press during a swing is kept until the swing allows it. |
| R | Restart the crypt, any time. |
| G, or the Shake button | Full shake, or a reduced shake. |

The line under the hearts is a hint for whatever you are standing in front of. It is not a tutorial lock.

## What the slice shows

- One area with a start (south hall), a fight, a gate puzzle, and a mini-boss.
- A shield that only covers the knight's front. Step around it.
- Three braziers, then a grate that gets out of the way.
- Enemy tells drawn on the floor before the hit.
- Death, a death card, and a restart that puts the knight, the flames, and the grate back.
- A win card when the reaper drops, and the door crack brightens.

Feel, all of it placeholder and easy to retune in `src/game.ts`:

- Attack and dodge presses are remembered for a short window, including across the freeze of a hit.
- Hits freeze the *simulation* for a few frames. The picture keeps drawing, so the shake and the flash still read.
- Hits knock the body that was struck.
- The camera shake is trauma (it falls off with the square of the trauma), and it can be turned down.
- The roll has invulnerable frames. Getting hurt does too, so a single touch is not a combo.

## three.js r187, and where it is used

`three` and `@types/three` are pinned to **0.187.0**. The page imports the renderer, the scene, and the materials from `three/webgpu`, and the shader graph from `three/tsl`. It does not mix that with the classic `three` material path. `vite.config.ts` sets `build.target` to `esnext`.

`src/pipeline.ts` boots a `WebGPURenderer` and `await renderer.init()` before the first draw. `?webgl` forces the WebGL2 backend. Without that flag, three picks WebGPU when the browser can create the device, and falls back to WebGL2 when it cannot. The corner badge says which one you got.

The look stack, also in `src/pipeline.ts`, after one plain `renderer.render` so the moon's shadow map exists (godrays read it while the shader is built):

| Feature | Where |
|---|---|
| TSL toon, 4-band ramp, cool rim | `src/materials.ts`. `MeshToonNodeMaterial`, a `colorNode` for the stone cells, an `emissiveNode` for the rim. Rim strength stays under the bloom threshold so silhouettes don't blow out. |
| Hit flash | A `uniform` on each actor material, mixed into color and emissive. |
| Height fog | `scene.fogNode` with `exponentialHeightFogFactor`, so the mist sits in the hall rather than on the camera. |
| GTAO | A normals pre-pass (`mrt` of `normalView`) into `ao()`, then `builtinAOContext` on the beauty pass so the occlusion hits the lighting and not the fire. |
| Selective bloom | Beauty `mrt` of `output` and `emissive`. `bloom()` sees only the emissive target: flames, the lantern, sparks, the door crack. |
| Godrays | `godrays()` on the moon shadow map, `bilateralBlur`, then `depthAwareBlend` in a cool tint. The east wall is a colonnade so the moon can actually enter. |
| FXAA | Last node on the `RenderPipeline` (`pipeline.outputNode`). The loop calls `pipeline.render()`, not a second full `renderer.render`. |

`src/main.ts` drives time with `THREE.Timer` and `performance.now()`, not the deprecated `Clock`. A negative delta (seen when a long shader compile left the frame timestamp behind the clock) is dropped so the sim cannot rewind.

## How this speaks to the open questions

These are offers, written so the questions in SPEC.md can stay open.

| Open question | What this pilot tries, without locking it |
|---|---|
| Working title | "Ashen Door" is the name of the slice, not a title for the game. |
| Single-player or co-op | This slice is one crow, one keyboard. Co-op is untouched. |
| Art style | Toon-shaded 3D with height fog and a few emissive practicals. Geometry is procedural greybox. A sprite-in-3D or a voxel pass could replace the meshes without changing the fight. |
| How long is a session | One room, meant to be about three to five minutes, then a death or a win. Not a statement about the whole game. |
| When is a prototype playable | This branch is a playable proposal. The gate in the spec is still a human playtest by both leads. |

Camera, physics, and the stack stay easy to swap. The fight rules live in one module. The renderer path is isolated in `src/pipeline.ts`.

## Known limits

- No authored environment art and no audio files. Meshes are boxes, cones, and a few primitives. Sound is a small Web Audio synth that starts on the first input.
- Kyle's asset library (`mojomast/assetrizz`) was not copied in. Nothing from a CC0 pack is shipped either, so the repo stays small.
- The knight has one shield and two swings. The reaper has a three-attack cycle and a faster version under half health. Neither has a second phase worth the name.
- There is no save, no pause menu, no gamepad, and no second room.
- Godrays need the shadow map. If a browser drops shadows, the shafts go with them. They are also easy to lose in the fog; the density in `src/pipeline.ts` is a first guess.
- Bloom only sees emissive materials. A mesh that should glow has to write `emissiveNode`, including the basic-material sparks (the typed material has no `emissiveNode` field; the node material still runs it).
- The production bundle is one large chunk. That is three's WebGPU bundle, not a pile of assets.
- `?webgl` is the reliable path on a software GL. The clear that beat the reaper here used that fallback (the badge reads webgl2). Headless WebGPU created a device and then lost it. A real GPU should be allowed to take WebGPU. See the badge.
- Feel values (health, windups, buffer lengths, shake) are marked as placeholders in `src/game.ts`. They are not a combat design.
