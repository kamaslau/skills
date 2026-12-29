---
name: release-notes
repo: https://github.com/kamaslau/skills
description: "Generate a release document (release notes / changelog entry) for a version or tag from a local git range, using the section model of vercel/next.js: Core / Documentation / Example / Misc Changes plus deduplicated Credits. Deterministic, offline, zero-dependency Node.js; the only editorial step left to the agent is the Highlights block. Use when the user asks for 发布说明 / 发行说明 / 更新日志 / release notes / changelog for a tag, version, sprint or date range, when preparing a GitHub Release body, or when auditing what actually shipped between two refs."
metadata:
  author: "Kamas Lau"
  version: "1.0.0"
compatibility: "Requires Node.js >= 26"
---

# Release notes (release-notes)

Turn a git range into a release document whose every line is traceable to a commit.
`scripts/release-notes.mjs` does the mechanical part — range resolution, commit
classification, PR-number extraction, credits assembly, Markdown rendering —
and the agent writes only the Highlights paragraph.

The output is **deterministic**: the same range always produces the same
document, byte for byte, so a regenerated file diffs cleanly in review.

## Hard rules

1. **No invented facts.** Every Highlights bullet must map to an entry the
   script printed. No claim about performance, adoption, or intent that the diff
   does not support.
2. **Entry titles are not yours to rewrite.** The script emits them from commit
   subjects. Do not re-word, merge, or reorder entries to make them read better;
   if a title is genuinely unreadable, fix it in the commit or pass
   `--keep-prefix` / a `--config` instead of editing output by hand.
3. **The version comes from a tag.** Never type a version the repository does not
   carry; use `--version` only to label an untagged range (release candidate,
   rolling nightly).
4. **Breaking changes are never hidden.** If the script emits a
   `Breaking Changes` section, it stays at the top of the document.
5. **Credits are computed.** Do not add names, and do not delete bots by hand —
   the filter is `--include-bots`.
6. **Dates come from git.** The date in the header is the commit date of the
   range end, not the day the document was generated.

## Runtime

Node.js **>= 26** and `git` **>= 2.31** (the latter only for `--include-merges`).
No npm dependencies, no network access. The script refuses to run on older Node
(exit code `2`) instead of producing a subtly different classification.

Regression tests use the standard library only:

```bash
pnpm test                                 # node --test, 15 cases
node scripts/selftest.mjs                 # same, TAP output
```

## Workflow

### Step 1 — Pin the range

The single most common defect in a hand-made release note is a wrong range.
Establish it explicitly:

```bash
git describe --tags --abbrev=0            # current/last tag
git tag --sort=-creatordate | head -5     # candidate range ends
git log --oneline v1.3.0..v1.4.0 | wc -l  # size of the range
```

Use `--from <previous tag> --to <this tag>`. If the user gives a date instead of
a tag, resolve it to a SHA with `git rev-list -1 --before=<date> <branch>` and
record the SHA in the document, not the date.

If `--from` is omitted the script falls back to the previous tag and warns on
stderr; if the repository has no tags it walks the whole history, which is
almost never what a release note wants — read that warning.

### Step 2 — Read the structure before rendering prose

```bash
node scripts/release-notes.mjs --from v1.3.0 --to v1.4.0 --format json
```

The JSON is the review surface: `total`, one object per section, per-entry
`pr` / `sha` / `author` / `type` / `scope` / `breaking`, plus `credits` and
`compareUrl`. Check three things before writing anything:

- **Section balance.** A release with 40 entries in `Misc Changes` and 2 in
  `Core Changes` usually means the preset does not match the repository layout —
  see Step 3.
- **Untitled noise.** Entries reading `update`, `wip`, `fix build`, `Merge
branch 'main'` are not release-note material. They are the signal to add
  `--dedupe-titles` (backport-heavy branches) or to fix the commit history.
  Version-bump commits (`chore: release v1.2.3`, `v1.2.3`, `chore(release): …`)
  are dropped automatically and reported on stderr, because they restate the
  tag rather than describe a change.
- **PR coverage.** If most entries show a SHA instead of `#123`, the repository
  does not squash-merge, and `--include-merges` plus a merge-based title policy
  is the right shape.

### Step 3 — Pick the preset that matches the repository

| Repository shape                                   | Preset                       | Section order produced                                                                                           |
| -------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Monorepo, sections by product area (Next.js-style) | `nextjs` (default)           | Breaking → Core → Documentation → Example → Misc → Credits                                                       |
| Conventional Commits, sections by change type      | `conventional`               | Breaking → Features → Bug Fixes → Performance → Refactors → Documentation → Tests → Build & CI → Other → Credits |
| Anything else                                      | `--config notes.config.json` | whatever the file declares                                                                                       |

The two presets differ in _classification precedence_, not just in labels:

- `nextjs` is **glob-first**. Next.js derives sections from PR labels, and those
  labels are produced from changed-file globs (`.github/actions/pr-auto-label`),
  so a commit is placed by the paths it touches. Commit message conventions are
  ignored.
- `conventional` is **type-first**. A `feat:` commit that happens to touch a
  Markdown file is still a feature; paths only decide for untyped commits.

Custom layout without touching the CLI:

```json
{
  "preset": "nextjs",
  "strategy": "globs-first",
  "breaking": { "key": "breaking", "title": "Breaking Changes" },
  "sections": [
    {
      "key": "web",
      "title": "Web App",
      "globs": ["apps/web/**"],
      "types": ["feat"]
    },
    { "key": "api", "title": "API", "globs": ["services/api/**"] }
  ],
  "fallback": { "key": "misc", "title": "Misc Changes" },
  "credits": {
    "title": "Credits",
    "template": "Huge thanks to {names} for helping!"
  }
}
```

`{names}` is replaced by the comma/Oxford-comma formatted author list;
`strategy` is `globs-first` or `types-first`.

### Step 4 — Render, then write Highlights

```bash
# standalone document, written to disk
node scripts/release-notes.mjs --from v1.3.0 --to v1.4.0 --out release-notes/v1.4.0.md

# body for a GitHub Release (### headings, no H1, no links)
node scripts/release-notes.mjs --from v1.3.0 --to v1.4.0 --format release-body \
  --out /tmp/v1.4.0-body.md
gh release create v1.4.0 --notes-file /tmp/v1.4.0-body.md

# CI guard: fail the job when the range is empty
node scripts/release-notes.mjs --from v1.3.0 --to v1.4.0 --check
```

The document contains a `Highlights` section with an HTML comment in place of
content. Replace the comment with **3–5 bullets** under these constraints:

- Each bullet names at least one entry that supports it (`#1234` or short SHA).
- Order bullets by reader impact, not by chronology.
- Describe what changed for the user, not which file changed. The sections below
  already answer "which file".
- Do not restate a whole section. If a section has one entry worth highlighting,
  highlight that one entry and stop.
- If nothing in the range deserves a highlight, delete the section entirely
  (`--no-highlights`) rather than writing filler.

Example of an acceptable bullet:

```markdown
- Parallel routes no longer remount on navigation ([#66101](…), [#66120](…))
```

An unacceptable bullet: "Significantly improved routing performance" — no entry
supports the quantifier.

### Step 5 — Review before handing over

```bash
node scripts/release-notes.mjs --from v1.3.0 --to v1.4.0 --out /tmp/rendered.md
diff release-notes/v1.4.0.md /tmp/rendered.md
```

The diff should show **only** the Highlights block the agent wrote. Anything else
means the file was edited by hand — revert those hunks and fix the input instead.

Final checklist:

- [ ] Range endpoints are tags (or SHAs) the user can verify.
- [ ] Header version equals the tag name.
- [ ] Every Highlights bullet cites an entry that exists in the document.
- [ ] `Breaking Changes`, if present, is first and unedited.
- [ ] Credits contain only authors from commits in the range.
- [ ] No trailing `(#1234)` inside entry titles, no `fix:` prefixes left over
      (unless `--keep-prefix` was intentional).

## Parameters

| Flag                     | Effect                                                                        |
| ------------------------ | ----------------------------------------------------------------------------- |
| `--repo <dir>`           | repository path, default `cwd`                                                |
| `--from <ref>`           | range start, exclusive; default previous tag (`--abbrev=0`)                   |
| `--to <ref>`             | range end, inclusive; default `HEAD`                                          |
| `--version <label>`      | document version; default tag at `--to`, else `unreleased`                    |
| `--preset <name>`        | `nextjs` (default) or `conventional`                                          |
| `--config <file>`        | JSON overriding `strategy` / `breaking` / `sections` / `fallback` / `credits` |
| `--format <name>`        | `doc` (default), `release-body`, `json`                                       |
| `--out <file>`           | write to disk instead of stdout; parent directories are created               |
| `--section-level <n>`    | heading level in `release-body`, default `3`                                  |
| `--order <asc\|desc>`    | entry order inside a section, default `asc` (oldest first)                    |
| `--keep-prefix`          | keep `fix(router):` style prefixes                                            |
| `--dedupe-titles`        | drop later commits whose cleaned title repeats (backport branches)            |
| `--include-merges`       | read merge commits too (merge-based repositories)                             |
| `--include-bots`         | keep `dependabot[bot]` / `renovate` in Credits                                |
| `--keep-release-commits` | keep `chore: release v1.2.3` / `v1.2.3` commits (dropped by default)          |
| `--no-credits`           | omit the Credits section                                                      |
| `--no-highlights`        | omit the Highlights placeholder                                               |
| `--no-links`             | render `#123` instead of `[#123](url)`                                        |
| `--repo-url <url>`       | override the detected `origin` URL (GitHub/GitLab/self-hosted)                |
| `--check`                | exit `1` when the range yields no entries                                     |
| `-h`, `--help`           | usage                                                                         |

Exit codes: `0` success, `1` `--check` found nothing, `2` usage/configuration/git error.

## Known boundaries

- **Attribution is by commit author, not PR author.** Offline git carries no PR
  metadata, so a PR merged by a maintainer credits whoever authored the commit.
  For large ranges this is usually the same person; when it is not, the JSON
  export is the place to reconcile it.
- **`@handle` is inferred, never invented.** A name matching
  `^[A-Za-z\d][A-Za-z\d-]{0,38}$` is rendered as a GitHub mention; anything with
  a space or punctuation stays plain text, because guessing a handle produces a
  link to a stranger's profile.
- **Reverts are not paired with their originals.** A revert appears as its own
  entry (`revert: ...`), which is accurate; collapsing the pair would require
  reading the diff.
- **Squash-merge titles carry the PR number; merge-based repositories do not.**
  Only `(... (#123))$` and `Merge pull request #123` are recognized. A PR number
  in the middle of a subject is treated as text.
- **Cherry-picked backports duplicate entries** under different SHAs. The PR
  number dedupes them when present; otherwise pass `--dedupe-titles`.
- **Version-bump commits are filtered by pattern, not by inspection.** A commit
  such as `release: prepare docs for publishing` is kept (no version-shaped
  tail); `chore: release 2.0.0` is dropped. `--keep-release-commits` restores
  the unfiltered list when the pattern guesses wrong.
- **Commits with only whitespace/merge content still count** — the script does
  not judge whether a change is release-worthy, only where it belongs.
- **Non-GitHub remotes** still work; `--repo-url` plus `--no-links` keeps the
  document free of dead links.
- **Empty ranges render an empty document.** Use `--check` in CI to make that a
  failure instead of a silently published note.

## References

- `references/nextjs-conventions.md` — exactly which upstream behaviour is
  reproduced (files, rules, and the deliberate deviations).
- `references/output-format.md` — the rendered grammar: headings, entry lines,
  credits sentence, and worked examples.
