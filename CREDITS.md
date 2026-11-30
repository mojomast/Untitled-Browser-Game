# Credits

## Sprites — pixel_32

The PNGs under `public/px/` are copied from Kyle Durepos's private library, [mojomast/assetrizz](https://github.com/mojomast/assetrizz), pack `pixel_32`.

- Characters, the armored beetle, the chest, the key, crates' wood, floors, walls, the HUD pip, and the swing / dust / impact sheets.
- The library's own note (pipeline/LICENSE.txt) says the images were generated for Kyle Durepos. They are in this private repo with Kyle's OK.
- Do not publish the game, or this `public/px/` tree, without confirming that those files may ship. They are not a public-domain pack.

## Audio

There is no sampled audio. Swings, hits, the door, and the drone are short tones synthesized in `src/audio.ts` with the Web Audio API.

## Engine

[three.js](https://github.com/mrdoob/three.js) r187, MIT. The pixelation pass and the CRT helpers are the ones shipped in `three/addons/tsl/display/`.
