import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { COMPOSE_DEV, ROOT_DIR } from './paths.js'

/** The local demo WordPress is only a copy of production while it runs the same images. */
const images = (file: string): string[] =>
  [...readFileSync(join(ROOT_DIR, file), 'utf8').matchAll(/image: ((?:wordpress|mariadb|caddy):\S+)/g)]
    .map(m => m[1] ?? '')
    .sort()

describe('local WordPress images', () => {
  it('match docker-compose.prod.yml, tag and digest', () => {
    const local = images(COMPOSE_DEV)
    expect(local).toHaveLength(4)
    expect(local).toEqual(images('infra/docker-compose.prod.yml'))
  })
})
