---
name: dev-conventions
repo: https://github.com/kamaslau/skills
description: "House rules for code comments, developer documentation, UI icons, helper scripts, runtime currency, documentation structure, external-service integration, and local CLI tooling: en-US prose by default, GitHub Flavored Markdown, Lucide SVG icons inlined with currentColor, scripts in Node.js or Go only (system Node first, pnpm over npm), no syntax or features that the next runtime major/LTS deprecates, one home per feature description, external services built on kamaslau/infra-blocks components, and the github/cloudflare/wrangler CLIs installed and logged in locally. Use when writing or reviewing comments (注释 / 代码注释), README or design docs (文档 / 开发文档), Markdown tables and task lists, an icon for a UI affordance (图标 / icon), a helper script (脚本 / 一次性脚本 / 写个脚本 / automation), runtime and documentation structure, or local tooling."
metadata:
  author: "Kamas Lau"
  version: "1.0.0"
user-invocable: false
---

# Development conventions (dev-conventions)

Six rules that apply to every file written in this workspace. They are defaults:
an explicit instruction in the conversation wins for that deliverable, and is
recorded in memory so the next session does not re-argue it.

## 1. Comments and documentation are en-US

Unless the user declares another language, write in **en-US**:

- inline and block comments, docstrings, and type-adjacent notes;
- README, ADRs, design docs, changelogs, and code-review replies;
- CLI `--help` text, error messages, log lines, and thrown exception messages.

Exceptions, applied narrowly:

| Situation                                                                                  | Language                                                        |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| User asks for a Chinese doc or a zh-Hans product                                           | zh-Hans for that file                                           |
| The file being edited is already consistently in another language                          | keep that language — do not translate the file as a side effect |
| Domain terms with no stable English form (Chinese regulation names, legal article numbers) | keep the original and gloss it once                             |

Rules that keep the mix honest:

- **One language per file.** A zh-Hans README with English headings is a bug, not
  a style.
- **Comments explain why.** The constraint, the workaround, the link to the
  issue. A comment that restates the next line is deleted, not translated.
- **Keep comments current.** A stale comment is worse than no comment; when the
  code changes, the comment changes in the same diff.
- **No commented-out code.** Git remembers it.

## 2. Markdown is GitHub Flavored Markdown

Target <https://github.github.com/gfm/>. Everything below renders on GitHub,
GitLab, and most editors:

- tables with a header row and `---` separator, aligned pipes not required;
- task lists `- [ ]` / `- [x]` for checklists;
- fenced code blocks with an info string (`bash`, `ts`, `json`) and no prompts
  inside copy-paste blocks;
- `<details><summary>` for long logs;
- footnotes `[^1]`, autolinks `<https://example.com>`, and reference links for
  repeated URLs.

Layout rules: one `H1` per document, a blank line before and after every block,
relative links for in-repo paths (`docs/setup.md`, not an absolute `file://`),
and line lengths that stay readable in a diff. Do not use HTML for emphasis or
layout when Markdown expresses it; `<br>` and manual trailing spaces for line
breaks are both avoided — let the paragraph wrap.

## 3. Icons are Lucide SVGs

Source of truth: <https://lucide.dev/icons>. Copy the path data for the icon
rather than drawing it, and inline the SVG so it inherits colour and size from
CSS:

```html
<svg
  xmlns="http://www.w3.org/2000/svg"
  width="20"
  height="20"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M20 6 9 17l-5-5" />
</svg>
```

Icon rules:

- 24×24 viewBox, `stroke-width="2"`, round caps and joins, `fill="none"`,
  `stroke="currentColor"` — never a hard-coded hex colour.
- Size and colour come from the surrounding CSS (`width`/`height` attributes are
  a fallback, not the styling mechanism).
- Decorative icons carry `aria-hidden="true"`; an icon that _is_ the control gets
  an accessible name (`<title>` inside the SVG, or `aria-label` on the button).
- Icons are ISC-licensed: keep the licence note in the repository's third-party
  list when icons are vendored as files.
- Do not hotlink a CDN when the project already bundles assets, and do not ship a
  PNG when the same glyph exists in Lucide.
- No emoji as a functional icon in a UI, a menu, or a table of actions.

If a glyph does not exist in Lucide, use the nearest Lucide icon; a custom SVG is
the last resort and must match the 24-grid, 2px stroke, round-join style.

## 4. Scripts are Node.js or Go, and PNPM is the package manager

When a task needs a script, it is written in **Node.js** or **Go** — not Python,
Ruby, Deno, or Bun, and not a shell script for anything with branching logic.
Shell stays for glue: `&&`-chained existing commands, `set -euo pipefail` one-liners.

Runtime resolution, in order:

```bash
command -v node >/dev/null && node --version   # 1. the user's local Node.js
```

1. The user's installed Node.js — check the version before using syntax that
   depends on it.
2. Only if no local runtime exists, the agent's bundled runtime. Say so in the
   report, because the user cannot reproduce it with `node` alone.

Pin the requirement in both places: `"engines": { "node": ">=26" }` in
`package.json` **and** a runtime check at the top of the entry script that exits
with code `2` on an older Node. Never let an old runtime produce a subtly
different result.

Node.js style: ESM (`.mjs` or `"type": "module"`), standard library first,
`node --test` for tests, zero dependencies unless the dependency is the point.
Go style: standard library first, `go vet` and `go test ./...` green, no cgo
unless required.

Package management is **pnpm**:

| Instead of          | Use                             |
| ------------------- | ------------------------------- |
| `npm install`       | `pnpm add` / `pnpm install`     |
| `npm install -D x`  | `pnpm add -D x`                 |
| `npx tool`          | `pnx tool`                      |
| `npm run build`     | `pnpm build` / `pnpm run build` |
| `package-lock.json` | `pnpm-lock.yaml`, committed     |

Never run `npm install` in a pnpm workspace: it creates a second lockfile and a
duplicate `node_modules` layout that the next `pnpm install` will not reconcile.

## 5. Runtime currency: no deprecated syntax or features

Target the current major / LTS line of the runtime and language you use.

- Do not introduce syntax or features that are scheduled for deprecation in the
  next major / LTS release. Prefer the modern, supported form from the start.
- When editing existing code, refactor already-deprecated syntax and features as
  part of the change. A deprecated construct left behind is a latent bug for the
  next runtime upgrade, not a stylistic detail.
- Before relying on a feature, check the runtime's deprecation notices and
  migration guide; when in doubt, verify against the runtime version actually
  in use (see the runtime resolution order in rule 4).

## 6. Documentation structure: one home per description

- **Feature descriptions are centralized in the project/feature documentation.**
  Do not repeat the same description across README, design docs, and code.
- A functional method's own description may stay where it is defined, but note
  briefly how it couples with related features, so a reader can trace the
  dependency without cross-referencing every file.
- **Clean up stale, duplicated, and expired content in the same change:**
  superseded sections, stale comments, duplicated explanations, and entries
  that no longer match the code. A doc that keeps everything becomes unreadable
  and then gets ignored.

## 7. External services via infra-blocks

When a script, skill, or feature needs to talk to an **external service**, use
a component from [`kamaslau/infra-blocks`](https://github.com/kamaslau/infra-blocks)
instead of wiring the integration ad-hoc or pulling in a competing library.

- Prefer the existing block that matches the service; extend `infra-blocks` only
  when no block covers the need.
- If any infra-block has a bug, do not work around it locally — fix it in the
  repository where the bug lives and open the PR there; after the fix is
  successfully submitted, file an issue in `kamaslau/infra-blocks` with a brief
  explanation and a link to the PR (see the `git-workflow` skill's standing
  exception).

## 8. Required local CLI tools

The following CLI tools must be installed and logged in locally before work
that touches repositories or cloud services:

- **`github` CLI (`gh`)** — install it and log in (`gh auth login`).
- **`cloudflare` CLI** — install it and log in.
- **`wrangler` CLI** — install it and log in.

Check them before relying on them: a missing or unauthenticated tool fails
later with a confusing error, so verify install and login at the start of a
task.

## Anti-patterns

- Chinese comments in an en-US file, or English headings in a zh-Hans doc.
- A Python helper script "because it was faster".
- `npx create-…` inside a pnpm repository.
- Inline `<img src="https://cdn…/icon.svg">` for a UI icon.
- `fill="#3b82f6"` on an icon that should follow the text colour.
- A comment that explains _what_ the next line does.
- README with raw URLs instead of a labelled link.
- A runtime feature that the next major/LTS deprecates, left in place.
- The same feature description duplicated across several documents.
- Re-implementing an external-service integration that an infra-block already
  covers.
- Working around an infra-block bug locally instead of filing a PR.

## References

- GitHub Flavored Markdown: <https://github.github.com/gfm/>
- Lucide icons: <https://lucide.dev/icons>
- pnpm CLI: <https://pnpm.io/cli/add>
- External service components: <https://github.com/kamaslau/infra-blocks>
