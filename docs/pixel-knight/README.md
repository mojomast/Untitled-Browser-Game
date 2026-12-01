# Pixel Knight Neon docs

Contributor map for the Pixel Knight pilot on `pilot/pixel-knight-neon`. The game is a browser metroidvania on three.js r187 (`WebGPURenderer`, WebGL2 fallback), TypeScript strict, Vite, and `node:test`. GitHub Pages serves it at `/Untitled-Browser-Game/pilots/pixel-knight-neon/`.

Nothing here locks [SPEC.md](../../SPEC.md). The design proposal is [docs/pilots/pixel-knight-neon.md](../pilots/pixel-knight-neon.md).

| You want to… | Read |
|---|---|
| Run, test, and open a PR | [CONTRIBUTING.md](./CONTRIBUTING.md) |
| Find the file and function for a task | [HOWTO.md](./HOWTO.md) |
| See how modules connect, including the engine seams | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| Know which layer a file belongs to, what it may import, and how a Godot or Unity port would go | [MODULARITY.md](./MODULARITY.md) |
| Look up a word (shard, relic, phase, climb, grapple) | [GLOSSARY.md](./GLOSSARY.md) |
| See why a structural choice is already in the code | [WebGPU fallback](./adr/0001-webgpu-webgl2-fallback.md), [save keys](./adr/0002-separate-save-keys.md), [area graph](./adr/0003-data-driven-areas.md), [node:test](./adr/0004-node-test-pure-modules.md), [asset URLs](./adr/0005-subpath-safe-assets.md) |
| See why the docs are split this way | [research-docs.md](./research-docs.md) |
| Agent commands and hard rules | [AGENTS.md](../../AGENTS.md) |
| Art license | [CREDITS.md](../../CREDITS.md) |

Diátaxis, in this folder: contributing is the setup path, the how-to is for a task, the architecture and glossary are the reference, the ADRs explain decisions.

Check cited paths with:

```sh
node docs/pixel-knight/check-links.mjs
```
