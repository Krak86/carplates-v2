import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { printContract } from './print-schema.js'

const target = join(import.meta.dirname, '../../../../packages/graphql/schema.graphql')
const printed = printContract()

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== printed) {
    process.stderr.write(
      'packages/graphql/schema.graphql is out of date: run `pnpm --filter @carplates/api graphql:schema`' + '\n'
    )
    process.exit(1)
  }
} else {
  writeFileSync(target, printed)
  process.stdout.write(`wrote ${target}` + '\n')
}
