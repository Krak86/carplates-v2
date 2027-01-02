/**
 * `pnpm ai:check [--out report.md]` - compares every AI model / engine pin with its upstream and prints a report.
 * Changes nothing. Optional env: GITHUB_TOKEN (anonymous GitHub calls run out fast), GEMINI_API_KEY (lists Gemini models).
 * Exits non-zero only when a pin cannot be read from the repo; a failed lookup is a row that says "unknown".
 */
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { createHttp } from './ai-check-http.js'
import { readPins } from './ai-check-pins.js'
import { renderReport } from './ai-check-report.js'
import { checkPin, sileroRow, type Row } from './ai-check-upstream.js'

const root = join(import.meta.dirname, '..', '..')
const { values } = parseArgs({
  args: process.argv.slice(2).filter(a => a !== '--'),
  options: { out: { type: 'string' } }
})

const http = createHttp({ githubToken: process.env['GITHUB_TOKEN'], geminiKey: process.env['GEMINI_API_KEY'] })
const rows: Row[] = []
// One at a time: the upstream limits are low and a weekly report is in no hurry.
for (const pin of readPins(root)) rows.push(await checkPin(http, pin))
rows.push(await sileroRow(http))

const report = renderReport(rows, new Date().toISOString().slice(0, 10))
console.log(report)
// `pnpm` runs the script in scripts/: a relative --out means "from where the command was typed".
if (values.out) writeFileSync(resolve(process.env['INIT_CWD'] ?? process.cwd(), values.out), report)
