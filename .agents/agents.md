# Project instructions (.agents layer)

The workspace contract for agents working in `kamaslau/skills`. The root
`AGENTS.md` is only a pointer to this file — read it (and the relevant skill
directories) before touching code.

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

Install a skill with `pnx skills add kamaslau/skills --skill <name>`.

## Rules

- **Language.** Documentation, comments, and error messages are en-US. One
  language per file; a file that is already consistently zh-Hans stays zh-Hans
  rather than being translated as a side effect.
- **Markdown.** GitHub Flavored Markdown.
- **Scripts.** Node.js only, ESM, standard library first, `node --test`. Node.js
  `>= 26` in `engines` and checked at runtime (exit code `2` on older versions).
  No syntax or features that the next major/LTS deprecates.
- **Packages.** pnpm: `pnpm add`, `pnx`, `pnpm test`. Never run
  `npm install` or `npx` for repository work.
- **Git.** Do not push, tag, or open a pull request unless asked — the
  standing infra-block bug fix rule in the `git-workflow` skill is the one
  exception. Draft a Conventional-Commit message instead of committing by
  default.
- **Memory.** Session notes live in `.agents/memories/project-memory.md`, a
  single pruned file per repository: summaries (decisions, learnings,
  pitfalls), not logs. Superseded, wrong, duplicated, and expired entries are
  deleted on every write.
- **Scope.** A new reusable procedure becomes a skill. Repository trivia becomes
  a memory entry.

## Adding or changing a skill

- Keep the frontmatter minimal and spec-shaped; keep `metadata.version` equal
  to the skill's `package.json` version.
- Keep `SKILL.md` focused: procedure in the body, detailed material in
  `references/`, lookup tables in `data/` (with an `ATTRIBUTION.md`).
- Update the skills table in the root `README.md` when a skill is added or its
  summary changes, and keep every `skills/...` link resolving.

## Checks before handing over

```bash
(cd skills/release-notes && pnpm test)
(cd skills/text-normalize-zh-hans && pnpm test)
```

- Frontmatter complete, `name` matches the directory.
- `package.json` `version` matches the skill's `metadata.version`.
- Every `skills/...` link in the README resolves.

## Commit and release hygiene

Group changes into logical commits with Conventional-Commit messages
(`type(scope): summary`). Never push, tag, or open a pull request unless the
user explicitly asks; a brief commit message is prepared instead of committing
by default. See the `git-workflow` skill in `skills/` for the full policy.
