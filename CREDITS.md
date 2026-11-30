# Credits

## Sprites — pixel_32

The PNGs under `public/px/` are from Kyle Durepos's library, [mojomast/assetrizz](https://github.com/mojomast/assetrizz), pack `pixel_32`. Kyle owns that pack. It is MIT, and it is fine to ship in a public build of this game.

Used here: the knight, the armored beetle, forest goblin, green slime, living armor, willow wisp, chests, the iron key, item icons, floors, walls, the HUD frames, and the swing / dust / impact sheets.

## Audio

There is no sampled audio. Swings, hits, the door, and the drone are short tones synthesized in `src/audio.ts` with the Web Audio API.

## Engine

[three.js](https://github.com/mrdoob/three.js) r187, MIT. The pixelation pass, the CRT helpers, and bloom are the ones shipped in `three/addons/tsl/display/`.
