# Pilot E — Pixel Knight 2.5D (proposal)

**This is a proposal, not a decision.** It is one of several pilots. It does not lock the art style, the camera, or the stack in SPEC.md. The numbers in `src/tune.ts` are placeholders so the slice can be played.

## Pitch

[Cursor] proposal: hand-drawn 2D characters standing in a lit 3D room, in the spirit of Link's Awakening (2019) crossed with HD-2D. The world is blocky and shadowed. The knight and the beetles are pixel sprites that turn to face the way they are moving and cast a shadow on the floor.

The slice is one dungeon, about a few minutes if you fight everything:

1. A yard, then a hall with two armored beetles.
2. A crate jammed in a gate. Push it north, then walk around it.
3. An east corridor. Push the second crate onto the gold plate. The chest in the nook opens.
4. Take the iron key and bring it to the north door.
5. The armored beetle in the last room lunges, then slams. The slam is safe if you stand against it. When it falls, press R to walk the yard again.

You can skip the hall beetles. The key does not require them. They are there so the combat can be felt before the mini-boss.

## Controls

| Input | Action |
|---|---|
| WASD or arrows | Move. Facing follows the last move, unless the mouse has moved in the last moment. |
| Mouse move | Aim the sword on the floor. |
| Left click, J, or F | Light swing. A second press near the end of the swing queues the follow-up. |
| Right click or K | Spin. Hits all the way around. |
| Space or Shift | Dodge roll. The middle of the roll has invulnerability. |
| P, or the button at the top right | Cycle the picture: Pixel + CRT, Pixel, Clean. |
| G | Soften the screen shake. |
| R | Restart the slice. Any key or a click on the title card starts it. |

Attack, dodge, and spin are buffered for a short window, so a press during a swing still comes out.

## What the slice is showing off

Two things, on purpose:

1. **Animated billboard sprites written in TSL.** Each character is an upright quad, not a `THREE.Sprite` (sprites in this three.js do not cast shadows). A TSL graph picks a column of the atlas for the facing and a row for a bobbing walk, turns the quad with the camera so the shadow pass does not spin it toward the light, and alpha-tests the silhouette so the shadow has the sprite's shape.
2. **A pixelation pass plus a CRT grade, with a toggle.** The default picture is the low-resolution pass with a light barrel, a little color bleed, scanlines, and a vignette. P cycles to pixelation alone, then to the untouched render.

Around that, the slice has the Phase 0 beats: move, hit, get hit, die, restart, plus one push-puzzle and one mini-boss so the sprites have to read while the camera moves and the lights change.

## three.js r187, and where

`three` and `@types/three` are pinned to **0.187.0**. Imports come from `three/webgpu` and `three/tsl` only, so the WebGL and WebGPU node graphs are the same objects. Vite's build target is `esnext` (`vite.config.ts`).

| Feature | Where |
|---|---|
| `WebGPURenderer` from `three/webgpu`. `await renderer.init()` before the loop. `?gl=1` sets `forceWebGL`. | `src/game.ts` |
| Automatic WebGL2 fallback when no WebGPU adapter exists. The HUD prints which backend came up. | `src/game.ts` |
| TSL `MeshBasicNodeMaterial` (`colorNode`, `positionNode`, `alphaTest`) for sprites and flipbook effects. | `src/billboard.ts`, `src/vfx.ts` |
| TSL `MeshStandardNodeMaterial.colorNode` for tiled floors and walls. `Texture.repeat` was not reliable on the node material, so the tile count is a UV scale. | `src/world.ts` |
| `RenderPipeline` (the r187 name for the old post-processing graph). `outputNode` swaps the grade; `needsUpdate` is set when it swaps. | `src/post.ts` |
| `pixelationPass` from `three/addons/tsl/display/PixelationPassNode.js`. | `src/post.ts` |
| `barrelUV`, `barrelMask`, `scanlines`, `vignette` from `three/addons/tsl/display/CRT.js`. A short horizontal bleed is sampled by hand. | `src/post.ts` |
| Shadow map on the directional light. `PCFShadowMap`, because `PCFSoftShadowMap` is removed in this revision and the renderer warns if you ask for it. | `src/game.ts` |

`retroPass` is not used. It replaces the scene's materials, which would throw away the sprite alpha-test graph. The pixelation pass renders the real materials, then the CRT grade samples that image.

## How this answers the open questions

SPEC still has these blank, and this pilot does not fill them in:

- **Characters: full 3D models, or 2D sprites in a 3D world?** The slice is the sprite answer. The knight reads at the size of the crates, turns when he moves, and throws a shadow. A 3D-model pilot can sit beside this and the two can be compared on the same kind of room.
- **Art style: low-poly, voxel, toon-shaded, or sprites in 3D?** This is "sprites in 3D", with a pixelation grade so the 3D floor sits closer to the sprite texels. Turn the grade to Clean (P twice) to see the same scene without that disguise.
- **Camera.** Fixed angled perspective, no player orbit. Height, distance, and field of view are in `src/tune.ts`. Orthographic is not tried.
- **World building.** Hand-placed boxes in `src/world.ts`, not tiles from a level editor and not a Blender scene. The floors use tiled pixel textures.
- **Input.** Keyboard and mouse. No gamepad in this slice.
- **Audio.** A few synthesized Web Audio bleeps. The asset library had no audio files.

## Known limits

- The walk cycle is not real animation. The library has one drawing per facing. The legs are shifted a pixel and a TSL hop sells the step. Side and three-quarter views flip on the vertical axis, so a left-facing frame is the right-facing drawing mirrored.
- Sprites are unlit. The room is lit; the characters are not. That is the HD-2D look this pilot is testing, and it is also a limit.
- `THREE.Sprite` cannot cast shadows here, so the characters are meshes. The shadow is an alpha-tested silhouette, and it is softer than the sprite (PCF, not the removed soft map).
- The CRT grade is mild on purpose. A stronger barrel made the room unreadable. Scanlines and the vignette are still easy to miss on a bright floor. The toggle is there so that can be judged.
- The first shader compile can hitch for a frame. The play loop starts after `renderer.init()` and the assets have loaded.
- One room, no save, no gamepad, no real attack drawings (the swing is a flipbook of the slash sheet).
- The gate crate accepts a single shove north and then locks, so it cannot be walked down the corridor. The vault crate only slides east and locks on the plate. That is puzzle scaffolding, not a general physics model.
- Grunt beetles deal damage on the lunge telegraph and the charge, not by merely standing next to you. The boss's slam misses anyone close to its body.
- Audio is synthesized. Nothing from the sprite pack is audio.
- This environment's browser had no WebGPU adapter, so the tested path is the **WebGL2 fallback**. WebGPU is the first path the renderer tries; it was not exercised on a real adapter here.
- The sprites are from a private library (see CREDITS.md). Confirm before any public deploy.

## Play it

```sh
npm install
npm run dev
```

`npm run build` typechecks and writes `dist/`. Add `?gl=1` to force the WebGL2 backend even when WebGPU is available.
