---
name: agents-protocol
repo: https://github.com/kamaslau/skills
description: "Operate any repository on the .agents Protocol: read the workspace contract (AGENTS.md, .agents/agents.md, memories, skills) before touching code; leave the pointer note in the repository's AGENTS.md and keep project rules in .agents/agents.md; keep project memory in <repo>/.agents/memories as one pruned file per conversation; keep reusable project procedures in <repo>/.agents/skills; scaffold new workspaces under ~/Demos with a lowercase-hyphenated name. Use at the start of a session in an unfamiliar repository, when the user says 遵守 .agents Protocol / 遵循 .agents 规范, when creating or tidying .agents directories, when writing, updating or pruning memories (记忆 / memory / 记住), or when a new project starts without a named local directory (新建仓库 / 新项目)."
metadata:
  author: "Kamas Lau"
  version: "1.0.0"
user-invocable: false
---

# Sessions on the .agents Protocol (agents-protocol)

`.agents/` is the vendor-neutral directory that holds everything an agent needs:
instructions, MCP servers, models, skills, sub-agents, tasks, and memories. This
skill covers the three things that are easy to get wrong — **where the contract
lives**, **where memory goes**, and **how a new workspace is created**.

Two layers, same layout:

| Layer     | Path              | Role                                      |
| --------- | ----------------- | ----------------------------------------- |
| Global    | `~/.agents/`      | canonical config, shared by every project |
| Workspace | `<repo>/.agents/` | overrides, committed with the project     |

Merge order is `~/.agents` → `./.agents`: workspace wins. JSON files merge
shallowly by key; skills, memories, agents, and tasks merge by `id`.

## Step 1 — Read the contract before the code

At the start of a session in a repository you have not seen before, read what
exists, in this order:

1. `AGENTS.md` at the repo root — the pointer note (see Step 2); then
   `.agents/agents.md` — the actual build, test, and style rules.
2. `.agents/system-prompt.md` — role and tone, if present.
3. `.agents/memories/*.md` — decisions already made, so they are not re-litigated.
4. `.agents/skills/*/` — procedures this project has already codified.
5. `.agents/mcp.json` and `.agents/models.json` — only when a tool or model is
   missing, not by default.

Files are optional. The protocol is _adopted incrementally_: a repo with only
`AGENTS.md` is compliant. Never create all four directories "to be safe" — an
empty `memories/` directory is noise in every future diff.

## Step 2 — Route every write to the right layer

| Artifact             | Location                                | Committed?        |
| -------------------- | --------------------------------------- | ----------------- |
| Project instructions | `AGENTS.md` or `.agents/agents.md`      | yes               |
| Project memory       | `<repo>/.agents/memories/`              | no (gitignore by default; the repository's own memory rule wins) |
| Project skill        | `<repo>/.agents/skills/<name>/SKILL.md` | usually yes       |
| Global skill         | `~/.agents/skills/<name>/SKILL.md`      | n/a               |
| Session scratch work | the conversation                        | no                |

A project fact belongs to the project. Never write repository-specific knowledge
into `~/.agents/skills/<name>/SKILL.md`; a global skill must stay valid in every
repository that loads it.

## Step 2a — AGENTS.md is a pointer, not the contract

Leave the following note in the repository's `AGENTS.md`, verbatim:

```markdown
**This file is a pointer, not the contract.** It exists only to route agents
working in current repository to the actual workspace agent instructions:
[`.agents/agents.md`](.agents/agents.md), laid out per
[the .agents Protocol](https://dotagentsprotocol.com/). That file is the only
source of truth for project rules — do not add custom notes here.

Read these before touching code:

| What                                                    | Where                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| Full workspace contract (layout, rules, memory, checks) | [.agents/agents.md](.agents/agents.md)                                   |
| Repository memory (single file, pruned on write)        | [.agents/memories/project-memory.md](.agents/memories/project-memory.md) |
| Project-scoped procedures                               | `.agents/skills/`                |

Human-facing documentation — architecture, design, and the public feature set —
lives in [`docs/`](docs/README.md). Brief, setup, environment variables, and
deployment notes are in the [README](README.md).
```

Rules for this file:

- `AGENTS.md` contains **only** the pointer note. Project rules are the sole
  content of `.agents/agents.md`; do not duplicate rules, notes, or examples
  into `AGENTS.md`.
- When a repository has no `AGENTS.md`, create it with this note.
- When a repository already has a `AGENTS.md` that carries custom rules, migrate
  those rules into `.agents/agents.md` and rewrite `AGENTS.md` to the pointer
  note — the pointer keeps a single source of truth.

## Step 3 — Memory: one file per conversation, pruned on write

The protocol's memory format is Markdown with a light frontmatter:

```markdown
---
id: arch_001
title: Database Architecture
content: PostgreSQL with Drizzle ORM
importance: high
tags: database, architecture, orm
---

We chose PostgreSQL over MongoDB for relational integrity and billing queries.
```

Rules for this workspace:

- **One conversation, one file — the repository keeps a single memory
  surface.** Use `.agents/memories/project-memory.md` (this repository pins a
  single file; the protocol's dated `YYYY-MM-DD.md` variant is an alternative).
  If the file already exists, append to it and prune it — do not create
  `...-2.md`, `...-notes.md`, or one file per step.
- **Memory is current truth, not a log.** Before writing, read the whole file and
  delete entries that are **superseded, wrong, duplicated, or expired** (a
  temporary workaround that has been removed, a TODO that is done, a path that
  no longer exists). A memory file that keeps everything becomes unreadable and
  then gets ignored.
- **Record operation summaries, not logs.** Write decisions, constraints,
  verified facts, and commands that worked — and summaries of the work itself:
  approaches tried but not ultimately integrated, pitfalls hit, and their
  reasons. Not transcripts, not "I am about to…", not speculation. One entry
  ends with the reason, not just the conclusion; an entry with no learning
  value is deleted instead of recorded.
- **Verify before recording.** A remembered path, version, or API is checked
  against the repository in the current session; if the memory and the code
  disagree, fix the memory in the same edit.
- **No secrets.** Tokens, keys, customer data, and personal identifiers never
  enter a memory file.
- **Delete the whole entry when it dies.** Pruning is not editing prose into
  nothing; remove the block.

Large repositories can partition with `importance` (`high` always loaded) and
`tags`; prefer a short file that is always read over a long one that is skipped.

## Step 4 — Project skills

Add `<repo>/.agents/skills/<name>/SKILL.md` only when a procedure will be
repeated in this repository (release flow, migration checklist, local test
harness). Frontmatter carries `name` (equals the directory name), `repo`,
`description`, plus `compatibility`, `metadata`, and `user-invocable` where
applicable; the body is the procedure. If the work is one-off, it belongs in
the conversation or in a memory entry — not in a skill.

The `.agents` protocol itself names the file `skill.md` (lowercase); hosts such as
`skills`/Claude Code discover `SKILL.md`. Keep `SKILL.md` when a host tool
scans the directory, and accept `skill.md` from bundles that ship it.

## Step 5 — New workspace when no local directory is given

Never invent a path. Ask first:

> Which name should the repository use? Lowercase ASCII letters and hyphens only,
> for example `invoice-parser`.

Validate the answer against `^[a-z]+(-[a-z]+)*$` (no digits, underscores, dots,
spaces, or uppercase), then create it under the user's `~/Demos`:

```bash
mkdir -p ~/Demos/<name>/{.agents/memories,.agents/skills}
git -C ~/Demos/<name> init
```

Scaffold only what the project needs:

- `AGENTS.md` — the pointer note (see Step 2a).
- `.gitignore` — `node_modules/`, `.DS_Store`, `.agents/.backups/`, build output.
- `README.md` — what the project is, how to run it, one example.
- `.agents/memories/project-memory.md` — the first decision (why this project
  exists, what was agreed with the user).

Do not fill the new repository with placeholder source files; an empty `src/`
with a stub `index.ts` is worse than no file at all.

## Hard rules

1. **Explicit instruction beats the protocol.** "Put it in `./notes`" or "use
   `.claude/`" is honoured for that request; record the exception in memory so
   the next session does not fight it.
2. **The workspace layer is optional.** Absence of `.agents/` is not an error and
   does not justify creating four empty directories.
3. **Never rewrite another project's memory.** Memories are per-repository.
4. **Prune in the same write.** A memory write that only appends is a failed
   write when stale entries remain.

## Anti-patterns

- A memory file per task, per day, or per agent.
- Copying the README into memory (two sources of truth, one of them stale).
- Recording "user prefers TypeScript" without the constraint that made it true.
- Creating `~/.agents/skills/<name>/` for a project-specific procedure.
- Scaffolding a new workspace at a guessed path such as `~/Demos/my-project`
  without asking.

## References

- Protocol: <https://dotagentsprotocol.com>
- AGENTS.md: <https://agents.md>
- Skills: <https://github.com/vercel-labs/skills>
