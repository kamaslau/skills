#!/usr/bin/env node
//
// release-notes.mjs — deterministic release-note generator.
//
// Reads a git range from the local object database, classifies every commit
// into a release-note section, and renders Markdown or JSON. No network
// access, no npm dependencies: the same range always yields the same document,
// which is what makes the output reviewable in a diff.
//
// The section model follows vercel/next.js:
//   scripts/release-changelog.js      → section titles, PR-number extraction,
//                                       "[Docs] " stripping, credits wording
//                                       and the Oxford-comma rule
//   scripts/generate-release-log.mjs  → stable-release aggregation: fixed
//                                       section order, deduplicated credits
//   .github/actions/pr-auto-label/    → section membership derived from the
//                                       changed-file globs (label = glob match)
//
// See references/nextjs-conventions.md for the exact upstream behaviour this
// file reproduces, and references/output-format.md for the rendered shape.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'

// Record/field separators for `git log --format`. Chosen because neither can
// appear in a subject line and almost never in a body.
const RECORD_SEP = '\u001e'
const FIELD_SEP = '\u001f'
const BODY_END = '\u0000'

const KNOWN_TYPES = [
  'feat',
  'feature',
  'fix',
  'bugfix',
  'docs',
  'doc',
  'perf',
  'refactor',
  'test',
  'tests',
  'build',
  'ci',
  'chore',
  'style',
  'revert',
  'release',
]

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

// `nextjs`: mirrors the label-driven sections of vercel/next.js. Sections hold
// no `types` on purpose — upstream classifies by PR label (which is itself
// derived from changed files), not by commit-message convention.
const PRESETS = {
  nextjs: {
    // Next.js derives sections from PR labels, and those labels come from
    // changed-file globs; commit conventions are not consulted at all.
    strategy: 'globs-first',
    breaking: { key: 'breaking', title: 'Breaking Changes' },
    sections: [
      {
        key: 'core',
        title: 'Core Changes',
        globs: [
          'packages/next/**',
          'packages/next-*/**',
          'packages/react-refresh-utils/**',
          'crates/**',
          'turbopack/**',
          'src/**',
        ],
      },
      {
        key: 'docs',
        title: 'Documentation Changes',
        globs: ['docs/**', 'errors/**'],
        types: ['docs', 'doc'],
      },
      { key: 'examples', title: 'Example Changes', globs: ['examples/**'] },
    ],
    fallback: { key: 'misc', title: 'Misc Changes' },
    credits: {
      key: 'credits',
      title: 'Credits',
      template: 'Huge thanks to {names} for helping!',
    },
  },

  // `conventional`: for repositories that follow Conventional Commits. Section
  // titles are the ones most teams expect; the `breaking` bucket is identical
  // in both presets.
  conventional: {
    // Here the commit type is the explicit signal, so it outranks the paths:
    // a `feat:` commit that happens to touch a Markdown file is still a feature.
    strategy: 'types-first',
    breaking: { key: 'breaking', title: 'Breaking Changes' },
    sections: [
      { key: 'features', title: 'Features', types: ['feat', 'feature'] },
      { key: 'fixes', title: 'Bug Fixes', types: ['fix', 'bugfix'] },
      { key: 'performance', title: 'Performance', types: ['perf'] },
      { key: 'refactors', title: 'Refactors', types: ['refactor', 'style'] },
      {
        key: 'docs',
        title: 'Documentation',
        globs: ['docs/**', '**/*.md'],
        types: ['docs', 'doc'],
      },
      {
        key: 'tests',
        title: 'Tests',
        globs: ['test/**', 'tests/**', '**/*.test.*', '**/*.spec.*'],
        types: ['test', 'tests'],
      },
      {
        key: 'build',
        title: 'Build & CI',
        globs: ['.github/**', 'scripts/**'],
        types: ['build', 'ci', 'chore', 'revert', 'release'],
      },
    ],
    fallback: { key: 'other', title: 'Other Changes' },
    credits: {
      key: 'credits',
      title: 'Credits',
      template: 'Thanks to {names} for contributing to this release.',
    },
  },
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function fail(message) {
  process.stderr.write(`[error] ${message}\n`)
  process.exit(2)
}

function warn(message) {
  process.stderr.write(`[warn] ${message}\n`)
}

function checkRuntime() {
  const major = Number(process.versions.node.split('.')[0])
  if (major < 26) {
    process.stderr.write(
      `[error] Node.js >= 26 is required (found ${process.version}).\n`
    )
    process.exit(2)
  }
}

function git(repo, args, { allowFail = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: repo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 128 * 1024 * 1024,
    })
  } catch (error) {
    if (allowFail) return null
    const detail = String(error.stderr ?? error.message).trim()
    fail(`git ${args.join(' ')} failed:\n${detail}`)
  }
}

/**
 * Translate a path glob to a RegExp. Supports `**` (any depth) and `*`
 * (single path segment), which covers every pattern used by the presets and
 * by Next.js' PR auto-labeler config.
 */
function globToRegExp(glob) {
  const sentinel = '\u0001'
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const body = escaped
    .replace(/\*\*/g, sentinel)
    .replace(/\*/g, '[^/]*')
    .replaceAll(sentinel, '.*')
  return new RegExp(`^${body}$`)
}

function compileSection(section) {
  return {
    ...section,
    globRes: (section.globs ?? []).map(globToRegExp),
    typeSet: new Set((section.types ?? []).map((t) => t.toLowerCase())),
  }
}

// Compiled once: the alternation is rebuilt for every commit otherwise, which
// costs a compile per subject on large ranges.
const CONVENTIONAL_RE = new RegExp(
  `^(${KNOWN_TYPES.join('|')})(?:\\(([^)]*)\\))?(!)?:\\s*`,
  'i'
)

/**
 * Recognize a Conventional Commit subject.
 * @returns {{ type: string|null, scope: string|null, breaking: boolean }}
 */
function parseConventionalSubject(subject) {
  const match = CONVENTIONAL_RE.exec(subject)
  if (!match) return { type: null, scope: null, breaking: false }
  return {
    type: match[1].toLowerCase(),
    scope: match[2] ?? null,
    breaking: Boolean(match[3]),
  }
}

/** Pull a PR number out of a squash-merge subject or a merge-commit subject. */
function parsePullRequest(subject) {
  const squash = /\(#(\d+)\)\s*$/.exec(subject)
  if (squash) return Number(squash[1])
  const merge = /^Merge pull request #(\d+)\b/.exec(subject)
  if (merge) return Number(merge[1])
  return null
}

/** Strip the noise that should not reach a release note. */
function cleanTitle(subject, { stripTypePrefix }) {
  let title = subject.trim()
  if (stripTypePrefix) title = title.replace(CONVENTIONAL_RE, '')
  // Next.js drops the "[Docs] " prefix so the docs section reads uniformly.
  title = title.replace(/^\[(?:docs?|documentation)\]\s+/i, '')
  // The PR number is rendered separately as ": #123", never inside the title.
  title = title.replace(/\s*\(#\d+\)\s*$/, '')
  // Casing is preserved verbatim: capitalizing would mangle identifiers such
  // as "useLoaderData", and the note must not restate the change.
  return title
}

function isBot(author) {
  const haystack = `${author.name} <${author.email}>`
  return /(\[bot\]|bot@|\b(?:dependabot|renovate|github-actions|greenkeeper)\b)/i.test(
    haystack
  )
}

/**
 * Version-bump commits restate the tag and carry no user-facing change. Next.js
 * removes them before grouping (`release-changelog.js` documents the caller as
 * "release/version-bump commits already removed"); here the filter is built in.
 */
function isReleaseCommit(subject) {
  const conventional = parseConventionalSubject(subject)
  if (conventional.type === 'release') return true
  if (conventional.type === 'chore' && conventional.scope === 'release') return true
  // `chore: release v1.2.3` keeps the version in the description, so the test
  // runs on the subject with any Conventional Commit prefix removed. A
  // version-shaped tail is required, otherwise "release the lock on exit"
  // would be swallowed.
  const bare = subject.replace(CONVENTIONAL_RE, '')
  return (
    /^(?:release|publish|version bump)\s+v?\d/i.test(bare) ||
    /^v?\d+\.\d+\.\d+(?:[-+][\w.]+)?$/.test(bare)
  )
}

/** GitHub links a bare `@handle`; anything else must stay plain text. */
function formatCreditName(name) {
  const trimmed = name.trim()
  if (/^[A-Za-z\d](?:[A-Za-z\d-]{0,38})$/.test(trimmed)) return `@${trimmed}`
  return trimmed
}

/** Oxford comma for 3+ names, `A and B` for two — upstream's exact rule. */
function formatNameList(names) {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

function detectRepoUrl(repo) {
  const raw = git(repo, ['remote', 'get-url', 'origin'], { allowFail: true })
  if (!raw) return null
  const url = raw.trim()
  const ssh = /^(?:ssh:\/\/)?git@([^:/]+)[:/](.+)$/.exec(url)
  const http = /^(https?):\/\/([^/]+)\/(.+)$/.exec(url)
  const host = ssh?.[1] ?? http?.[2]
  const path = ssh?.[2] ?? http?.[3]
  if (!host || !path) return null
  const cleanHost = host.replace(/^[^@]+@/, '')
  return `${http?.[1] ?? 'https'}://${cleanHost}/${path.replace(/\.git$/, '')}`
}

// ---------------------------------------------------------------------------
// Git reading
// ---------------------------------------------------------------------------

function readCommits(repo, range, { includeMerges }) {
  const format = [
    '%H',
    '%h',
    '%an',
    '%ae',
    '%cs',
    '%s',
    '%b',
  ].join('%x1f')

  const args = ['log', `--format=${RECORD_SEP}${format}%x00`, '--name-only']
  if (includeMerges) {
    // `--diff-merges=first-parent` needs git >= 2.31; it keeps one diff block
    // per merge commit instead of one block per parent.
    args.push('--diff-merges=first-parent')
  } else {
    args.push('--no-merges')
  }
  args.push(range)

  const raw = git(repo, args) ?? ''
  return raw
    .split(RECORD_SEP)
    .filter((chunk) => chunk.trim() !== '')
    .map(parseRecord)
    .filter(Boolean)
}

function parseRecord(chunk) {
  const nulIndex = chunk.indexOf(BODY_END)
  const header = nulIndex === -1 ? chunk : chunk.slice(0, nulIndex)
  const tail = nulIndex === -1 ? '' : chunk.slice(nulIndex + 1)
  const fields = header.split(FIELD_SEP)
  if (fields.length < 6) return null
  const [sha, shortSha, name, email, date, subject, body = ''] = fields
  return {
    sha,
    shortSha,
    author: { name: name.trim(), email: email.trim() },
    date,
    subject: subject.trim(),
    body,
    files: tail
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== ''),
  }
}

function detectVersion(repo, toRef) {
  const exact = git(repo, ['describe', '--tags', '--exact-match', toRef], {
    allowFail: true,
  })
  return exact ? exact.trim() : null
}

function detectPreviousTag(repo, toRef) {
  return (
    git(repo, ['describe', '--tags', '--abbrev=0', `${toRef}^`], {
      allowFail: true,
    })?.trim() ?? null
  )
}

function commitDate(repo, ref) {
  return (
    git(repo, ['log', '-1', '--format=%cs', ref], { allowFail: true })?.trim() ??
    null
  )
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

function sectionForCommit(commit, preset) {
  const conventional = parseConventionalSubject(commit.subject)
  const breaking = conventional.breaking || /^BREAKING[ -]CHANGE:/m.test(commit.body)

  if (breaking && preset.breaking) return preset.breaking
  if (breaking) return preset.fallback

  const matchGlobs = () =>
    preset.sections.find((section) =>
      section.globRes.some((re) => commit.files.some((file) => re.test(file)))
    ) ?? null
  const matchType = () =>
    (conventional.type &&
      preset.sections.find((section) => section.typeSet.has(conventional.type))) ||
    null

  const passes =
    preset.strategy === 'types-first' ? [matchType, matchGlobs] : [matchGlobs, matchType]

  for (const pass of passes) {
    const section = pass()
    if (section) return section
  }
  return preset.fallback
}

function buildModel(commits, preset, options) {
  const buckets = new Map()
  const order = []
  const register = (section) => {
    if (!buckets.has(section.key)) {
      buckets.set(section.key, { key: section.key, title: section.title, entries: [] })
      order.push(section.key)
    }
    return buckets.get(section.key)
  }

  // `breaking` always renders first when it has content; the remaining
  // sections keep the preset's declared order.
  if (preset.breaking) register(preset.breaking)
  for (const section of preset.sections) register(section)
  register(preset.fallback)

  const credits = []
  const seenCredits = new Set()
  const seenPr = new Set()
  const seenTitle = new Set()
  let releaseCommits = 0

  for (const commit of commits) {
    if (!options.keepReleaseCommits && isReleaseCommit(commit.subject)) {
      releaseCommits += 1
      continue
    }

    const pr = parsePullRequest(commit.subject)
    const conventional = parseConventionalSubject(commit.subject)

    // Cherry-picks and backports duplicate a change under a new SHA; the PR
    // number is the stable identity, so it dedupes unconditionally.
    if (pr != null) {
      if (seenPr.has(pr)) continue
      seenPr.add(pr)
    }

    const title = cleanTitle(commit.subject, {
      stripTypePrefix: options.stripTypePrefix,
    })
    if (title === '') continue

    if (options.dedupeTitles) {
      const key = title.toLowerCase()
      if (seenTitle.has(key)) continue
      seenTitle.add(key)
    }

    const section = sectionForCommit(commit, preset)
    const entry = {
      title,
      pr,
      sha: commit.sha,
      shortSha: commit.shortSha,
      author: commit.author,
      date: commit.date,
      scope: conventional.scope,
      type: conventional.type,
      breaking: section.key === preset.breaking?.key,
    }
    entry.link = options.repoUrl
      ? pr != null
        ? `${options.repoUrl}/pull/${pr}`
        : `${options.repoUrl}/commit/${commit.sha}`
      : null
    register(section).entries.push(entry)

    if (!options.includeBots && isBot(commit.author)) continue
    const creditKey = commit.author.email.toLowerCase()
    if (options.credits && !seenCredits.has(creditKey)) {
      seenCredits.add(creditKey)
      credits.push({ name: commit.author.name, email: commit.author.email })
    }
  }

  const sections = order
    .map((key) => buckets.get(key))
    .filter((section) => section.entries.length > 0)

  // `git log` yields newest-first; the document reads oldest-first by default
  // so the changes build up in the order they landed.
  if (options.order === 'asc') {
    for (const section of sections) section.entries.reverse()
    credits.reverse()
  }

  const total = sections.reduce((sum, section) => sum + section.entries.length, 0)
  return { sections, credits, total, releaseCommits }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderEntry(entry, options) {
  const title = entry.title
  if (entry.pr != null) {
    const ref = options.linkify && entry.link ? `[#${entry.pr}](${entry.link})` : `#${entry.pr}`
    return `- ${title}: ${ref}`
  }
  if (options.linkify && entry.link) {
    return `- ${title} ([${entry.shortSha}](${entry.link}))`
  }
  // Brackets without a target read as a broken link, so a plain SHA is better.
  return `- ${title} (${entry.shortSha})`
}

function renderBody(model, options, level) {
  const heading = '#'.repeat(level)
  const lines = []

  for (const section of model.sections) {
    lines.push(`${heading} ${section.title}`, '')
    for (const entry of section.entries) lines.push(renderEntry(entry, options))
    lines.push('')
  }

  if (options.credits && model.credits.length > 0) {
    const names = model.credits.map((c) => formatCreditName(c.name))
    lines.push(`${heading} ${options.creditsTitle}`, '')
    lines.push(
      options.creditsTemplate.replace('{names}', formatNameList(names)),
      ''
    )
  }

  return lines.join('\n').trimEnd()
}

function renderDocument(model, options) {
  const lines = [`# ${model.version}`, '']

  const meta = []
  if (model.from) meta.push(`\`${model.from}...${model.to}\``)
  else meta.push(`\`${model.to}\``)
  if (model.date) meta.push(model.date)
  meta.push(`${model.total} ${model.total === 1 ? 'change' : 'changes'}`)
  if (options.repoUrl && model.from) {
    meta.push(
      `[compare](${options.repoUrl}/compare/${model.from}...${model.to})`
    )
  }
  lines.push(meta.join(' · '), '')

  if (options.highlights) {
    lines.push(
      `## ${options.highlightsTitle}`,
      '',
      '<!-- 3-5 bullets. Every bullet must trace to an entry below; no claims that the diff does not support. Delete this comment. -->',
      ''
    )
  }

  const body = options.credits
    ? renderBody(model, options, options.sectionLevel)
    : renderBody({ ...model, credits: [] }, options, options.sectionLevel)

  return `${lines.join('\n').trimEnd()}\n\n${body}\n`
}

function renderJson(model, options) {
  return `${JSON.stringify(
    {
      version: model.version,
      from: model.from,
      to: model.to,
      date: model.date,
      repoUrl: options.repoUrl,
      compareUrl:
        options.repoUrl && model.from
          ? `${options.repoUrl}/compare/${model.from}...${model.to}`
          : null,
      total: model.total,
      sections: model.sections.map((section) => ({
        key: section.key,
        title: section.title,
        entries: section.entries.map((entry) => ({
          title: entry.title,
          pr: entry.pr,
          sha: entry.sha,
          shortSha: entry.shortSha,
          link: entry.link,
          author: entry.author,
          date: entry.date,
          type: entry.type,
          scope: entry.scope,
          breaking: entry.breaking,
        })),
      })),
      credits: model.credits,
    },
    null,
    2
  )}\n`
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function loadPreset({ presetName, configPath }) {
  let config = null
  if (configPath) {
    const path = resolve(configPath)
    if (!existsSync(path)) fail(`config file not found: ${path}`)
    try {
      config = JSON.parse(readFileSync(path, 'utf8'))
    } catch (error) {
      fail(`config file is not valid JSON: ${error.message}`)
    }
  }

  const name = presetName ?? config?.preset ?? 'nextjs'
  const base = PRESETS[name]
  if (!base) fail(`unknown preset "${name}" (expected: ${Object.keys(PRESETS).join(', ')})`)

  const merged = {
    breaking: config?.breaking ?? base.breaking,
    sections: config?.sections ?? base.sections,
    fallback: config?.fallback ?? base.fallback,
    credits: config?.credits ?? base.credits,
  }

  return {
    name,
    strategy: config?.strategy ?? base.strategy ?? 'globs-first',
    breaking: merged.breaking ?? null,
    sections: merged.sections.map(compileSection),
    fallback: merged.fallback,
    credits: merged.credits,
  }
}

function parseCli() {
  const { values } = parseArgs({
    options: {
      repo: { type: 'string' },
      from: { type: 'string' },
      to: { type: 'string' },
      version: { type: 'string' },
      preset: { type: 'string' },
      config: { type: 'string' },
      format: { type: 'string', default: 'doc' },
      out: { type: 'string' },
      'repo-url': { type: 'string' },
      'section-level': { type: 'string' },
      order: { type: 'string', default: 'asc' },
      'keep-prefix': { type: 'boolean', default: false },
      'dedupe-titles': { type: 'boolean', default: false },
      'include-merges': { type: 'boolean', default: false },
      'include-bots': { type: 'boolean', default: false },
      'keep-release-commits': { type: 'boolean', default: false },
      'no-credits': { type: 'boolean', default: false },
      'no-highlights': { type: 'boolean', default: false },
      'no-links': { type: 'boolean', default: false },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  })
  return values
}

function printHelp() {
  const groups = [
    [
      'Range',
      [
        ['--repo <dir>', 'repository path (default: cwd)'],
        ['--from <ref>', 'start of the range, exclusive (default: previous tag)'],
        ['--to <ref>', 'end of the range, inclusive (default: HEAD)'],
        ['--version <label>', 'document version (default: tag at --to, else "unreleased")'],
      ],
    ],
    [
      'Shape',
      [
        ['--preset <name>', 'nextjs | conventional (default: nextjs)'],
        ['--config <file.json>', 'override sections / globs / credits wording'],
        ['--format <name>', 'doc | release-body | json (default: doc)'],
        ['--out <file>', 'write to a file instead of stdout'],
        ['--section-level <n>', 'heading level for sections in release-body (default: 3)'],
        ['--order <asc|desc>', 'entry order inside a section (default: asc)'],
      ],
    ],
    [
      'Content',
      [
        ['--keep-prefix', 'keep Conventional Commit prefixes such as "fix(router):"'],
        ['--dedupe-titles', 'drop later commits whose cleaned title repeats'],
        ['--include-merges', 'read merge commits too (needs git >= 2.31)'],
        ['--include-bots', 'keep dependabot / [bot] authors in Credits'],
        ['--keep-release-commits', 'keep "chore: release v1.2.3" commits'],
        ['--no-credits', 'omit the Credits section'],
        ['--no-highlights', 'omit the Highlights placeholder'],
        ['--no-links', 'print "#123" instead of a link'],
        ['--repo-url <url>', 'override the detected origin URL'],
        ['--check', 'exit 1 when the range yields no entries'],
      ],
    ],
  ]

  const lines = [
    'release-notes — deterministic release documents from a git range',
    '',
    'Usage',
    '  node scripts/release-notes.mjs [options]',
    '',
  ]

  for (const [group, rows] of groups) {
    const width = Math.max(...rows.map(([flag]) => flag.length))
    lines.push(group)
    for (const [flag, description] of rows) {
      lines.push(`  ${flag.padEnd(width)}  ${description}`)
    }
    lines.push('')
  }

  lines.push(
    'Exit codes',
    '  0 success · 1 --check found no changes · 2 usage or git error',
    ''
  )
  process.stdout.write(lines.join('\n'))
}

function main() {
  checkRuntime()
  const args = parseCli()
  if (args.help) {
    printHelp()
    return
  }

  const repo = resolve(args.repo ?? process.cwd())
  if (!existsSync(repo)) fail(`repository path does not exist: ${repo}`)
  const inRepo = git(repo, ['rev-parse', '--is-inside-work-tree'], {
    allowFail: true,
  })
  if (inRepo?.trim() !== 'true') fail(`not a git repository: ${repo}`)

  if (args.order !== 'asc' && args.order !== 'desc') {
    fail(`--order must be "asc" or "desc" (got "${args.order}")`)
  }
  if (!['doc', 'release-body', 'json'].includes(args.format)) {
    fail(`--format must be doc, release-body or json (got "${args.format}")`)
  }

  const toRef = args.to ?? 'HEAD'
  const sha = git(repo, ['rev-parse', '--verify', `${toRef}^{commit}`], {
    allowFail: true,
  })
  if (!sha) fail(`cannot resolve --to ref: ${toRef}`)
  const resolvedTo = sha.trim()

  let fromRef = args.from ?? null
  if (!fromRef) {
    fromRef = detectPreviousTag(repo, resolvedTo)
    if (fromRef) {
      warn(`--from omitted; using previous tag ${fromRef}`)
    } else {
      warn('--from omitted and no previous tag found; using full history')
    }
  } else if (!git(repo, ['rev-parse', '--verify', `${fromRef}^{commit}`], { allowFail: true })) {
    fail(`cannot resolve --from ref: ${fromRef}`)
  }

  const range = fromRef ? `${fromRef}..${resolvedTo}` : resolvedTo
  const shortTo = git(repo, ['rev-parse', '--short', resolvedTo]).trim()
  const detectedVersion = detectVersion(repo, resolvedTo)
  const version = args.version ?? detectedVersion ?? 'unreleased'
  // Prefer whatever the caller names — a tag reads better than a SHA — and
  // fall back to the short SHA only when the range end is an anonymous commit.
  const toLabel = args.to ?? detectedVersion ?? shortTo
  const repoUrl = args['repo-url'] ?? detectRepoUrl(repo)

  const preset = loadPreset({ presetName: args.preset, configPath: args.config })
  const parsedSectionLevel = Number(args['section-level'] ?? 3)
  if (!Number.isInteger(parsedSectionLevel) || parsedSectionLevel < 1) {
    fail('--section-level must be a positive integer')
  }

  const options = {
    repoUrl,
    credits: !args['no-credits'],
    creditsTitle: preset.credits?.title ?? 'Credits',
    creditsTemplate:
      preset.credits?.template ?? 'Huge thanks to {names} for helping!',
    highlights: !args['no-highlights'] && args.format === 'doc',
    highlightsTitle: 'Highlights',
    stripTypePrefix: !args['keep-prefix'],
    dedupeTitles: args['dedupe-titles'],
    includeBots: args['include-bots'],
    keepReleaseCommits: args['keep-release-commits'],
    linkify: !args['no-links'] && args.format !== 'release-body',
    order: args.order,
    sectionLevel: args.format === 'release-body' ? parsedSectionLevel : 2,
  }

  const commits = readCommits(repo, range, {
    includeMerges: args['include-merges'],
  })
  const { sections, credits, total, releaseCommits } = buildModel(
    commits,
    preset,
    options
  )
  if (releaseCommits > 0) {
    warn(`skipped ${releaseCommits} version-bump commit(s); --keep-release-commits keeps them`)
  }

  const model = {
    version,
    from: fromRef,
    to: toLabel,
    date: commitDate(repo, resolvedTo),
    total,
    sections,
    credits,
  }

  if (args.check && total === 0) {
    process.stderr.write(
      `[warn] no releasable commits in ${range}; the document would be empty\n`
    )
    process.exit(1)
  }

  let output
  if (args.format === 'json') output = renderJson(model, options)
  else if (args.format === 'release-body')
    output = `${renderBody(model, options, options.sectionLevel)}\n`
  else output = renderDocument(model, options)

  if (args.out) {
    const target = resolve(args.out)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, output, 'utf8')
    process.stderr.write(
      `[ok] ${total} change(s) across ${sections.length} section(s) → ${target}\n`
    )
    return
  }
  process.stdout.write(output)
}

main()
