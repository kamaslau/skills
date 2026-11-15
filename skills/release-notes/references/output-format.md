# Output grammar

The generator emits one of three shapes. This file is the contract: if the
output changes shape, this document and `scripts/selftest.mjs` change together.

## `--format doc` (default)

A standalone Markdown file that can live in `release-notes/`, a wiki, or a blog
post. Real output (see the fixture in the workflow section of `SKILL.md`):

```markdown
# v1.4.0

`v1.3.0...v1.4.0` · 2026-11-16 · 7 changes · [compare](https://github.com/acme/widgets/compare/v1.3.0...v1.4.0)

## Highlights

<!-- 3-5 bullets. Every bullet must trace to an entry below; no claims that the diff does not support. Delete this comment. -->

## Breaking Changes

- remove experimental.turbo: [#66110](https://github.com/acme/widgets/pull/66110)

## Core Changes

- add parallel routes: [#66101](https://github.com/acme/widgets/pull/66101)

## Credits

Huge thanks to @demo for helping!
```

Line 1 — **title**: `# <version>`. The version is the tag name (prefix included)
when `--to` is a tag, `--version` when given, `unreleased` otherwise.

Line 3 — **meta**, ` · `-separated in this fixed order:

| Field | Source | Omitted when |
| --- | --- | --- |
| `` `from...to` `` or `` `to` `` | the resolved range | never |
| `YYYY-MM-DD` | commit date of the range end | the ref has no commit |
| `N changes` / `1 change` | number of rendered entries | never |
| `[compare](url)` | `${repoUrl}/compare/${from}...${to}` | no `--from`, or no repo URL |

**Highlights** is always second and always a placeholder when `--no-highlights`
is absent. It is the only block the agent is expected to author.

**Sections** follow in preset order. A section is emitted only when it has at
least one entry; empty headings never appear. The `Breaking Changes` bucket, when
non-empty, is first.

**Credits** is last and is a sentence, not a list.

## Entry lines

Four cases, chosen by whether a PR number was found and whether links are on:

| Case | Output |
| --- | --- |
| PR number, links on | `- add parallel routes: [#66101](https://…/pull/66101)` |
| PR number, `--no-links` | `- add parallel routes: #66101` |
| No PR, links on | `- internal cleanup ([a1b2c3d](https://…/commit/<full sha>))` |
| No PR, `--no-links` | `- internal cleanup (a1b2c3d)` |

Rules behind the shape:

- The colon before the reference is the upstream separator and is kept even when
  the title already ends with punctuation — matching Next.js exactly matters
  more than typographic perfection here.
- The title is the commit subject with three removals only: the Conventional
  Commit prefix (`fix(router):`, unless `--keep-prefix`), a leading `[Docs] `,
  and a trailing `(#123)`. Casing and wording are otherwise untouched, so
  identifiers such as `useLoaderData` survive.
- Short SHAs are 7 characters (`git rev-parse --short`), rendered as links only
  when a repo URL is known.

## Credits sentence

One sentence per document, built from the commit authors in the range:

```text
Huge thanks to @demo for helping!
Huge thanks to @Ann and @Ben for helping!
Huge thanks to @Ann, @Ben, and @Carol for helping!
```

- Order is first appearance in the range (oldest first with `--order asc`).
- Deduplication is by email address, so `Ann <ann@a>` and `Ann <ann@b>` count as
  two contributors and the same person committing twice counts as one.
- `@` is added only for names matching `^[A-Za-z\d][A-Za-z\d-]{0,38}$`;
  `Erin Lee` stays plain text rather than becoming a link to an unrelated
  GitHub user.
- Bot authors are removed before deduplication; `--include-bots` disables that.
- The template is configurable through `credits.template` in `--config`, with
  `{names}` as the only placeholder.

## `--format release-body`

The same sections and entries, with these differences, so the text can be pasted
into a GitHub Release or passed to `gh release create --notes-file`:

- no `#` title and no meta line (the Release UI already shows both);
- headings at `--section-level`, default `###`;
- no `Highlights` section;
- no links — `#123` is auto-linked by GitHub, and file-relative links would be
  wrong inside a Release body.

```markdown
### Core Changes

- add parallel routes: #66101

### Credits

Huge thanks to @demo for helping!
```

## `--format json`

The review surface, and the input for any downstream templating. Stable keys:

```json
{
  "version": "v1.4.0",
  "from": "v1.3.0",
  "to": "v1.4.0",
  "date": "2026-11-16",
  "repoUrl": "https://github.com/acme/widgets",
  "compareUrl": "https://github.com/acme/widgets/compare/v1.3.0...v1.4.0",
  "total": 7,
  "sections": [
    {
      "key": "core",
      "title": "Core Changes",
      "entries": [
        {
          "title": "add parallel routes",
          "pr": 66101,
          "sha": "…40 hex…",
          "shortSha": "a1b2c3d",
          "link": "https://github.com/acme/widgets/pull/66101",
          "author": { "name": "demo", "email": "demo@example.com" },
          "date": "2026-11-16",
          "type": "feat",
          "scope": "router",
          "breaking": false
        }
      ]
    }
  ],
  "credits": [{ "name": "demo", "email": "demo@example.com" }]
}
```

`type` and `scope` are `null` when the subject is not a Conventional Commit.
`pr` is `null` when no PR number could be extracted. `breaking` is `true` only
for entries placed in the breaking bucket, which is what makes it safe to filter
on when generating a migration guide.

## Determinism

For a fixed range, the output depends only on:

1. commit metadata inside the range (`%H %h %an %ae %cs %s %b` and the changed
   file list),
2. the preset or `--config` file,
3. the flags listed in `SKILL.md`.

It does not depend on the clock, the working tree, the network, or the order in
which `git` happens to walk the graph (entries are ordered by `git log`, which is
commit-date order, and reversed deterministically by `--order`).

Consequence worth knowing: `%cs` is the **committer** date in short form. A
rebased branch changes those dates, so regenerating a document for an old tag
after a rebase of that history can shift the header date. The version, entries
and credits are unaffected.
