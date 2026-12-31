import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { ADMIN_APPS } from './apps'
import { CATALOG, catalogId } from './catalog'

const INFRA = path.resolve(import.meta.dirname, '../../../../../../infra')

/** Keys two spaces deep inside the top-level `services:` block. */
function composeServices(file: string): string[] {
  const text = readFileSync(path.join(INFRA, file), 'utf8').replaceAll('\r', '')
  const block = text.split(/^services:\n/m)[1]?.split(/^[a-z]/m)[0] ?? ''
  return [...block.matchAll(/^ {2}([a-z][a-z0-9-]*):$/gm)].map(m => m[1]!)
}

describe('container catalog', () => {
  const files = ['docker-compose.prod.yml', 'docker-compose.yml', 'docker-compose.alpr.yml', 'docker-compose.asr.yml']

  it('describes every compose service and nothing else', () => {
    const inCompose = new Set(files.flatMap(composeServices).map(catalogId))
    expect([...inCompose].sort()).toEqual(CATALOG.map(e => e.id).sort())
  })

  it('marks what production does not have as local', () => {
    const prod = new Set(composeServices('docker-compose.prod.yml').map(catalogId))
    expect(CATALOG.filter(e => e.where === 'local').map(e => e.id)).toEqual(
      CATALOG.filter(e => !prod.has(e.id)).map(e => e.id)
    )
  })

  it('lists only known images for the admin apps', () => {
    const ids = new Set(CATALOG.map(e => e.id))
    expect(ADMIN_APPS.flatMap(app => app.images).filter(id => !ids.has(id))).toEqual([])
  })

  it('lists only known images for the external dashboards', () => {
    const file = path.resolve(INFRA, '../apps/api/src/features/admin-links.ts')
    const lists = [...readFileSync(file, 'utf8').matchAll(/images: \[([^\]]*)\]/g)]
    const used = lists.flatMap(m => [...m[1]!.matchAll(/'([^']+)'/g)].map(x => x[1]!))
    const ids = new Set(CATALOG.map(e => e.id))
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter(id => !ids.has(id))).toEqual([])
  })

  it('links only known services', () => {
    const ids = new Set(CATALOG.map(e => e.id))
    expect(CATALOG.flatMap(e => e.talksTo).filter(id => !ids.has(id))).toEqual([])
  })
})
