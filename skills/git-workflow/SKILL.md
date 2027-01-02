---
name: git-workflow
repo: https://github.com/kamaslau/skills
description: "Commit hygiene for this workspace: never push, tag, or open a pull request unless the user explicitly asks (one standing exception: for an infra-block bug, fix and open the PR in the repository where the bug lives, then file an issue in kamaslau/infra-blocks with a brief note and a link to the PR); prepare a concise Conventional-Commit message instead of committing by default; keep one logical change per commit and never rewrite shared history. Use when staging or committing changes, when writing a commit message (提交信息 / commit message / 写个 commit), when the user asks 要不要 push / 推送 / 提交, or when preparing a branch for review."
metadata:
  author: "Kamas Lau"
  version: "1.0.0"
user-invocable: false
---

# Git workflow (git-workflow)

The default is **local and reversible**: work stays on disk, a message is drafted,
and the user decides when it becomes history.

## Default posture

| Action                       | Default                            | When it changes                           |
| ---------------------------- | ---------------------------------- | ----------------------------------------- |
| `git add`                    | only the files the task touched    | never `git add -A` on a dirty tree        |
| `git commit`                 | not run; message drafted and shown | user says 提交 / commit it                |
| `git push`                   | **never**                          | user says 推送 / push / upload explicitly |
| tag, release, PR             | never                              | explicit request, or the standing infra-block bug fix rule (below) |
| `--force`, `--amend`, rebase | never on shared history            | explicit request, plus a reason           |

"Commit it and push" is one authorization for both, in that order. "Commit it" is
authorization for the commit only — stop there and say the push was not run.

## Message format

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`,
English, imperative mood, no trailing period, subject ≤ 72 characters.

| Type           | Use for                               |
| -------------- | ------------------------------------- |
| `feat`         | new behaviour                         |
| `fix`          | bug fix                               |
| `docs`         | documentation only                    |
| `refactor`     | behaviour-preserving restructure      |
| `perf`         | measurable performance change         |
| `test`         | tests only                            |
| `build` / `ci` | build system, dependencies, pipelines |
| `chore`        | maintenance that fits nothing above   |

Body (optional) answers **why** and **what changes for the caller**, wrapped at
72 columns; the diff already answers _what_. Footers carry references:

```text
fix(bookmarks): keep the newest duplicate when URLs differ by fragment

The importer compared raw URLs, so `page` and `page#section` survived as
two entries. Normalise before comparing and keep the copy with the cleanest
URL.

Refs: #142
```

Rules for the message:

- One commit, one reason. A diff that fixes a bug _and_ reformats a file becomes
  two commits, each with its own message; propose the split before committing.
- Scope is the module or area (`bookmarks`, `auth`), not a file path.
- No "update files", "fix bug", "wip", "minor changes".
- Do not credit yourself or add tool footers the user did not ask for.

## Before proposing a message

```bash
git status --short
git diff --stat            # unstaged
git diff --staged --stat   # staged
git log -5 --oneline       # match the repository's existing tone
```

Then check, in this order:

- **Secrets and artifacts.** `.env`, keys, tokens, dumps, `node_modules/`, build
  output, and editor files stay out of the index.
- **Scope.** If the staged set spans unrelated areas, split it.
- **Style.** Existing history wins over this table; a repository that writes
  `feat: add X` without a scope keeps that form.

## When the user asks to push

1. Confirm remote and branch: `git status -sb` shows the upstream.
2. Run `git push` (no `-f`).
3. Report the pushed commit SHA and the branch, plus the remote URL when it is
   not `origin`.

Force-push, history rewrites, and tag deletion are destructive: they need an
explicit statement of the target branch and the reason, and are never done
"because the push was rejected".

## Standing exception: infra-block bug fixes and PRs

The default posture never opens a pull request unless asked. One standing
project instruction overrides that default with a two-step flow when a
component from [`kamaslau/infra-blocks`](https://github.com/kamaslau/infra-blocks)
has a bug:

1. **Fix the bug in the repository where it lives** and open the pull request
   there — the PR targets the repository with the bug, not `kamaslau/infra-blocks`.
   Follow the same Conventional-Commit message rules.
2. **After the fix is successfully submitted** (the PR is opened), open an issue
   in `kamaslau/infra-blocks` with a brief explanation of the bug and the fix,
   and add a link to the corresponding PR.

Do not work around the bug locally, and do not wait for a per-turn explicit
request. Use the installed and logged-in `github` CLI (`gh`) for both the PR
and the issue — it must be installed and authenticated locally (see
`dev-conventions` §8).

## Anti-patterns

- Pushing "so the user can see it" without being asked.
- Amending a commit that already exists on the remote.
- A single commit named `feat: various improvements` covering five concerns.
- Describing the message as optional and then committing anyway.
