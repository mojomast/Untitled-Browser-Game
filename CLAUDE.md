# CLAUDE.md

Top-down 2.5D browser action-adventure. Stack: three.js + TypeScript (strict) + Vite.

- Design source of truth is [SPEC.md](SPEC.md) in this repo (the old Claude Doc is frozen; don't edit it). Follow the spec's rules: add rather than overwrite, tag proposals with initials, and log each pass in its Changelog.
- Only things marked **Decided:** in the spec are locked in. Treat the rest (camera, art style, physics) as provisional and keep code easy to swap out.
- Current goal is the prototype: one character, one greybox room, attack, one enemy type, death and restart. Don't build beyond that unless asked.
- Commands: `npm run dev`, `npm run build` (runs `tsc --noEmit` first), `npm run typecheck`.
- Shipped assets go in `public/` (glTF/GLB); source files such as .blend go in `assets-src/`.
