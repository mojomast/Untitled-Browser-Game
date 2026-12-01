# How these docs were shaped

Short note on current practice for repo docs that both a person and a coding agent can use, and how Pixel Knight applies it. This file records sources. It does not change the game.

## What we followed

**One operational file for agents, links outward.** [AGENTS.md](https://agents.md/) is the cross-tool place for build steps, tests, and boundaries, kept separate from a human README. The [GitHub Copilot write-up from November 2025](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/) (updated 25 November 2025) looked at 2,500 instruction files and found the useful ones name exact commands, the real stack with versions, six areas (commands, testing, structure, style, git, boundaries), and hard "never" rules such as secrets. That post is about Copilot persona files (`agents.md` with frontmatter). This repo uses the cross-tool `AGENTS.md` already imported by `CLAUDE.md`, not a persona file. [Harness](https://www.harness.io/blog/the-agent-native-repo-why-agents-md-is-the-new-standard) and [Ona](https://ona.com/docs/ona/agents-md) both say keep the root file short (under a few hundred lines, ideally much less) and link to the longer standard. Nested `AGENTS.md` files are for monorepos. Pixel Knight is one app, so the root file points at `docs/pixel-knight/` instead of a second instruction file.

**Diátaxis, split by what the reader is doing.** [Diátaxis](https://diataxis.fr/start-here/) separates tutorials (learn), how-to guides (do a task), reference (look up a fact), and explanation (understand why). The [GitHub Docs guide from May 2025](https://github.blog/developer-skills/documentation-done-right-a-developers-guide/) recommends the same split inside a repository. Our map: `CONTRIBUTING.md` is the short setup path, `HOWTO.md` is the task guide, `ARCHITECTURE.md` and `GLOSSARY.md` are reference, and the ADRs plus the coupling section are explanation. The index only routes. Pages do not repeat each other.

**A codemap, not an encyclopedia.** [Aleksey Kladov's ARCHITECTURE.md note](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html) argues that finding *where* to change code costs more than writing the patch, so a short codemap should name modules and invariants and leave behavior to the source. The [rust-analyzer architecture chapter](https://rust-analyzer.github.io/book/contributing/architecture.html) is the worked example: entry points, a code map, and invariants that are absences ("this crate does not import that one"). He prefers not to link source files, because links rot, and to use symbol search instead. This repo is small enough that a checker is cheaper than prose that names a path from memory: `check-links.mjs` fails if a backtick path or a relative doc link does not exist. Symbols are still named so search finds them. Line numbers are omitted on purpose.

**One decision per ADR, in the form people already know.** Michael Nygard's record is title, status, context, decision, consequences ([template list](https://adr.github.io/adr-templates/)). [MADR](https://adr.github.io/madr/) adds drivers and options when a choice was contested. The [AWS Architecture Blog, 20 March 2025](https://aws.amazon.com/blogs/architecture/master-architecture-decision-records-adrs-best-practices-for-effective-decision-making/), from teams that wrote over 200 records, says keep each record to a single decision and do not bury the choice in a design dump. These ADRs use Nygard's sections. They record choices already visible in the code. They do not lock `SPEC.md`. A later change should add a new record rather than rewrite an accepted one.

**Game docs point at content tables, and say where the engine is welded on.** [Godot's project-organization page](https://docs.godotengine.org/en/latest/tutorials/best_practices/project_organization.html) keeps a scene's assets beside that scene and third-party files in one place. [mushakushi/game-development-reference](https://github.com/mushakushi/game-development-reference) separates audio, art, levels, source, and narrative so a new encounter has an obvious folder. [Threadbare's contributing notes](https://github.com/endlessm/threadbare/wiki/Building-the-Game) put license, layout, and PR shape in front of the first commit. Pixel Knight's content is TypeScript tables (`AREAS`, `QUESTS`, `BESTIARY`, `STOCK`, and the rest), not scenes, and the art is a shared MIT pack under `public/px/`. The how-to names the table and the function that reads it. The coupling section names where `three` types and game rules share a file, which is the seam a later engine-agnostic pass, or a Godot or Unity port, would cut. This pass does not choose that engine.

## What we did not copy

- Copilot persona frontmatter. One `AGENTS.md` serves every agent.
- A tutorial that builds a second game. The playable pilot is the tutorial; the how-to assumes you can run `npm test`.
- Generated API docs. The public surface is small and the codemap lists the exports that callers actually use.
- An ADR for every tuning number. `src/tune.ts` already says those numbers are placeholders.

## Sources

1. [agents.md](https://agents.md/) — cross-tool `AGENTS.md`.
2. GitHub Blog, 19 November 2025 (updated 25 November 2025), [How to write a great agents.md: lessons from over 2,500 repositories](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/).
3. Harness, [The agent-native repo: why AGENTS.md is the new standard](https://www.harness.io/blog/the-agent-native-repo-why-agents-md-is-the-new-standard).
4. Ona, [Teach agents your codebase](https://ona.com/docs/ona/agents-md).
5. Daniele Procida, [Diátaxis in five minutes](https://diataxis.fr/start-here/).
6. GitHub Blog, 14 May 2025 (updated 15 May 2025), [Documentation done right](https://github.blog/developer-skills/documentation-done-right-a-developers-guide/).
7. Aleksey Kladov, 6 February 2021, [ARCHITECTURE.md](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html).
8. rust-analyzer, [Architecture](https://rust-analyzer.github.io/book/contributing/architecture.html).
9. [ADR templates](https://adr.github.io/adr-templates/) (Nygard) and [MADR](https://adr.github.io/madr/).
10. AWS Architecture Blog, 20 March 2025, [Master architecture decision records](https://aws.amazon.com/blogs/architecture/master-architecture-decision-records-adrs-best-practices-for-effective-decision-making/).
11. Godot, [Project organization](https://docs.godotengine.org/en/latest/tutorials/best_practices/project_organization.html).
12. [game-development-reference](https://github.com/mushakushi/game-development-reference) and [Threadbare: Building the Game](https://github.com/endlessm/threadbare/wiki/Building-the-Game).
