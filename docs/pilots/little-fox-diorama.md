# Pilot B — Little Fox Diorama

**Proposal, not a decision.** This branch is one direction for usr-frank to look at. It does not lock the camera, the art style, the combat, or the stack. Those stay open in [SPEC.md](../../SPEC.md) until both leads say otherwise.

## Pitch

A bright, Tunic-like pastel garden ruin, seen as a miniature. You are a little fox with a short sword. Slimes in the grass come apart when you hit them. Two sun-stones stay down once you step on them and lift a barred gate. Past the bars, the Moss Warden — a larger slime with a flower crown — waits in a ring of broken columns.

The slice is one area: an entrance with a manual page and a side nook, a glade with a pond, a puzzle court, and the warden's circle. A careful pass is a few minutes. Death is instant restart.

Working fantasy, still a placeholder: you are small, the garden is a model on a table, and the fights are readable from above.

## Controls

| Input | Action |
|---|---|
| WASD or arrows | Move, camera-relative |
| Mouse | Aim the sword |
| Left click or J | Three-hit melee. A press in the last third of a swing queues the next hit |
| Space, Shift, or K | Dodge roll, about 0.3s, with i-frames at the start. Can cancel the back half of a swing |
| Right click | Block. Frontal hits are turned; hits from behind are not |
| R | Restart the garden |
| V | Soften screen shake |
| Enter or click | Leave the title card |

Attacks and dodges buffer for about 140ms, so a press slightly early still comes out. Hitstop freezes the simulation (not the drawing) for a short beat on hits, longer on a kill. Knockback shoves the fox and the slimes; the warden barely moves. Shake is trauma-based and fades on its own.

The page on the ground spells the gate out once. The blossom in the east nook heals two hearts if you are hurt, and waits if you are not.

## What the slice demonstrates

- A fixed orthographic camera, pitched about 53° (16 up, 12 back), with a damped follow and a little look-ahead. It does not rotate.
- One melee kit: combo, dodge with i-frames, block, hurt invulnerability, death, restart.
- One enemy family. Big slimes split into two, those split again, the smallest die. Each lunge has a filled telegraph on the ground.
- A two-plate latch and a gate, then a mini-boss with a slam circle and a charge lane. At half health the warden calls two small slimes.
- A small HUD: hearts, a boss bar, toasts, the manual page, a death card.

Feel numbers live in `src/game/tune.ts`. They are placeholders until a person plays them.

## three.js r187 — what is used, and where

Pinned to `three@0.187.0` and `@types/three@0.187.0`. Imports are `three/webgpu` and `three/tsl` only, plus the addon post nodes. Vite `build.target` is `esnext`. `base` in `vite.config.ts` is `./`, so assets stay relative. `npm run build -- --base /<repo>/pilots/little-fox-diorama/` overrides that for GitHub Pages. The module script in `index.html` is relative (`./src/main.ts`); there are no root-absolute asset URLs.

| Feature | Where |
|---|---|
| `WebGPURenderer` from `three/webgpu`, `await renderer.init()`, then `render()` | `src/main.ts`. `?webgl` passes `forceWebGL: true`. Otherwise the renderer falls back to WebGL2 by itself. The corner badge and the console line say which backend actually came up. |
| `RenderPipeline` (the r183 rename of PostProcessing) | `src/render/pipeline.ts`. `outputColorTransform` is off so tone mapping runs before FXAA. |
| Orthographic camera | `src/game/cameraRig.ts` |
| Outline | `outline()` from `three/addons/tsl/display/OutlineNode.js`, on the fox, slimes, warden, gate, plates, page, and blossom |
| Tilt-shift depth of field | `dof()`, focused on the fox each frame. View Z is rebuilt with `orthographicDepthToViewZ` because `PassNode.getViewZNode()` assumes a perspective depth buffer |
| GTAO | `ao()` from `GTAONode.js`, fed by a normal/depth pre-pass and applied with `builtinAOContext` so it darkens ambient light. Temporal filtering is off (no TRAA in this slice), samples are modest, and the pass is half resolution |
| TSL wind | `MeshToonNodeMaterial.positionNode` in `src/render/materials.ts`. Grass, flowers, bushes, and canopies sway from local height. Instance phase comes from `instancedBufferAttribute`. The warden's crown uses the same wind |
| Toon ramp + hit flash | A 3-texel gradient map, and a TSL `colorNode` / `emissiveNode` driven by a flash uniform |
| FXAA | Last, after `renderOutput`, because FXAA wants a tone-mapped sRGB image |

Shadows are a single shadow-mapped directional light, map size 2048, bounds following the camera look point. Pixel ratio is capped at 1.75.

## How this answers the open questions

These are offers, not answers. The questions in SPEC.md stay open.

| Open question | What this pilot tries |
|---|---|
| Working title | "Little Fox Diorama" as a direction name, not the game's title |
| Single-player or co-op | Single-player. Nothing here assumes a second fox |
| Art style | Illustrated pastel, orthographic, thick ink outlines, miniature depth of field. 3D meshes, not sprites |
| How long is a session | This area is a few minutes. It says nothing about the whole game |
| Prototype date | Not this document's job |
| Camera: fixed or free, perspective or ortho | Fixed angle, orthographic, no player-controlled rotate |
| Characters: models or sprites | Simple 3D meshes (a built fox, sphere slimes). No rigs, no billboards |
| World building | Hand-placed in code (`src/game/world.ts`), not tiles and not Blender yet |
| Combat feel | Melee, medium weight: committed swings, a roll, a block. Not a ranged kit |
| What you do besides fighting | Two pressure plates, a manual page, a healing blossom off the path |
| Stack | Exercises three.js r187's WebGPU renderer and TSL post. Still a starting pick until SPEC says **Decided** |

## Known limits

- The fox and the slimes are procedural meshes. There is no walk cycle, only a bob, a squash, and a sword swing.
- GTAO without a temporal resolve can look grainy, especially on the WebGL2 fallback, where the extra passes also cost more. Radius and sample count are tuned for a small scene, not a large one.
- Outline is reserved for creatures and the gate puzzle. Foliage is not outlined, on purpose: a full-scene outline muddies the miniature read and costs another mask of every leaf.
- The depth of field assumes a standard (not reversed) depth buffer, which is this renderer's default. A reversed-depth setup would need the other branch of `orthographicDepthToViewZ`.
- Block is a cone check in front of the fox, not a shield hitbox with its own timing.
- Audio is a few oscillators and a noise puff, not recorded Foley. The pad starts on the first gesture.
- No gamepad, no save, no second room. `window.__FOX_PILOT__.snapshot()` is a small playtest hook.
- Assets are generated in code. Nothing was copied from assetrizz; that library was not needed for this look. See [CREDITS.md](../../CREDITS.md).
- Hit detection is circles on the ground plane against walls and a few round blockers. Slimes do not block each other except a gentle push apart, so the fox cannot be walled in by a pile of them.
- A playtest in this environment used the WebGL2 fallback (`?webgl`). Asking SwiftShader for WebGPU created an adapter, then the device was lost and the canvas stayed blank. On a normal GPU the same boot should come up as WebGPU; the badge in the corner says which one you got.

## Layout

```
src/main.ts                 renderer boot, backend badge
src/input.ts                keyboard and mouse
src/render/materials.ts     toon ramp, wind, ground, water
src/render/pipeline.ts      GTAO, outline, DOF, FXAA
src/game/game.ts            fixed step, plates, gate, death, restart
src/game/player.ts          combo, dodge, block
src/game/enemies.ts         splitting slimes, Moss Warden
src/game/world.ts           the ruin
src/game/cameraRig.ts       orthographic follow
src/game/feel.ts            buffer, hitstop, shake
src/game/audio.ts           synthesized cues
src/game/hud.ts             hearts, toasts, cards
src/game/tune.ts            placeholder feel numbers
```
