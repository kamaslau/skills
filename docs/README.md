# kamaslau/skills — architecture and design

Human-facing documentation for the `kamaslau/skills` repository. Architecture
and design live here; brief setup, environment variables, and deployment notes
live in the root [README](../README.md).

## What this repository is

A collection of Agent Skills. Each skill is a self-contained directory at
`skills/<name>/SKILL.md` with optional `scripts/`, `references/`, and `data/`
subdirectories, installable via `pnx skills add kamaslau/skills --skill
<name>`.

## Architecture

The repository follows the [.agents Protocol](https://dotagentsprotocol.com),
adopted incrementally. The layered contract:

| Layer                 | Path                              | Role                                     |
| --------------------- | --------------------------------- | ---------------------------------------- |
| Root pointer          | `AGENTS.md`                       | Routes agents to the contract; no rules |
| Workspace contract    | `.agents/agents.md`               | Sole source of truth for project rules   |
| Memory                | `.agents/memories/project-memory.md` | Single file, pruned on every write     |
| Project procedures    | `.agents/skills/`                 | Only when a procedure repeats in-repo    |
| Skills                | `skills/<name>/`                  | Published, installable Agent Skills      |
| Local agent backups   | `.agents/.backups/`               | Machine-local; gitignored                |

A repository with only `AGENTS.md` is compliant; empty `.agents/` subdirectories
are never created "to be safe".

## Design

**Skill structure.** `SKILL.md` frontmatter is minimal and spec-shaped: `name`
(equals the directory name), `repo`, `description`, plus `compatibility`
(environment requirements, e.g. `Requires Node.js >= 26`), `metadata` (with
SemVer `version` and fixed `author`), and `user-invocable` where applicable.
Detailed material goes in `references/`, lookup tables in `data/` with an
`ATTRIBUTION.md`.

**Runtime and tooling.** Scripts are Node.js or Go, zero dependencies, ESM,
`node --test`; pnpm is the package manager (`pnx` for one-off tools). Both
script skills pin Node.js `>= 26` via `engines` and a runtime check, and no
syntax that the next major/LTS deprecates is used.

**Compliance.** `text-normalize-zh-hans` implements the glyph-level form rules
of GB/T 15834—2011 (punctuation) and GB/T 15835—2011 (numerals), plus the
proofreading requirements of the National Language Law and the Book Quality
Management Regulations; semantic checks (typos, word order, grammar) stay out
of scope.

**Memory.** Repository memory is a single pruned file
(`.agents/memories/project-memory.md`): summaries of decisions and learnings,
not a log. Superseded, wrong, duplicated, and expired entries are deleted on
every write.

## Public feature set

| Skill | Purpose |
| --- | --- |
| [`text-normalize-zh-hans`](../skills/text-normalize-zh-hans/) | Glyph-level normalization for Chinese text with GB/T 15834—2011 / GB/T 15835—2011 compliance |
| [`release-notes`](../skills/release-notes/) | Deterministic release documents from a git range |
| [`agents-protocol`](../skills/agents-protocol/) | Sessions on the .agents Protocol |
| [`dev-conventions`](../skills/dev-conventions/) | House rules for comments, docs, icons, and scripts |
| [`git-workflow`](../skills/git-workflow/) | Commit hygiene |

Install instructions are in the root [README](../README.md).
