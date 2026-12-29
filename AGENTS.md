# AGENTS.md

Workspace contract for agents working in `kamaslau/skills`. Read this before
editing; the procedures behind these rules live in `skills/`.

## Repository

A collection of agent skills, one directory per skill:

```text
skills/<name>/
├── SKILL.md      # required: frontmatter + procedure
├── scripts/      # optional: Node.js only, ESM, zero dependencies
├── references/   # optional: material loaded on demand
└── data/         # optional: lookup tables, with an ATTRIBUTION.md
```

`SKILL.md` frontmatter carries `name`, `repo`, `description`, `compatibility`,
`metadata` (with `version` and `author`), and `user-invocable` where applicable.
`name` equals the directory name.

Install a skill with `pnpm dlx skills add kamaslau/skills --skill <name>`.

## Rules

- **Language.** Documentation, comments, and error messages are en-US. One
  language per file; a file that is already consistently zh-Hans stays zh-Hans
  rather than being translated as a side effect.
- **Markdown.** GitHub Flavored Markdown.
- **Scripts.** Node.js only, ESM, standard library first, `node --test`. Node.js
  `>= 26` in `engines` and checked at runtime (exit code `2` on older versions).
- **Packages.** pnpm: `pnpm add`, `pnpm dlx`, `pnpm test`. Never run
  `npm install` or `npx` for repository work.
- **Git.** Do not push, tag, or open a pull request unless asked. Draft a
  Conventional Commit message instead of committing by default.
- **Memory.** Session notes live in `.agents/memories/YYYY-MM-DD.md`, one file
  per conversation, pruned on every write. The directory is gitignored.
- **Scope.** A new reusable procedure becomes a skill. Repository trivia becomes
  a memory entry.

## Checks before handing over

```bash
(cd skills/release-notes && pnpm test)
(cd skills/text-normalize-zh-hans && pnpm test)
```

- Frontmatter complete, `name` matches the directory.
- `package.json` `version` matches the skill's `metadata.version`.
- Every `skills/...` link in the README resolves.
