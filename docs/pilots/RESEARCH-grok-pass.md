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

## (c) Round 2 — gamepad, metroidvania, enemies, diorama look

**Survey date:** 2026-11-30 (task brief) / written 2026-12-01. Still a proposal. Numbers in code comments are placeholders, not SPEC locks.

### Gamepad API

Sources:

- [W3C Gamepad](https://www.w3.org/TR/gamepad/) — `mapping: "standard"`, `connected`, and `GamepadHapticActuator.playEffect("dual-rumble")` with `strongMagnitude` / `weakMagnitude` in 0–1. Check `effects` before playing. `xr-standard` is not what `getGamepads()` reports.
- [MDN: Using the Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API) — poll `navigator.getGamepads()` each frame. `gamepadconnected` does not fire for a pad that was already plugged in until the user presses a button. `gamepaddisconnected` is the hot-unplug signal.
- [MDN: Implementing controls](https://developer.mozilla.org/en-US/docs/Games/Techniques/Controls_Gamepad_API) — the standard layout is the one set of indices worth documenting (A=0, B=1, X=2, Y=3, LB=4, RB=5, LT=6, RT=7, Back=8, Start=9, sticks 10/11, d-pad 12–15, axes 0/1 left, 2/3 right).
- [web.dev gamepad](https://web.dev/articles/gamepad) — haptics go through `vibrationActuator`, and the effect type that ships in browsers is `dual-rumble`.
- [Handmade Web Games: controllers and haptics](https://handmadeweb.games/guides/handmade-web-games/controllers-and-haptics) — a per-axis cutoff kills diagonals. Radial deadzone: if the stick length is under the threshold, zero it; otherwise rescale the remainder so a full tilt still reaches 1.

What this round takes from that:

1. One documented **Garden** layout on the standard map, plus a saved **Shield** preset that swaps Block and Foxfire Sight (Y and LB). Prompts on the hint line follow the last device that actually sent input (keyboard, gamepad, or touch).
2. Deadzone is a saved slider (default 0.18) applied as a radial rescale on both sticks. D-pad is digital and ignores it.
3. Hot-plug uses `gamepadconnected` / `gamepaddisconnected`. A pad with an empty `mapping` still gets the standard indices, and the game says so once.
4. Rumble is a saved toggle. Calls go through `vibrationActuator.playEffect` only when the toggle is on. Missing actuators are ignored.
5. Menus (title, pause, settings, how-to, map, recap, charms) take left stick and d-pad as focus movement, A as activate, B as back. Focus gets a visible ring and `element.focus()`. Gameplay buttons are not read as menu confirm while the sim is running, except A near a shrine, which interacts instead of swinging.

### Metroidvania layout

Sources:

- [Dreamnoid — How to create your own Metroidvania](https://dreamnoid.com/articles/how-to-create-your-own-metroidvania) — list mandatory abilities in unlock order first, then place gates. Optional toys must not be able to soft-lock the critical path. Save points and warps sit on crossroads. The room after an unlock should force the new verb.
- [Hayao — Metroidvania](https://hayao.dev/docs/codex/genre-metroidvania) — a gate you can skip by accident breaks the promise. Each ability is a key and a verb. Backtracking should pay with a shortcut, a secret, or new reach.
- [Hayao — Map and navigation](https://hayao.dev/docs/codex/system-map-and-navigation) — a discovered map (fog until visited) fits a connected world. Fast travel belongs on beacons you have already touched, not on the whole map from the start.
- [All Things — Metroidvania explained](https://allthings.how/metroidvania-explained-design-pillars-history-scope/) — give every ability at least one progress use, one shortcut, and one combat or puzzle use.

Critical path this round, in order, so a missing toy cannot trap a run:

1. **Foxfire Pounce** (already in the fen) crosses blackwater. It does not cross the gale gap.
2. **Burrow**, taught at the west mound after the fen bell, passes soft earth. The mound then crumbles into a walking shortcut. A second mound in the courtyard never crumbles and hides a one-time shard cache.
3. **Foxfire Sight**, from the root tender in the room Burrow just opened. Hold it to open the north door, to reveal a veiled dew mote, and to stagger the Gloam Keeper.
4. **Glide**, granted by the Keeper. It is the only way across the Gale Span. The wind switch on the far side leaves a bridge, so the return trip does not ask for another glide.

Shrines record a discovered-map cell, heal, and become warp nodes on the full map. The save stays `little-fox-neon-v1`; new fields merge onto old saves. Run score, relics, and motes still reset with the run. Abilities, opened shortcuts, the map, and shrine warps persist.

### Enemy readability

Sources:

- [GDKeys — Anatomy of an attack](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/) — the wind-up has to be a different silhouette from the hit, and it has to depict the hit.
- [Hayao — Telegraphs](https://hayao.dev/docs/codex/system-telegraphs) — about 0.45s is a floor for a reactive tell; heavier moves get longer. Pair the pose with a second channel (a ground mark, a sound).
- [Game Developer — Enemy attacks and telegraphing](https://www.gamedeveloper.com/design/enemy-attacks-and-telegraphing) — if the player cannot see the question, they cannot answer it.
- [Game Developer — Readability in ARPGs](https://www.gamedeveloper.com/game-platforms/designing-for-difficulty-readability-in-arpgs) — do not buy difficulty by making tells quieter. Add a new pattern, or a counter the player already owns.

This round's creatures, each with one tell and one counter that uses an ability or an existing verb:

| Creature | Tell (about 0.6–0.8s) | Counter |
|---|---|---|
| Lantern Moth | Rises, ring fills, then dives | Dodge or parry the dive |
| Soil Snapper | Paints a circle on the ground, then erupts | Step out, or Burrow (i-frames) |
| Gale Wisp | Lays a wind lane, then gusts | Sidestep, or Glide (the gust ignores you) |
| Gloam Keeper | Wide slam circle, longer than the others | Hold Foxfire Sight during the tell to stagger it |

### Diorama visuals on r187

Sources:

- [three.js manual — WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) — WebGPU first, WebGL2 backend when WebGPU is missing. TSL compiles to either. This project already constructs `WebGPURenderer` that way.
- [threejsresources — TSL examples](https://threejsresources.com/webgpu/tsl-examples) (checked against r186, November 2026) — fresnel rim on `emissiveNode`, a cheap stepped toon on `colorNode`, and `positionNode` wind. One material can be shared. Live values are `uniform()` so the shader is not rebuilt.
- [three.js webgpu_custom_fog](https://threejs.org/examples/webgpu_custom_fog.html) — height fog is a TSL example; this slice already has exponential fog, so a per-area density multiply is the cheap version of a new fog pass.
- [stylized-scene](https://github.com/dedekpo/stylized-scene) — instanced foliage with a shared wind node, which is the pattern `windField` already uses.
- [three.js forum — forest on r187](https://discourse.threejs.org/t/forest-environment-built-with-three-js-and-webgpu/96126) (3 Nov 2026) — fake light shafts and a quality toggle beat a heavier volumetric pass. This slice already has those shafts.

This round does not add a compute kernel or an MRT. New areas are meshes, one shared water-style approach is unchanged, and weather wrap constants grow so particles can drift over the Rootway, Gale Span, and Gloam. Each area shifts the existing hemisphere, sun, and fog density. Foxfire Sight is a point light plus an emissive orb, parented to the fox, intensity 0 unless the ability is held.

## (d) Round 3 — combat feel and control layout

**Survey date:** 2026-11-30 (task brief) / written 2026-12-01. Still a proposal. Hit timing, poise, and the button map are placeholders, not SPEC locks.

### Strings, buffers, and cancels

Sources:

- [Kinda Technical — input buffering, coyote time, and game feel](https://kindatechnical.com/game-development/input-buffering-coyote-time-and-game-feel.html) — buffer about 4–8 frames at 60 Hz and keep only the newest press. A defensive press on the same step beats an attack. Hit-stop is about 3 frames for a light hit and longer for a heavy one. Presses during the freeze stay in the buffer.
- [Hayao — combo strings](https://hayao.dev/docs/codex/mechanic-combo-string) — a cancel window of about 6–10 frames (~100–160 ms) and a buffer of about 3–5 frames. Gatling covers the floor; stricter links cover the ceiling. Scale damage down a little per extra hit so a string is not infinite. A mash still produces a real, weaker string. A whiff ends the route. “The ceiling is routes and timing, never button count.”
- [Mixel Atlas — attack cancel](https://mixel.games/atlas/attack-cancel) — which transitions are allowed matters more than speeding the clip. Test the input before the window, inside it, and after it.
- [The Action Elite — psychology of feel](https://theactionelite.com/the-psychology-of-feel-in-combat-games/) and [Socratopia, chapter 13](https://www.socratopia.app/library/game-design-compelling-en/chapter-13) — a heavier or more important impact earns a longer pause. A fast string only tolerates a short one.

What this round takes from that: the existing 145 ms buffer stays (it is the floor, slightly generous). Light and heavy each keep one timestamp, and the newer one wins. Dodge, burrow, and pounce cancel recovery and beat a buffered swing on that step. Three routes are always available to a mash (light-light-light) and to players who spend the heavy (light-light-heavy, heavy-heavy, plus heavy-then-light). Whiffing the link ends the route. Light hit-stop stays short; heavies and a poise break use the longer freeze.

### Poise, hit-stop, and knockback

Sources:

- [Genome of Games — poise and stagger break](https://genome-of-games.vercel.app/feature/poise-and-stagger-break/) — poise is a second bar. Emptying it opens a punish. A hidden bar is hard to learn, so a boss should show the meter.
- [Solana Garden — melee combat systems](https://solana.garden/guides/game-melee-combat-systems-explained/) — poise, hitstun, and knockback are tuned together. A heavy drains more poise and pushes farther. Trash can break on one heavy. Clamp the push so a launch does not end the fight off-camera.
- [Sifu deep dive](https://steventus.substack.com/p/deep-design-dive-sifu) — posture builds from attacks and decays. A break is the moment a punish exists. Some attacks are worth more posture than their damage suggests.

What this round takes from that: every creature has a poise bar that decays if you leave it alone. Heavies, charged heavies, a parry, and a block add more than a light. Filling it reuses the existing stunned state as the punish window (extra damage) and plays the long hit-stop, a yellow flash, knockback, and rumble. The Keeper and the Moss Warden draw the bar on the HUD. Everyone else grows the yellow ground ring they already own, so a tell and a poise ring are not on screen together. The boss knockback stays tiny so the Warden is not launched out of the arena.

### Aim assist without a camera lock

Sources:

- [Solana Garden — lock-on](https://solana.garden/guides/game-lock-on-targeting-systems-explained/) — a soft lock scores distance and facing, and a stick override wins.
- [Game Design Skills — combat design](https://gamedesignskills.com/game-design/combat-design/) — soft lock turns the attack toward the best target and does not orbit the camera. Hard lock is a camera mode.

This diorama aims with the mouse or the right stick, and the camera stays on the garden. A swing nudges yaw toward a foe already inside a short cone. A strong aim only allows a small correction. There is no camera lock.

### Where the buttons go

Sources:

- [DualAnalog — controller button layouts](https://www.dualanalog.com/how-to-improve-controller-button-layouts/) — put the action you press most on the right trigger so the thumb can stay on the right stick. The bumper takes the less frequent heavy. Face buttons stay for the rest.
- [ResetEra — face buttons vs shoulders](https://www.resetera.com/threads/face-buttons-vs-shoulder-buttons-to-attack-in-games-whats-your-preference.777245/) and [ResetEra — melee on a controller](https://www.resetera.com/threads/in-a-game-with-melee-combat-how-do-you-attack-on-a-controller.818376/) — shoulders fit a game that also asks you to aim. Face buttons fit a mash-heavy character-action game. Dodge stays on the right face button.
- [r/soulslikes — light and heavy on face buttons or R1/R2](https://www.reddit.com/r/soulslikes/comments/1uf92ka/lightheavy_attack_on_xysquaretriangle_or_rbrtr1r2/) (25 June 2026) — R1/R2 when the attacks are commitments. Face buttons when the system is a long string (Devil May Cry, Nioh). Dodge stays on B / Circle.

This slice aims with the right stick, and the light string is the common press, so light sits on RT. Heavy sits on RB. A stays a light alias so menu confirm and an old mash still swing. B stays dodge. Garden keeps block on LB and Sight on Y. Shield still only swaps those two. Keyboard light stays click / J. Heavy is H or the middle mouse button, and holding it charges. The save still only knows `garden` or `shield`, so old settings keep loading.
