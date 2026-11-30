# Pilot C — Underworld Rush (proposal)

A proposal for Kyle to show usr-frank. Not a team decision. Names, numbers, and the shape of the pit are placeholders so the slice can be played.

## Pitch

One room, played fast, in the shape of a Hades-style wave arena. You light three braziers to open a gate, survive three swarms of imps, pick one boon, then fight a mini-boss that slams the floor and sends out ring shockwaves. A run is a few minutes. Death is a screen and the R key, not a reload.

The camera stays on an angled overhead (about 55° down, field of view 34). Forward is −Z, so W walks into the level. That answers the open camera question only for this pilot.

## Controls

| Input | Action |
|---|---|
| WASD or arrows | Move. W is into the level. |
| Mouse | Aim. The swing and the dash go that way. |
| Left click or J | Slash. |
| Space, Shift, K, or right click | Dash-strike. Short i-frames, and the trail hurts. |
| R | Restart the pit. |
| L | Clustered lights on or off. Off keeps the 8 brightest lights. |
| M | Motion blur on or off. |
| H | Cut screen shake. |

`?webgl` forces the WebGL2 backend. `?lights0` starts on the stock light fallback. `?noblur` starts with motion blur off. `?debug` exposes the live objects on `window.__ur` for playtests.

Attack and dash presses buffer for about 140ms. A dash wins if both are buffered. The click or key that dismisses the title does not also swing.

## What the slice shows

1. **Start.** A vestibule. Three braziers. Dash or slash one to light it. All three lower the gate.
2. **Combat.** A round pit. Three waves (8, then 12, then 12 with three larger brutes). Imps telegraph with a ring, then lunge. A dash through a basic imp kills it.
3. **A choice.** After wave 1, walk into Ember Edge (hits hit harder) or Quick Ash (the dash comes back sooner). One boon, then the other disappears.
4. **Mini-boss.** After wave 3 the ash gate opens. Step in and the Ash Warden wakes up. It walks at you, flashes a ring, then slams three shockwaves. It also calls imps. Rings hurt. Dash through the body to hurt it back.
5. **Death and restart.** At 0 life the pit stops and R runs it again from the vestibule.

Feel that is in, with placeholder tuning: input buffer, hitstop (the sim pauses, the render does not), knockback, trauma shake, enemy telegraphs, and a dash with i-frames.

## three.js r187, and where

Stack is three `0.187.0` exactly, with matching `@types/three`. Vite builds with `target: 'esnext'` so `await renderer.init()` is legal. The app imports `three/webgpu` only, not `three` and `three/webgpu` mixed.

| Feature | Where |
|---|---|
| `WebGPURenderer` from `three/webgpu`, `await renderer.init()`, automatic WebGL2 fallback | `src/main.ts`. If init throws, it retries with `forceWebGL`. |
| TSL node materials (`MeshStandardNodeMaterial`, `positionNode`, `emissiveNode`) | Floors, player, imps, boss, gates, particles. |
| GPU compute particles (`instancedArray` + `Fn` compute, `setPBO(true)`) | `src/particles.ts`. 6144 on WebGPU, 2048 on WebGL2. Bursts are latched with an id so one hit doesn't replay. |
| Horde driven by compute | `src/horde.ts`. Steering, separation, the lunge, and strike hits run in one kernel. The CPU only queues spawns and reads health back. |
| 100+ dynamic point lights, `ClusteredLighting` / Forward+ | `src/lights.ts`, constructed in `src/main.ts`. About 96 ember lights stay on, plus imp, brazier, ring, player, and boss lights. L swaps `renderer.lighting` back to stock `Lighting` and keeps 8 lights. |
| Bloom | `src/post.ts`, `RenderPipeline` (the old PostProcessing) plus `bloom()` from `three/addons/tsl/display/BloomNode.js`. Emissive MRT bloom, plus a tight highlight bloom. |
| Motion blur | Same file. The beauty pass is an MRT with `output`, `velocity`, and `emissive` from `three/tsl`. Five taps along the velocity buffer. M rebuilds the graph so blur is actually off. |

The first run of this branch had no WebGPU adapter (`No available adapters`). `WebGPURenderer` printed its fallback warning and the HUD read **WebGL2**. Clustered lighting still ran there: the HUD showed Forward+ and 100+ lights, and L is the off switch.

## Known limits

- **Software WebGL is slow with Forward+.** SwiftShader shaded the clustered shader at about 1 fps at 1080p. On the WebGL2 path the slice starts at a 0.6 pixel ratio and steps down toward 0.55 if frames stay slower than about 150ms, and steps back up if they get fast. A real GPU should sit at full resolution. WebGPU keeps a fine cluster grid (`256` lights, 32px tiles, 24 depth slices). WebGL2 uses a coarser one (`160`, 64px, 6 slices) because that backend runs the cluster compute through transform feedback.
- **`motionBlur()` from the examples was not usable on the fallback.** Its shader loop dropped this machine under 1 fps. The slice uses the same velocity buffer with the taps written out. On a fast GPU the helper might be fine; it was not fine here.
- **The horde is four vec4 buffers.** WebGL2 transform feedback with `SEPARATE_ATTRIBS` allows 4 outputs. Home radius is derived from which room the imp belongs to, and a lunge's direction is stored in its velocity. Spawn and strike ids are latched so a stale uniform can't double-apply.
- **Readback is one frame late.** Wave clear, imp lights, and lunge damage wait on `getArrayBufferAsync`. If that read never arrives, a wave cannot clear. The HUD says so (`horde compute failed`) when the compute itself throws.
- **A full clear is tight.** A scripted play lit the braziers, cleared most of wave 1, died in wave 2, restarted, then reached the Warden. The Warden's telegraph and shockwaves ran and dealt damage. Boss health only moves when a swing or dash actually crosses the body.
- **No art pack.** Procedural meshes and a WebAudio drone. See CREDITS.md. Kyle's assetrizz library was left alone.
- **Still open in SPEC.md,** and only answered here as a proposal: the title, co-op (not in this slice), the art style, how long a session is, and when a prototype is done. "Ash Warden", the boon names, and the word Player on the HUD are labels for the pitch, not canon.

## How to run

```sh
npm install
npm run dev
```

Then open the local URL. Click or press a key once. The line at the bottom of the HUD is the backend, the light path, bloom, blur, the horde, and the particle count.
