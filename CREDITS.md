# Credits

## Sprites — pixel_32

The PNGs under `public/px/` are from Kyle Durepos's [mojomast/assetrizz](https://github.com/mojomast/assetrizz) library (MIT license by Kyle, public use OK), pack `pixel_32`:

- Characters & enemies: `knight`, `armored_beetle`, `bone_skeleton`, `fire_sprite`, `stone_golem`.
- Props & foliage: `chest`, `iron_key`, `barrel`, `signpost`, `bush`, `rock`, `stone_altar`, `campfire_lit`, `crystal_formation`, `lamp_post_lit`, `oak_tree`, `lantern_tree`, `berry_thicket`.
- Tiles: `grass`, `cobble`, `dungeon`, `stone`, `moss`, `wall`, `wall_b`, `wood`, `shallow_water`, `lava`, `brick_floor`, `crystal_floor`.
- VFX flipbooks: `sword_slash`, `dust_kick`, `impact_star`, `spark_burst`, `flame_loop`, `smoke_puff`, `lightning_arc`, `ice_burst`, `heal_burst`.
- UI & ornate relic/weapon icons under `public/px/ui/` and `public/px/icons/`.
- Dialogue portraits under `public/px/portraits/` (pack `pixel_32`, `portraits/`): `bell_keeper`, `night_watch`, `lamp_lighter`, `well_keeper`, `map_apprentice`, `path_marker_npc`, `dye_merchant`.
- Map markers under `public/px/markers/` (pack `pixel_32`, `markers/status` and `markers/travel`) and settings/map UI widgets under `public/px/ui/` (`ui/widget`).

Tangent-space normal maps for sprites and tiles are derived procedurally at load time in `src/assets.ts` (silhouette pillow distance field + Sobel shading relief).

The Gale Aerie, Windrelight Loft, and Saltglass Cache reuse this same MIT `pixel_32` set (wisp, beetle, golem, lantern trees, crystals, and rocks), recolored in-game. The new foes add procedural meshes on those billboards; no extra assetrizz files were copied for this wing.

## Audio

Procedural synthesized Web Audio cues in `src/audio.ts` (swings, crits, deflects, javelin, elemental shatters, door, boss roar, room fanfare, ambient dungeon drone).

## Engine

[three.js](https://github.com/mrdoob/three.js) r187 (MIT). Uses `WebGPURenderer` (`three/webgpu` with WebGL2 fallback), TSL (`three/tsl`), `RenderPipeline`, `BloomNode`, `Lut3DNode`, `GTAONode`, `PixelationPassNode`, and `CRT` helpers.
