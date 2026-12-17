import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// graphql 17 ships an ESM and a CJS build; under vitest Pothos and `printSchema` can load different ones. A child process
// loads them the way production does, so the snapshot check runs in plain Node.
describe('packages/graphql/schema.graphql', () => {
  it('is up to date with the schema built in code (run `pnpm --filter @carplates/api graphql:schema`)', () => {
    const run = (): Buffer =>
      execFileSync(process.execPath, ['--import', 'tsx', join(import.meta.dirname, 'print-schema-cli.ts'), '--check'], {
        stdio: 'pipe'
      })
    expect(run).not.toThrow()
  }, 30_000)
})
