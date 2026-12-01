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

---

# Wave 2 (2026-12-01): storytelling UI, pacing, and feeling complete

Research for Kyle's t106u wave. Each rule below became a field or a test in the wave-2 approved tests (`tests/*-story`, `*-codex`, `*-pace`, `*-ends`).

## 5. Storytelling UI

- **Dialogue panel.** Narrow box (~560 px), centred low, portrait on the top-left corner with a name plate; one idea per box, at most two or three lines, about 40-55 characters a line. Typewriter reveal at ~30-60 chars/s (45 default) with a short pause after commas and full stops; the first press completes the line, the next advances; **never auto-advance on a timer**; offer slow/normal/fast/instant speeds. Tag each line with a mood. Sources: [AI Game Dev, dialogue box design](https://aigamedev.ai/tutorials/game-dialogue-box-design/); [How to Make an RPG, good dialog boxes](https://howtomakeanrpg.com/r/a/good-dialog-box.html).
- **Readability and access.** Name the speaker whenever it changes, keep a solid background behind text, mixed case, <= ~40 chars per line when fast, never more than two-three lines; colour only alongside another cue. Say important things twice (text plus audio/visual). Sources: [Xbox Accessibility Guideline 104](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/104); [Accessible Game Design, cutscenes](https://www.accessiblegamedesign.com/guidelines/cutscenes.html).
- **Barks.** Short floating lines with no box, per-speaker cooldown of several seconds, only the nearest one or two talk, never the same line twice in a row, quiet once the player has talked to them. Source: AI Game Dev (above), citing Elan Ruskin's Left 4 Dead dialogue talk (GDC).
- **Lore and journal.** Hollow Knight's lore tablets are local, fragmentary, non-chronological records whose placement matters (a warning at a border, a memorial in a capital); the Hunter's Journal unlocks bestiary notes by kill count and has its own narrator voice. Sources: [Team Cherry, Hunter's Journal](https://www.teamcherry.com.au/blog/filling-out-the-hunters-journal-interview-and-game-informer); [Pop Archives, Hollow Knight](https://www.pop-archives.com/post/archives-in-video-games-hollow-knight); [Heroes of Chaos, environmental storytelling](https://heroesofchaos.net/hollow-knight-environmental-storytelling-ruins-background-detail/).
- **Area title cards.** A short title + subtitle the first time you enter a zone marks the transition and names the landmark; keep it brief and non-blocking.

## 6. Pacing

- **Rising sawtooth.** Intensity goes up, rests, goes higher, rests just before the climax, climax is the highest point, short resolution. Rests lower intensity, not interest: safe room, vista, conversation, exploration side room. Sources: [Level Design Book, pacing](https://book.leveldesignbook.com/process/preproduction/pacing); [Storytelling in Games 3.1, intensity curve](https://learn.sharebox.app/storytelling-in-games/3-1/).
- **Rest after peaks.** Left 4 Dead's director holds threats minimal for ~30-45 s after a peak. Resident Evil save rooms are "a safe place to take a breather". Source: [AI Game Dev, pacing](https://aigamedev.ai/tutorials/pacing-in-video-games/).
- **New things on a schedule.** Something new every 2-5 minutes early, every 5-10 later; walk each mechanic through introduce (safe) -> develop -> twist -> test (Hayashida's four-panel structure). Same source.
- **Two curves.** Perceived difficulty = challenge minus capability; every power grant is a downward step, so the floor must rise after each tooth but not so fast the relief never comes. Put the boss/set piece on each peak and the reward on each drop. Sources: [GameDesign.gg, difficulty curves](https://gamedesign.gg/articles/difficulty-curves/); [Game Developer, flow channel](https://www.gamedeveloper.com/design/understanding-the-flow-channel-in-game-design).

## 7. What makes a short browser game feel complete

- Clear start (goal + main control in one line), visible controls, fair failure, instant retry. Source: [oeeco, small web game feel finished](https://oeeco.com/blog/how-to-make-a-small-web-game-feel-finished).
- Menu: one obvious primary action, Continue first only when a save exists (with what you are continuing), settings reachable, credits secondary; after the game is beaten offer replay/new difficulty. Source: [h-idris, main menu design](https://h-idris.com/blog/game-main-menu-design.html).
- A real ending with a short credits roll and a run summary (time, deaths, collectibles, completion), optional hidden challenge. Source: [Simple Parkour devlog](https://ooli-sands.itch.io/simple-parkour/devlog/955210/documentation).
- Achievements should reward clearing or optional challenges, never "start the game". Source: [RetroAchievements, achievement design](https://docs.retroachievements.org/developer-docs/achievement-design.html).
- NG+ / harder mode only if it changes play (stats, rules, remixes), not just numbers.

## 8. How wave 2 applies it

| Rule | Where |
| --- | --- |
| Typewriter 45 cps, punctuation pauses, press completes, no timer, speed setting incl. instant | `story.ts` `revealCount`, dialogue panel |
| <= 90 chars per line, speaker named, portrait + mood | story scripts, tested |
| Barks: cooldown, no repeat, quiet after talk | `BarkScheduler`, tested |
| Lore pages placed per area; journal tiers by kill count | `codex.ts`, tested |
| Sawtooth intensity, rest next to every peak, boss highest | `pacing.ts` `intensityFor`, tested |
| Reward on the drop: no long run of rooms without a reward | `pacing.ts` reward cadence, tested |
| Difficulty modes + NG+ that change telegraphs/damage, not only HP | `pacing.ts` `DIFFICULTIES`, tested |
| Ending, credits (assetrizz credited), stats screen, non-trivial achievements | `achievements.ts`, end screens, tested |

Portraits come from Kyle's [mojomast/assetrizz](https://github.com/mojomast/assetrizz) library (MIT, Kyle's own work): `pixel_32/portraits` for Pixel Knight, `storybook_gouache/portraits` (downscaled to 160 px) for Little Fox.

---

# Wave 3 (2026-12-01): side content, a shop, set-piece arenas

**Gap check (headless playtest of the wave-2 build):** the story, journal and ending now work, but between quest steps there is little to do. Shards only feed the title-screen upgrades, nobody in the world asks for anything, and elite rooms play like ordinary rooms with more foes.

## 9. Economy and shop

- Sources and sinks: many small sources (foes, room clears, side quests) should flow into a few sinks that force choices. Be generous early and let the sinks outgrow income late, so buying everything takes more than one playthrough. Source: [GDKeys, keys to economic systems](https://gdkeys.com/keys-to-economic-systems/).
- Hollow Knight pays fixed amounts per enemy, keeps needed items cheap and expensive extras serialised, and spreads stock over a few merchants. Source: [Game Design Lab, geo economy](https://teemo.dev/game-design/hollow-knight/systems/geo-economy-and-spending-sinks/).
- Shops should sell choices (consumables, temporary boons, permanent trinkets), not the critical path. Currency earned through basic actions works as a soft timer that eventually helps a stuck player. Source: [Kyrieru, stores and currency](http://www.kyrieru.com/2015/03/stores-and-currency-in-games-gating.html).

## 10. Side quests and NPCs

- The best side quests barely feel like side quests: an NPC you meet asks for something tied to the places and foes you already know (slay, visit, collect), then pays out with currency, a lore page, or a unique item. Source: [Hollow Knight critique](https://www.youtube.com/watch?v=Jm9Q4YLaWLk).

## 11. Set-piece arenas

- Write an encounter as a combat story with a beginning, a middle and an end. Show the layout before it starts, run 3-5 waves that escalate, make the end obvious, then pay a reward. Sources: [Level Design Book, encounter](https://book.leveldesignbook.com/process/combat/encounter); [Level Design Book, pacing / set pieces](https://book.leveldesignbook.com/process/preproduction/pacing).
- Seal the exits until the fight is done (DmC-style barrier), and put arenas on the rising part of the curve with a rest room nearby. Sources: [Game Developer, level design for melee combat](https://www.gamedeveloper.com/design/level-design-for-melee-combat-systems); [Game Developer, Gears of War combat bowls](https://www.gamedeveloper.com/design/the-art-of-war-gears-of-war-knock-knock).

| Rule | Where |
| --- | --- |
| Early generosity, a sink larger than one playthrough of income, repeat buys cost more, NG+ never cheaper | `shop.ts`, tested |
| Merchant stands in a rest area | `shop.ts` MERCHANT, tested |
| Side quests from story speakers: slay / visit / collect, with a payoff, no double rewards | `sidequests.ts`, tested |
| Arenas: 3-5 escalating waves, sealed until clear, reset on death, never in rest rooms | `setpieces.ts` ArenaRun, tested |

---

# Wave 4 (2026-12-01): UI and quality of life

**Gap check:** you can't remap keys from a pause menu. There is no colour-blind palette, no text-size option and no minimap fog. The PK region map draws under the HUD and the PK journal lore rows overlap. There's no fast travel and no save indicator, damage numbers can't be turned off, controller prompts always show keyboard glyphs, and cutscenes are skipped with one press (too easy to skip by accident).

## 12. Settings and accessibility

- Let players remap every control in-game, including Esc on PC. Remapped bindings must update every hint and prompt. Menus should work with single digital presses and keyboard only. Avoid long holds unless there is an alternative. Source: [Xbox Accessibility Guideline 107, input](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-107-input).
- Don't use colour alone. Separate protanopia, deuteranopia and tritanopia palettes that recolour the gameplay-critical elements count; a full-screen filter alone does not. Text should scale (about 46 px at 1080p, i.e. roughly 1.4-1.5x). Single-player gameplay and cutscenes must be pausable. Sources: [Xbox accessibility feature tags](https://docs.xbox.com/build/game-principles/accessibility/accessibility-feature-tags); [Microsoft accessibility metadata](https://learn.microsoft.com/en-us/gaming/game-publishing/concepts/metadata-accessibility); [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/).

## 13. Map, markers, fast travel, saving

- A map that is revealed as you discover it, updated in real time, showing where you are, with per-area completion, markers for gates, bosses, collectibles and fast-travel nodes, custom pins, and filters. Sources: [r/metroidvania map threads](https://www.reddit.com/r/metroidvania/comments/1jgany1/what_kind_of_interactive_map_or_travel_map_do_you/); [id Studio automap reveal states](https://idstudio.idsoftware.com/automap/geometry).
- Earn fast travel at discovered nodes (walking teaches the space first). Node density is the tuning lever. Source: [Hayao design codex, map and navigation](https://hayao.dev/docs/codex/system-map-and-navigation).
- Autosave with a brief HUD confirmation, and keep meaningful save points. Source: [TV Tropes, make a metroidvania](https://tvtropes.org/pmwiki/pmwiki.php/SoYouWantTo/MakeAMetroidvania).

| Rule | Where |
| --- | --- |
| Rebind every action, swap on conflict, Esc reserved for pause, labels in prompts | `settings.ts` rebind/keyLabel, tested |
| Protan/deutan/tritan palettes for danger/ally/pickup/telegraph/quest; text scale up to 1.45x | `settings.ts` PALETTES/TEXT_SCALE, tested |
| Fog-of-war grid, compact save, markers with a custom-pin cap, the map never under the HUD | `mapfog.ts`, tested |
| Fast travel only between discovered safe nodes, never in combat | `travel.ts`, tested |
| Damage numbers merge, cap, expire and can be turned off; xbox/playstation glyphs | `qol.ts`, tested |
| Throttled autosave with immediate saves on key events; hold-to-skip cutscenes | `qol.ts` AutoSave/HoldSkip, tested |

assetrizz has no audio, so UI sounds stay procedural (Web Audio). Map markers and UI icons come from assetrizz `pixel_32` (PK) and `storybook_gouache` (LF, downscaled).
