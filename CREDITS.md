# Credits

This branch is a proposal slice (Pilot B2: Little Fox Diorama — Gemini Neon pass). Everything drawn in it is procedural: articulated Three.js geometry, TSL node/compute shaders (grass, caustic water, volumetric beams, fireflies/leaves/rain), and synthesized Web Audio in `src/game/audio.ts`. The only bitmap art is a set of dialogue portraits (below). The 2026-12-01 content pass (Bellmeadow, Saltglass Reach, Hush Grove, and the new creatures) adds no new bitmap files; the assetrizz credit below still covers the portraits already in the pilot.

| Thing | Source | Licence |
|---|---|---|
| three.js 0.187.0 | https://github.com/mrdoob/three.js | MIT |
| Code and procedural art in this pilot | Written for this repository | Same as the repo |
| Dialogue portraits in `public/portraits/` (`tea_host`, `orchard_hand`, `ferry_captain`, `herb_runner`, `lamp_lighter`, `well_keeper`, `night_watch`; downscaled to 160 px) | Kyle Durepos's [mojomast/assetrizz](https://github.com/mojomast/assetrizz), pack `storybook_gouache/portraits` | MIT (Kyle's own library; public use OK) |
| Map markers in `public/markers/` and UI icons in `public/ui/` (downscaled) | mojomast/assetrizz, pack `storybook_gouache` (`markers/status`, `markers/travel`, `ui/widget`) | MIT (Kyle's own library) |

Kyle confirmed (2026-12-01) that mojomast/assetrizz is MIT-licensed by him, so its assets are fine in these public deploys.
