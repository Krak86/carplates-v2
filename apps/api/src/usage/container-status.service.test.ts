import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Env } from '@/env.js'

const env = vi.hoisted(() => ({ CONTAINER_STATUS_FILE: undefined as string | undefined }))
vi.mock(import('@/env.js'), () => ({ loadEnv: () => env as unknown as Env }))

const { ContainerStatusService } = await import('./container-status.service.js')

const report = {
  checkedAt: '2026-01-01T00:00:00Z',
  ok: false,
  services: [
    {
      service: 'redis',
      image: 'redis:1.2.3',
      state: 'exited',
      health: null,
      startedAt: null,
      restarts: 2,
      expected: true,
      ok: false
    }
  ]
}

let dir = ''

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'containers-'))
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function read(content: string | null): Promise<unknown> {
  env.CONTAINER_STATUS_FILE = path.join(dir, content === null ? 'absent.json' : 'containers.json')
  if (content !== null) await writeFile(env.CONTAINER_STATUS_FILE, content)
  return new ContainerStatusService().read()
}

describe('ContainerStatusService', () => {
  it('returns the report of the host script', async () => {
    expect(await read(JSON.stringify(report))).toEqual(report)
  })

  it.each([
    ['a missing file', null],
    ['broken JSON', '{'],
    ['another shape', '{"ok":true}']
  ])('answers null for %s', async (_name, content) => {
    expect(await read(content)).toBeNull()
  })

  it('answers null when the variable is unset', async () => {
    env.CONTAINER_STATUS_FILE = undefined
    expect(await new ContainerStatusService().read()).toBeNull()
  })
})
