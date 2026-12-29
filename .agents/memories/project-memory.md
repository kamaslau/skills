---
id: project_memory
title: kamaslau/skills — project memory
content: Decisions and learnings for the kamaslau/skills repository; pruned on every write.
importance: high
tags: repository, decisions, conventions
---

## Repository shape

- Agent Skills collection: `skills/<name>/SKILL.md` with optional `scripts/`,
  `references/`, `data/`. Project-scoped procedures live under `.agents/`;
  see `.agents/agents.md` for the layered contract.

## Decisions

- **Runtime floor is Node.js >= 26 (Lithium LTS).** Both script skills
  (`text-normalize-zh-hans`, `release-notes`) pin `engines.node` and
  `checkRuntime()` (exit code 2 on older majors). v22/v24 are in maintenance;
  the floor targets the current Active LTS and avoids v27-deprecated APIs.
- **Skill versions live in `metadata.version`** (SemVer), not a top-level
  frontmatter field; keep it equal to the skill's `package.json` version.
  `metadata.author` is fixed to `"Kamas Lau"`; the runtime floor is declared
  via the `compatibility` field (`Requires Node.js >= 26`).
- **Skill frontmatter is minimal:** `name`, `repo`, `description`, plus
  `compatibility` / `metadata` / `user-invocable`. The older
  `allowed-tools` / `version` / `agent_created` fields were dropped.
- **Compliance rules merged into `text-normalize-zh-hans`:** GB/T 15834—2011
  (punctuation forms), GB/T 15835—2011 (numeral forms), and the proofreading
  requirements of the National Language Law and the Book Quality Management
  Regulations. Semantic checks (typos, word order, grammar) stay out of scope
  — the skill is glyph-level only.

## Learnings / pitfalls

- **pnpm aliases normalized to `pnx`:** all `pnpm dlx` and `pnpx` references
  are written as `pnx`; `npx` is a separate npm command and is left alone.
- **Docs are en-US, one language per file;** zh-Hans skill documents stay
  zh-Hans. GFM Markdown, Lucide SVG icons, and no syntax the next runtime
  major/LTS deprecates are the standing rules (see `dev-conventions`).
- **GitHub push is environment-dependent here:** `github.com:443` was
  unreachable for extended periods during 2026-12 sessions. Commits are kept
  locally and the push is retried; never assume a push succeeded.
