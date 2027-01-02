# skills

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

A collection of Agent Skills. Each skill is a self-contained directory at `skills/<name>/SKILL.md`.

Architecture, design, and the public feature set are documented in [docs/README.md](docs/README.md).

## License

MIT. See [LICENSE](LICENSE).

## Contributing

This repository is open source under MIT, but it is **not open to contributions**. Issues are welcome; pull requests are not. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Install

```bash
npx skills add kamaslau/skills                                 # interactive picker
npx skills add kamaslau/skills --skill text-normalize-zh-hans  # install a specific skill
npx skills add kamaslau/skills --list                          # list available skills only

# Or if you prefer PNPM
pnx skills add kamaslau/skills
pnx skills add kamaslau/skills --skill text-normalize-zh-hans
pnx skills add kamaslau/skills --list
```

You can also point directly at a single skill directory:

```bash
npx skills add https://github.com/kamaslau/skills/tree/main/skills/text-normalize-zh-hans
```

## Skills

| Skill                                                      | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Install                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [`text-normalize-zh-hans`](skills/text-normalize-zh-hans/) | Glyph-level normalization for Chinese text: converts full-width Arabic digits and Latin letters to half-width, half-width punctuation to full-width (in Chinese contexts), non-Simplified Chinese characters to Simplified Chinese (Japanese/Korean personal names are exempt), and conforms punctuation forms to GB/T 15834—2011 (curly quotes “”, dashes ——, ellipses ……), numeral forms to GB/T 15835—2011 (leading zero in plain decimals, one-em dashes in numeric ranges), and the proofreading requirements of the National Language Law and the Book Quality Management Regulations. No rewriting, no grammar changes. Input encoding is auto-detected among UTF-8/UTF-16/GB18030/Big5/EUC-KR/Shift_JIS; **output is always a GFM-style UTF-8 Markdown file**. Requires Node.js >= 26 (the current Active LTS). No npm dependencies. | `npx skills add kamaslau/skills --skill text-normalize-zh-hans` |
| [`release-notes`](skills/release-notes/)                   | Turns a git range into a release document using the section model of `vercel/next.js`: `Core` / `Documentation` / `Example` / `Misc Changes` plus a deduplicated `Credits` sentence, or Conventional-Commit sections. Classification, PR-number extraction and credits are deterministic and computed locally (no GitHub API); the agent only writes the 3–5 bullet `Highlights` block. Renders a standalone Markdown file, a GitHub Release body, or JSON for downstream templating. Requires Node.js >= 26 and git >= 2.31. No npm dependencies.                                                                                                                                                                                                                                                                                           | `npx skills add kamaslau/skills --skill release-notes`          |
| [`agents-protocol`](skills/agents-protocol/)               | Session bootstrapping on the [.agents Protocol](https://dotagentsprotocol.com): reads `AGENTS.md` and the `.agents/` layers (`agents.md`, `system-prompt.md`, memories, skills) before editing code, keeps project memory in `<repo>/.agents/memories` as a single pruned file per conversation (superseded, wrong, duplicated and expired entries are removed on every write), keeps reusable project procedures in `<repo>/.agents/skills`, and scaffolds a new workspace under `~/Demos` only after asking for a lowercase-hyphenated name. No scripts, no dependencies.                                                                                                                                                                                                                                                                  | `npx skills add kamaslau/skills --skill agents-protocol`        |
| [`dev-conventions`](skills/dev-conventions/)               | House rules for every file written in this workspace: en-US for code comments and developer documentation (one language per file), GitHub Flavored Markdown (tables, task lists, fenced blocks with info strings), Lucide icons inlined as SVG with `currentColor` (24-grid, 2px stroke), and helper scripts in Node.js or Go only — the system Node.js is resolved first and guarded by `engines`, package management is pnpm (`pnx`, never `npx`). No scripts, no dependencies.                                                                                                                                                                                                                                                                                                                                                            | `npx skills add kamaslau/skills --skill dev-conventions`        |
| [`git-workflow`](skills/git-workflow/)                     | Commit hygiene: never push, tag, or open a pull request unless explicitly asked; draft a concise Conventional-Commit message (`type(scope): summary`, imperative, ≤ 72 characters, why in the body) instead of committing by default; one logical change per commit; no force-push or history rewrite on shared branches. No scripts, no dependencies.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `npx skills add kamaslau/skills --skill git-workflow`           |

## Skill invocation

By default every skill is user-invocable: type `/skill-name` at the start of
a message to run it directly. A skill whose `SKILL.md` frontmatter sets
`user-invocable: false` is agent-only background knowledge and cannot be
invoked by the user.

| Skill                                                      | user-invocable  | Invocation                |
| ---------------------------------------------------------- | --------------- | ------------------------- |
| [`agents-protocol`](skills/agents-protocol/)               | no — agent only | —                         |
| [`dev-conventions`](skills/dev-conventions/)               | no — agent only | —                         |
| [`git-workflow`](skills/git-workflow/)                     | no — agent only | —                         |
| [`release-notes`](skills/release-notes/)                   | yes             | `/release-notes`          |
| [`text-normalize-zh-hans`](skills/text-normalize-zh-hans/) | yes             | `/text-normalize-zh-hans` |

## Repository layout

```txt
skills/<skill-name>/
├── SKILL.md       # required: name, repo, description frontmatter and instructions
├── scripts/       # optional: executable code
├── references/    # optional: documentation loaded on demand
└── data/          # optional: lookup tables bundled with the skill
```

This layout matches the repository scanning rules of [`npx skills`](https://github.com/vercel-labs/skills): the installer scans the repository root (when the root itself contains a `SKILL.md`), `skills/`, and about 50 host directories (`.claude/skills/`, `.agents/skills/`, and so on). Do not place skills in directories that are not scanned (for example a nested `docs/skills/`), or discovery will fall back to unreliable recursive search.

Local agent state lives under `.agents/`: `agents.md` holds the workspace contract, `memories/project-memory.md` is the single pruned memory file, `skills/` holds project-scoped procedures, and `.backups/` is machine-local and gitignored. The workspace contract for agents is [AGENTS.md](AGENTS.md).
