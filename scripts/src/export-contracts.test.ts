import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { CONTRACTS_DIR, contractFiles } from './export-contracts.js'

const STALE = 'stale contracts: run `pnpm export:contracts` and commit the result'

describe('committed contracts', () => {
  it('has exactly the exported files', async () => {
    expect((await readdir(CONTRACTS_DIR)).sort(), STALE).toEqual([...contractFiles().keys()].sort())
  })

  it.each([...contractFiles()])('%s matches the shared schema', async (file, content) => {
    expect(await readFile(join(CONTRACTS_DIR, file), 'utf8'), STALE).toBe(content)
  })
})
