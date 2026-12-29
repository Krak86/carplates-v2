/**
 * Writes `contracts/schemas/*.json`: JSON Schemas of the shared Zod schemas the non-TypeScript services read in their tests
 * (docs/stack-expansion-plan.md, step 9.1). TypeScript stays the source of truth: never edit the JSON by hand.
 * The files are committed and `export-contracts.test.ts` (part of `pnpm test`, so CI) fails when they are stale.
 *
 *   pnpm export:contracts
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  apiErrorSchema,
  bodySuggestionsResponseSchema,
  brandSuggestionsResponseSchema,
  dataVersionResponseSchema,
  modelSuggestionsResponseSchema,
  operSuggestionsResponseSchema,
  partnerKeyCreatedResponseSchema,
  partnerKeyCreateRequestSchema,
  partnerKeyListResponseSchema,
  partnerUsageResponseSchema,
  plateHistoryResponseSchema,
  plateLookupResponseSchema,
  searchResponseSchema,
  statsFieldResponseSchema,
  statsResponseSchema,
  vinDecodeResponseSchema
} from '@carplates/shared'
import { z } from 'zod'

export const CONTRACTS_DIR = join(import.meta.dirname, '..', '..', 'contracts', 'schemas')

/** File name (without `.json`) → schema. A new contract is one line here. */
const CONTRACTS: Record<string, z.ZodType> = {
  'api-error': apiErrorSchema,
  'body-suggestions-response': bodySuggestionsResponseSchema,
  'brand-suggestions-response': brandSuggestionsResponseSchema,
  'data-version-response': dataVersionResponseSchema,
  'model-suggestions-response': modelSuggestionsResponseSchema,
  'oper-suggestions-response': operSuggestionsResponseSchema,
  'partner-key-create-request': partnerKeyCreateRequestSchema,
  'partner-key-created-response': partnerKeyCreatedResponseSchema,
  'partner-key-list-response': partnerKeyListResponseSchema,
  'partner-usage-response': partnerUsageResponseSchema,
  'plate-history-response': plateHistoryResponseSchema,
  'plate-lookup-response': plateLookupResponseSchema,
  'search-response': searchResponseSchema,
  'stats-field-response': statsFieldResponseSchema,
  'stats-response': statsResponseSchema,
  'vin-decode-response': vinDecodeResponseSchema
}

/** File name → exact file content. Throws on a schema JSON Schema cannot express (a date, a transform). */
export function contractFiles(): Map<string, string> {
  return new Map(
    Object.entries(CONTRACTS).map(([name, schema]) => [
      `${name}.json`,
      JSON.stringify(z.toJSONSchema(schema), null, 2) + '\n'
    ])
  )
}

async function main(): Promise<void> {
  const files = contractFiles()
  await mkdir(CONTRACTS_DIR, { recursive: true })
  // The folder is generated as a whole, so a dropped or renamed contract leaves no stale file behind.
  for (const file of await readdir(CONTRACTS_DIR)) if (!files.has(file)) await rm(join(CONTRACTS_DIR, file))
  for (const [file, content] of files) await writeFile(join(CONTRACTS_DIR, file), content)
  console.log(`Wrote ${files.size} schemas to ${CONTRACTS_DIR}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err: unknown) => {
    console.error(err)
    process.exitCode = 1
  })
}
