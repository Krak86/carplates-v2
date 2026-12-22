import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { demoFeeds, HISTORY_STEPS, NOT_SYNCED, SOURCES, sourcesOf } from './sources.js'
import { ROOT_DIR } from './paths.js'

const rootScripts = Object.keys(
  (JSON.parse(readFileSync(join(ROOT_DIR, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts
)

describe('sources manifest', () => {
  it('has unique ids', () => {
    const ids = [...SOURCES, ...HISTORY_STEPS].map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('names only root scripts that exist', () => {
    const all = [...SOURCES, ...HISTORY_STEPS]
    expect(all.filter(s => !rootScripts.includes(s.covers)).map(s => s.covers)).toEqual([])
    const exportScripts = SOURCES.flatMap(s => (s.exportScript ? [s.exportScript] : []))
    expect(exportScripts.filter(s => !rootScripts.includes(s))).toEqual([])
    expect(Object.keys(NOT_SYNCED).filter(s => !rootScripts.includes(s))).toEqual([])
  })

  it('covers every root ingest script or says why not (add a new one to SOURCES or NOT_SYNCED)', () => {
    const covered = new Set(SOURCES.map(s => s.covers))
    const ingestScripts = rootScripts.filter(s => s.startsWith('ingest') && !s.endsWith(':csv'))
    expect(ingestScripts.filter(s => !covered.has(s) && !(s in NOT_SYNCED))).toEqual([])
  })

  it('does not list a script both as synced and as not synced', () => {
    const covered = new Set(SOURCES.map(s => s.covers))
    expect(Object.keys(NOT_SYNCED).filter(s => covered.has(s))).toEqual([])
  })

  it('keeps the registry first and gives every demo feed a keyless, short job', () => {
    expect(SOURCES[0]?.group).toBe('registry')
    expect(sourcesOf('registry')).toHaveLength(1)
    const demo = demoFeeds()
    expect(demo.length).toBeGreaterThan(0)
    expect(demo.every(s => s.group === 'feeds' && s.timeoutMin <= 45)).toBe(true)
  })

  it('runs theft-stats after wanted, which it reads', () => {
    const feeds = sourcesOf('feeds').map(s => s.id)
    expect(feeds.indexOf('theft-stats')).toBeGreaterThan(feeds.indexOf('wanted'))
  })
})
