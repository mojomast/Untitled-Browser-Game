# Research notes: Kimi bee swarm pass (2026-11-30)

[Bees] for Kyle. These notes feed the briefs for the Kimi bee pass on `pilot/pixel-knight-neon` and
`pilot/little-fox-neon`. They are proposals, not **Decided** lines in SPEC.md.

## 1. Area pacing and metroidvania structure

- **Build the mandatory ability spine first, then place gates.** The critical path may only be gated by
  mandatory abilities in a fixed order; optional abilities only gate optional content. With that rule a
  layout cannot soft-lock. ([Dreamnoid, "How to create your own Metroidvania"](https://dreamnoid.com/articles/how-to-create-your-own-metroidvania))
- **Prove the graph.** Treat the map as a lock-and-key graph and check reachability from a cold start
  (every room reachable, every link two-way or deliberately one-way with a return). Room transitions must
  land past the far threshold so the player never ping-pongs at a seam.
  ([Hayao design codex, Metroidvania](https://hayao.dev/docs/codex/genre-metroidvania))
- **Start linear, branch later.** Early areas offer one or two choices; branching grows as the player
  learns the verbs. "Lock the door" rooms force a newly learned verb before the player can leave.
  ([Ruben Bimmel, "The pacing of metroidvania games"](https://rubenbimmel.itch.io/metroidvania-pacing-chart/devlog/87273/the-pacing-of-metroidvania-games))
- **Every revisit pays.** Backtracking should offer new reachability, a shortcut that opens from the far
  side, a secret, or a changed encounter, never an empty walk. Foreshadow locks with memorable landmarks
  so players remember where to return. ([Bimmel](https://rubenbimmel.itch.io/metroidvania-pacing-chart/devlog/87273/the-pacing-of-metroidvania-games),
  [Bugnet, "How to Design a Metroidvania Map"](https://bugnet.io/blog/how-to-design-a-metroidvania-map))
- **Pacing beats.** Alternate tension and release: combat room, then a quiet landmark or puzzle room,
  then a set-piece; spread rewards (abilities, shards, relics) evenly so there is never a long dry stretch.

Applied here: new areas keep the existing verb order (no new mandatory verb), every new area is reachable
with `auditReachability()` returning no problems, each new wing has one landmark, one secret and one
shortcut back, and quiet rooms sit between combat rooms.

## 2. Enemy roster design

- **Distinct silhouette, sound, movement and attack per foe**, so threat can be read at a glance; each new
  foe should demand a different response. ([Game Design Skills, "Enemy Design in Games"](https://gamedesignskills.com/game-design/enemy-design/))
- **Every attack has a tell**; stronger attacks get stronger tells (pose, glint, colour, sound).
  Fairness is the reason tells exist. ([Game Developer, "Enemy design and enemy AI for melee combat systems"](https://www.gamedeveloper.com/design/enemy-design-and-enemy-ai-for-melee-combat-systems),
  [Game Developer, "Enemy Attacks and Telegraphing"](https://www.gamedeveloper.com/design/enemy-attacks-and-telegraphing))
- **Roles**: emphasizers (reward a specific verb), enforcers (force one), smashers and challengers.
  Introduce each foe alone, then mix a small complementary set.
  ([Game Developer, melee combat systems](https://www.gamedeveloper.com/design/enemy-design-and-enemy-ai-for-melee-combat-systems),
  [Game Developer, "Creating terrifying, memorable 2D monsters"](https://www.gamedeveloper.com/art/creating-terrifying-memorable-2d-monsters))

Applied here: a pure bestiary table (hp, radius, poise, telegraph seconds, counter, role) so every foe has
a written counter and a telegraph between 0.3 s and 1.6 s.

## 3. Adaptive music and SFX with Web Audio

- **Vertical layering**: synchronized layers (pad, bass, percussion, lead) on their own GainNodes, faded
  with `linearRampToValueAtTime` as intensity changes; the music never restarts.
  ([GamiDay, "Adaptive Soundtracks using the Web Audio API"](https://www.gamiday.com/blog/post45),
  [Abratabia, "Game Music Systems for the Web"](https://www.abratabia.com/web-game-audio/game-music-systems.php))
- **Debounce state changes** (hold 2 to 3 s before dropping intensity) so music does not thrash when combat
  flickers on and off. ([Abratabia](https://www.abratabia.com/web-game-audio/game-music-systems.php))
- **Schedule on the audio clock** with a short lookahead (about 100 ms ahead, timer every 25 ms) so a
  procedural sequencer stays sample-accurate. ([web.dev, "Developing game audio with the Web Audio API"](https://web.dev/articles/webaudio-games))
- **One mix bus**: sfx, music and ambience into high-pass about 35 Hz, bus compressor, make-up gain,
  master, limiter, soft clipper. UI sounds join after any pause low-pass so menus stay crisp.
  ([PN Scripts, "Procedural Game Sound Effects with Web Audio"](https://blog.pnscripts.com/procedural-game-sound-effects-with-the-web-audio-api))
- **Layered SFX**: an impact is several layers (sub thump, mid knock, band-passed noise crack, low-passed
  tail) started within 20 ms; vary each parameter by about 8 percent so repeats never sound identical.
  ([PN Scripts](https://blog.pnscripts.com/procedural-game-sound-effects-with-the-web-audio-api),
  [Handmade Web Games, Audio chapter](https://handmadeweb.games/guides/handmade-web-games/audio))
- **Ducking**: `DynamicsCompressorNode` has no sidechain, so duck music with a scheduled gain envelope
  (attack about 20 ms, release about 600 ms) on big hits and stingers.
  ([Joel Löf, "a ducker in an AudioWorklet"](https://joellof.com/blog/web-audio-api-real-time-dsp/),
  [WebAudio spec issue 246](https://github.com/WebAudio/web-audio-api/issues/246))
- **Spatial audio**: `PannerNode` with HRTF is costly; use it only for a few important world sources and
  equal-power/stereo panning for the rest. ([MDN, "Web audio spatialization basics"](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Web_audio_spatialization_basics),
  [Handmade Web Games](https://handmadeweb.games/guides/handmade-web-games/audio))

Applied here: bees have no network, so all music and SFX are synthesized in the browser (oscillators and
noise buffers); no audio files are added.

## 4. Procedural low-poly models in three.js r187

- **InstancedMesh per prop type** is the cheapest way to draw many props; chunk large worlds so frustum
  culling still works. Avoid `mergeGeometries` for many copies (it duplicates vertices). BatchedMesh adds
  per-instance CPU work and on WebGPU may issue one draw per instance.
  ([3D Asset, "InstancedMesh vs BatchedMesh vs merging, measured"](https://3d-asset.com/guides/instancedmesh-vs-merged-geometry-vs-batchedmesh/),
  [three.js BatchedMesh docs](https://threejs.org/docs/pages/BatchedMesh.html))
- **WebGPURenderer CPU cost** grows with mesh count; instancing cut a test town from 7,625 to 2,651 draws,
  and turning off shadows on small props halves CPU time. ([3D Asset, WebGPURenderer vs WebGLRenderer benchmark (r187)](https://3d-asset.com/guides/threejs-webgpurenderer-vs-webglrenderer-benchmark/))
- Build props from a few primitives (box, cylinder, cone, icosahedron) with flat shading and vertex or
  per-instance colour, share materials across a kit, and place them with a seeded scatter that keeps
  exits, spawn points and combat lanes clear.

Applied here: one shared material per kit, InstancedMesh per prop geometry, `castShadow` only on large
landmarks, deterministic seeded scatter tested in node.
