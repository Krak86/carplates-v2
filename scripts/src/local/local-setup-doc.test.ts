import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROOT_DIR } from './paths.js'
import { HISTORY_STEPS, NOT_SYNCED, SOURCES } from './sources.js'

/**
 * `docs/local-setup.md` is the one inventory of every env variable, GitHub secret / variable and sync source. These tests fail when a new one is added
 * without a line in that page (the `vps-deploy-change` skill says where it goes).
 */

const read = (rel: string): string => readFileSync(join(ROOT_DIR, rel), 'utf8')
const doc = read('docs/local-setup.md')
const mentioned = (name: string): boolean =>
  new RegExp(`(?<![A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\:]/g, '\\$&')}(?![A-Za-z0-9_])`).test(doc)
const missing = (names: Iterable<string>): string[] => [...new Set(names)].filter(n => !mentioned(n)).sort()

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? (f === 'node_modules' ? [] : walk(p)) : [p]
  })
}

describe('docs/local-setup.md inventory', () => {
  it('lists every GitHub secret and variable the workflows read', () => {
    const names: string[] = []
    for (const f of readdirSync(join(ROOT_DIR, '.github/workflows')).filter(n => n.endsWith('.yml'))) {
      for (const m of read(`.github/workflows/${f}`).matchAll(/\b(?:secrets|vars)\.([A-Z][A-Z0-9_]*)/g))
        if (m[1] && m[1] !== 'GITHUB_TOKEN') names.push(m[1])
    }
    expect(names.length).toBeGreaterThan(50)
    expect(missing(names)).toEqual([])
  })

  it('lists every API env variable (apps/api/src/env.ts)', () => {
    const names = [...read('apps/api/src/env.ts').matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm)].map(m => m[1] ?? '')
    expect(names.length).toBeGreaterThan(60)
    expect(missing(names)).toEqual([])
  })

  it('lists every landing build variable (apps/landing/src/env.ts)', () => {
    const names = [...read('apps/landing/src/env.ts').matchAll(/^ {4}([A-Z][A-Z0-9_]+):/gm)].map(m => m[1] ?? '')
    expect(names.length).toBeGreaterThan(5)
    expect(missing(names)).toEqual([])
  })

  it('lists every console env variable (apps/console/src/lib/env.ts)', () => {
    const names = [...read('apps/console/src/lib/env.ts').matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm)].map(m => m[1] ?? '')
    expect(names.length).toBeGreaterThan(6)
    expect(missing(names)).toEqual([])
  })

  it('lists every VITE_ variable the web app reads', () => {
    const names: string[] = []
    for (const f of walk(join(ROOT_DIR, 'apps/web/src')).filter(p => /\.(ts|tsx)$/.test(p) && !/\.test\./.test(p)))
      for (const m of readFileSync(f, 'utf8').matchAll(/\b(VITE_[A-Z0-9_]+)\b/g)) if (m[1]) names.push(m[1])
    expect(names.length).toBeGreaterThan(3)
    // VITE_GIT_SHA is set by CI, not by hand: it is documented in the same section.
    expect(missing(names)).toEqual([])
  })

  it('lists every sync source, backfill and not-synced script', () => {
    expect(missing([...SOURCES, ...HISTORY_STEPS].map(s => s.id))).toEqual([])
    expect(missing(Object.keys(NOT_SYNCED))).toEqual([])
  })
})
