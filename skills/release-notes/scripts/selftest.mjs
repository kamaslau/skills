// Regression tests for release-notes.mjs.
//
// Every case builds a throwaway git repository with deterministic author and
// committer dates, so the assertions describe the generator's behaviour rather
// than the environment it happens to run in.

import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

const CLI = resolve(import.meta.dirname, 'release-notes.mjs')

function git(repo, args, env = {}) {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null',
      ...env,
    },
  })
}

/**
 * Build a repository with a seed commit tagged `v1.0.0`, then one commit per
 * fixture entry, then a tag on HEAD (default `v1.1.0`).
 *
 * @param {Array<{subject: string, body?: string, files?: Record<string, string>, author?: {name: string, email: string}}>} fixtures
 */
function createRepo(fixtures, { tag = 'v1.1.0' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'release-notes-'))
  git(repo, ['init', '-q', '-b', 'main'])
  git(repo, ['config', 'user.name', 'Fixture Bot'])
  git(repo, ['config', 'user.email', 'fixture@example.com'])
  git(repo, ['remote', 'add', 'origin', 'git@github.com:acme/widgets.git'])

  const commit = (index, { subject, body, files, author }) => {
    for (const [path, content] of Object.entries(files ?? {})) {
      const target = join(repo, path)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, content)
    }
    git(repo, ['add', '-A'])
    const date = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
    const message = body ? ['-m', subject, '-m', body] : ['-m', subject]
    git(
      repo,
      ['commit', '-q', '--allow-empty', ...message],
      {
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
        ...(author
          ? { GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email }
          : {}),
      }
    )
  }

  commit(0, { subject: 'chore: seed', files: { 'README.md': '# widgets\n' } })
  git(repo, ['tag', 'v1.0.0'])

  fixtures.forEach((fixture, index) => commit(index + 1, fixture))
  git(repo, ['tag', tag])
  return repo
}

function run(repo, args) {
  const result = spawnSync(process.execPath, [CLI, ...args, '--repo', repo], {
    cwd: repo,
    encoding: 'utf8',
  })
  return {
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    code: result.status ?? 1,
  }
}

function withRepo(fixtures, fn, options) {
  const repo = createRepo(fixtures, options)
  try {
    return fn(repo)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const sectionOrder = (markdown) =>
  [...markdown.matchAll(/^#{2,3} (.+)$/gm)].map((match) => match[1])

test('nextjs preset routes commits into label-equivalent sections', () => {
  withRepo(
    [
      {
        subject: 'feat(router): add parallel routes (#101)',
        files: { 'packages/next/src/router.ts': 'export {}\n' },
        author: { name: 'Alice', email: 'alice@example.com' },
      },
      {
        subject: 'docs: clarify caching behaviour (#102)',
        files: { 'docs/01-caching.md': '# caching\n' },
        author: { name: 'Bob', email: 'bob@example.com' },
      },
      {
        subject: 'add with-foo example (#103)',
        files: { 'examples/foo/package.json': '{}\n' },
        author: { name: 'Carol', email: 'carol@example.com' },
      },
      {
        subject: 'chore: bump lockfile (#104)',
        files: { 'pnpm-lock.yaml': 'lockfileVersion: 9\n' },
        author: { name: 'Dave', email: 'dave@example.com' },
      },
    ],
    (repo) => {
      const { stdout, code } = run(repo, ['--from', 'v1.0.0', '--no-links'])
      assert.equal(code, 0)
      assert.deepEqual(sectionOrder(stdout), [
        'Highlights',
        'Core Changes',
        'Documentation Changes',
        'Example Changes',
        'Misc Changes',
        'Credits',
      ])
      assert.match(stdout, /^- add parallel routes: #101$/m)
      assert.match(stdout, /^- clarify caching behaviour: #102$/m)
      assert.match(stdout, /^- add with-foo example: #103$/m)
      assert.match(stdout, /^- bump lockfile: #104$/m)
      assert.match(
        stdout,
        /Huge thanks to @Alice, @Bob, @Carol, and @Dave for helping!/
      )
    }
  )
})

test('entries link to pull requests and commits by default', () => {
  withRepo(
    [
      { subject: 'fix: linked change (#111)' },
      { subject: 'fix: unlinked change' },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0'])
      assert.match(
        stdout,
        /^- linked change: \[#111\]\(https:\/\/github\.com\/acme\/widgets\/pull\/111\)$/m
      )
      assert.match(
        stdout,
        /^- unlinked change \(\[[0-9a-f]{7}\]\(https:\/\/github\.com\/acme\/widgets\/commit\/[0-9a-f]{40}\)\)$/m
      )
      assert.match(stdout, /\[compare\]\(https:\/\/github\.com\/acme\/widgets\/compare\/v1\.0\.0\.\.\./)
    }
  )
})

test('breaking changes are detected from "!" and from the body footer', () => {
  withRepo(
    [
      {
        subject: 'feat(api)!: drop legacy config (#201)',
        files: { 'packages/next/src/config.ts': 'export {}\n' },
      },
      {
        subject: 'refactor: rename internals (#202)',
        body: 'BREAKING CHANGE: `next/legacy` is removed.',
        files: { 'packages/next/src/legacy.ts': 'export {}\n' },
      },
      {
        subject: 'fix: keep the old default (#203)',
        files: { 'packages/next/src/default.ts': 'export {}\n' },
      },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0', '--no-links'])
      const sections = sectionOrder(stdout)
      assert.equal(
        sections.indexOf('Breaking Changes'),
        sections.indexOf('Highlights') + 1
      )
      assert.match(stdout, /^- drop legacy config: #201$/m)
      assert.match(stdout, /^- rename internals: #202$/m)
      assert.match(stdout, /^- keep the old default: #203$/m)
      assert.equal(stdout.match(/^- /gm).length, 3)
    }
  )
})

test('conventional preset groups by commit type', () => {
  withRepo(
    [
      { subject: 'feat: add export command' },
      { subject: 'fix: handle empty input' },
      { subject: 'perf: cache manifest reads' },
      { subject: 'refactor: split parser' },
      { subject: 'test: cover empty input' },
      { subject: 'ci: cache pnpm store' },
    ],
    (repo) => {
      const { stdout } = run(repo, [
        '--preset',
        'conventional',
        '--from',
        'v1.0.0',
        '--no-links',
      ])
      assert.deepEqual(sectionOrder(stdout), [
        'Highlights',
        'Features',
        'Bug Fixes',
        'Performance',
        'Refactors',
        'Tests',
        'Build & CI',
        'Credits',
      ])
      assert.match(stdout, /^- add export command \([0-9a-f]{7}\)$/m)
    }
  )
})

test('release-body format matches the GitHub Release shape', () => {
  withRepo([{ subject: 'feat: add export command (#301)' }], (repo) => {
    const { stdout } = run(repo, [
      '--from',
      'v1.0.0',
      '--preset',
      'conventional',
      '--format',
      'release-body',
    ])
    assert.doesNotMatch(stdout, /^# /m)
    assert.doesNotMatch(stdout, /Highlights/)
    assert.match(stdout, /^### Features$/m)
    assert.match(stdout, /^- add export command: #301$/m)
  })
})

test('json format exposes structured sections', () => {
  withRepo(
    [
      {
        subject: 'feat(router): add parallel routes (#101)',
        files: { 'packages/next/src/router.ts': 'export {}\n' },
      },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0', '--format', 'json'])
      const model = JSON.parse(stdout)
      assert.equal(model.version, 'v1.1.0')
      assert.equal(model.total, 1)
      assert.equal(model.from, 'v1.0.0')
      assert.equal(model.sections[0].title, 'Core Changes')
      assert.equal(model.sections[0].entries[0].pr, 101)
      assert.equal(model.sections[0].entries[0].scope, 'router')
      assert.equal(
        model.sections[0].entries[0].link,
        'https://github.com/acme/widgets/pull/101'
      )
      assert.match(
        model.compareUrl,
        /^https:\/\/github\.com\/acme\/widgets\/compare\/v1\.0\.0\.\.\./
      )
    }
  )
})

test('duplicate PR numbers always collapse, duplicate titles only on request', () => {
  withRepo(
    [
      { subject: 'fix: backport alpha (#401)' },
      { subject: 'fix: backport alpha (#401)' },
      { subject: 'fix: backport alpha' },
      { subject: 'fix: backport beta' },
    ],
    (repo) => {
      const plain = run(repo, ['--from', 'v1.0.0', '--no-links'])
      assert.equal(plain.stdout.match(/^- /gm).length, 3)

      const deduped = run(repo, ['--from', 'v1.0.0', '--dedupe-titles', '--no-links'])
      assert.equal(deduped.stdout.match(/^- /gm).length, 2)
    }
  )
})

test('version-bump commits are skipped unless requested', () => {
  withRepo(
    [
      { subject: 'chore: release v1.1.0' },
      { subject: 'fix: real change (#881)' },
      { subject: 'v1.0.1' },
    ],
    (repo) => {
      const filtered = run(repo, ['--from', 'v1.0.0', '--no-links'])
      assert.equal(filtered.stdout.match(/^- /gm).length, 1)
      assert.match(filtered.stderr, /skipped 2 version-bump commit\(s\)/)

      const kept = run(repo, [
        '--from',
        'v1.0.0',
        '--no-links',
        '--keep-release-commits',
      ])
      assert.equal(kept.stdout.match(/^- /gm).length, 3)
    }
  )
})

test('bots are kept in sections but excluded from credits', () => {
  withRepo(
    [
      {
        subject: 'chore(deps): bump vite (#501)',
        author: {
          name: 'dependabot[bot]',
          email: '49699333+dependabot[bot]@users.noreply.github.com',
        },
      },
      {
        subject: 'fix: real change (#502)',
        author: { name: 'Erin', email: 'erin@example.com' },
      },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0', '--no-links'])
      assert.match(stdout, /bump vite: #501/)
      assert.match(stdout, /Huge thanks to @Erin for helping!/)
      assert.doesNotMatch(stdout, /dependabot/)
    }
  )
})

test('non-handle author names stay plain text', () => {
  withRepo(
    [
      {
        subject: 'fix: something (#601)',
        author: { name: 'Erin Lee', email: 'erin@example.com' },
      },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0'])
      assert.match(stdout, /Huge thanks to Erin Lee for helping!/)
    }
  )
})

test('two authors omit the Oxford comma', () => {
  withRepo(
    [
      { subject: 'fix: one (#701)', author: { name: 'Ann', email: 'ann@example.com' } },
      { subject: 'fix: two (#702)', author: { name: 'Ben', email: 'ben@example.com' } },
    ],
    (repo) => {
      const { stdout } = run(repo, ['--from', 'v1.0.0'])
      assert.match(stdout, /Huge thanks to @Ann and @Ben for helping!/)
    }
  )
})

test('--check exits 1 when the range holds no commits', () => {
  withRepo([{ subject: 'feat: initial' }], (repo) => {
    const { code, stderr } = run(repo, [
      '--from',
      'v1.1.0',
      '--to',
      'v1.1.0',
      '--check',
    ])
    assert.equal(code, 1)
    assert.match(stderr, /no releasable commits/)
  })
})

test('merge commits are ignored unless requested', () => {
  const repo = createRepo([{ subject: 'fix: real change (#801)' }])
  try {
    git(repo, ['checkout', '-q', '-b', 'side'])
    writeFileSync(join(repo, 'side.txt'), 'side\n')
    git(repo, ['add', '-A'])
    git(repo, ['commit', '-q', '-m', 'feat: side work (#802)'])
    git(repo, ['checkout', '-q', 'main'])
    git(repo, [
      'merge',
      '-q',
      '--no-ff',
      'side',
      '-m',
      'Merge pull request #803 from acme/side',
    ])

    // Both feature commits are reachable from HEAD; only the merge commit
    // itself is filtered out by default, because its diff restates its parent.
    const defaultRun = run(repo, ['--from', 'v1.0.0', '--no-links'])
    assert.match(defaultRun.stdout, /side work: #802/)
    assert.doesNotMatch(defaultRun.stdout, /Merge pull request #803/)
    assert.equal(defaultRun.stdout.match(/^- /gm).length, 2)

    const withMerges = run(repo, [
      '--from',
      'v1.0.0',
      '--include-merges',
      '--no-links',
    ])
    assert.match(withMerges.stdout, /Merge pull request #803/)
    assert.equal(withMerges.stdout.match(/^- /gm).length, 3)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('custom config overrides sections without touching the CLI', () => {
  withRepo(
    [
      {
        subject: 'feat: widget work (#901)',
        files: { 'packages/widget/a.ts': 'export {}\n' },
      },
    ],
    (repo) => {
      const configPath = join(repo, 'notes.config.json')
      writeFileSync(
        configPath,
        JSON.stringify({
          sections: [
            { key: 'widget', title: 'Widget', globs: ['packages/widget/**'] },
          ],
          fallback: { key: 'misc', title: 'Everything Else' },
          credits: { title: 'Credits', template: 'Contributed by {names}.' },
        }),
        'utf8'
      )
      const { stdout } = run(repo, [
        '--from',
        'v1.0.0',
        '--config',
        configPath,
        '--no-links',
      ])
      assert.match(stdout, /^## Widget$/m)
      assert.match(stdout, /Contributed by Fixture Bot\./)
      assert.doesNotMatch(stdout, /Core Changes/)
    }
  )
})

test('unknown preset and unresolved refs fail with exit code 2', () => {
  withRepo([{ subject: 'fix: x (#951)' }], (repo) => {
    assert.equal(run(repo, ['--from', 'v1.0.0', '--preset', 'nope']).code, 2)
    assert.equal(run(repo, ['--from', 'v9.9.9']).code, 2)
  })
})
