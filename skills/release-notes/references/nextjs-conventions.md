# Next.js release-note conventions, and what this skill copies

This skill does not invent a format. It reproduces the release-note model that
`vercel/next.js` uses for its own GitHub Releases, adapted to run on a local
clone with no API access. This file records exactly which upstream behaviour is
reproduced, which is adapted, and which is deliberately left out — so a future
maintainer can diff against upstream instead of reverse-engineering the script.

## Upstream sources

| Upstream file | What it governs |
| --- | --- |
| [`scripts/release-changelog.js`](https://github.com/vercel/next.js/blob/canary/scripts/release-changelog.js) | Section titles, PR-number extraction, title cleanup, bot filtering, credits wording |
| [`scripts/generate-release-log.mjs`](https://github.com/vercel/next.js/blob/canary/scripts/generate-release-log.mjs) | Aggregating many canary releases into one stable note: fixed section order, deduplicated credits |
| [`.github/actions/pr-auto-label/src/config.json`](https://github.com/vercel/next.js/blob/canary/.github/actions/pr-auto-label/src/config.json) | The label → changed-file-glob mapping that ultimately decides section membership |
| [`.github/pull_request_template.md`](https://github.com/vercel/next.js/blob/canary/.github/pull_request_template.md) | The PR conventions (`Fixes #…`, backport notes) the notes assume |

## Section model

Upstream maps labels to sections, with the first match winning:

| Section | Label | Label source globs |
| --- | --- | --- |
| `Core Changes` | `type: next` | `packages/next/**`, `packages/next-*/**`, `packages/eslint-config-next/**`, `packages/eslint-plugin-next/**`, `packages/font/**`, `packages/next-bundle-analyzer/**`, `packages/next-codemod/**`, `packages/next-env/**`, `packages/next-mdx/**`, `packages/next-swc/**`, `packages/react-refresh-utils/**` |
| `Documentation Changes` | `documentation` | `docs/**`, `errors/**` |
| `Example Changes` | `examples` | `examples/**` |
| `Misc Changes` | *(no label)* | everything else |

The `nextjs` preset reproduces this table as `globs`, and adds `crates/**`,
`turbopack/**` and `src/**` to `Core Changes`. Precedence is identical
(`core` → `docs` → `examples` → fallback), so a PR touching both `docs/**` and
`packages/next/**` still lands in Core. Section order in the rendered document
is also identical.

`documentation` and `docs` commit types additionally route to the docs section,
which upstream does not do. This is a deliberate extension: a `docs:` commit
that touches only a root-level `README.md` would otherwise be filed as Misc,
which reads wrong in a published note. Pass `--config` with
`"types": []` on the docs section to restore strict upstream behaviour.

## Reproduced verbatim

| Rule | Upstream | Here |
| --- | --- | --- |
| PR number extraction | `/(\(#(\d+)\))$/` on the squash title | same regex, plus `^Merge pull request #(\d+)` for merge-based repositories |
| Title cleanup | strip a leading `[Docs] ` | same, case-insensitive and also for `[Doc]` / `[Documentation]` |
| Entry line | `` - ${title}: #${number} `` | same (`--no-links`), or `[#123](url)` when links are on |
| Bot filter | `!login \|\| login.includes('[bot]')` | `[bot]`, `bot@`, `dependabot`, `renovate`, `github-actions`, `greenkeeper` in name or email |
| Credits wording | `Huge thanks to A, B, and C for helping!` | same default template for the `nextjs` preset |
| Credits list | `Set` of logins, first-appearance order | same, keyed by email so a duplicated name is not credited twice |
| Oxford comma | comma before `and` only when the list exceeds two names | same (`formatNameList`) |
| Version-bump commits | removed before grouping (`release-changelog.js`: "release/version-bump commits already removed") | filtered by pattern inside the generator, with `--keep-release-commits` to opt out |
| Empty sections | skipped entirely, headings never emitted alone | same |
| Aggregating a range | concatenate sections across releases, dedupe credits | `--from <tag>..<tag>` yields the same result in one pass |

## Adaptive choices

These differ from upstream because the generator runs offline against
`git log`, without GitHub API access:

| Topic | Upstream | Here | Why |
| --- | --- | --- | --- |
| Section membership | PR labels fetched through Octokit | changed-file globs on each commit | Labels are themselves computed from globs, so the result is equivalent for the common case |
| Author identity | PR author login (`@login`) | commit author name; `@` only when it is a valid handle shape | No PR metadata offline; guessing a handle would link a stranger's profile |
| Breaking changes | Maintainers add them by hand for stable releases | `Breaking Changes` section, first, driven by `!` or a `BREAKING CHANGE:` footer | A release note that omits breakage is worse than one with an extra heading |
| Duplicate changes | Not needed (PR identity is unique) | PR number always dedupes; `--dedupe-titles` for cherry-picks | Backport branches repeat titles under new SHAs |
| Sections for minor/patches | `### Minor Changes`, `### Patches` come from the canary→stable consolidation | Not emitted | Those sections describe release *channels*, not commits; a single tagged range has no such split |

## Not copied on purpose

- **The 100-release GitHub API pagination** in `generate-release-log.mjs`. Range
  selection belongs to the caller (`--from` / `--to`), not to a network call.
- **The canary/stable release pipeline** (`trigger_release.yml`,
  `create_release_branch.yml`). It is release *automation*, not document format,
  and it depends on Vercel-internal GitHub Apps.
- **`### Credits` bodies harvested by regex over release text.** Here credits are
  computed from the same commit list that produces the entries, so they cannot
  drift.
