// Severity gate for `npm audit --json` of an app with its own npm lockfile (apps/cms, outside pnpm): High / Critical advisories block,
// unless the advisory id is listed in the app's osv-scanner.toml (`[[IgnoredVulns]]` with `id` and an `ignoreUntil` date), the same file
// osv-scanner reads, so one accepted-risk list serves both scanners. An entry past its `ignoreUntil` blocks again.
// Usage: node infra/ci/npm-audit-gate.mjs audit.json apps/cms/osv-scanner.toml
import { readFileSync } from 'node:fs'

const [auditPath, ignorePath] = process.argv.slice(2)
if (!auditPath || !ignorePath) {
  console.error('usage: npm-audit-gate.mjs <audit.json> <osv-scanner.toml>')
  process.exit(2)
}

const BLOCKING = new Set(['high', 'critical'])
const today = new Date().toISOString().slice(0, 10)

const ignored = new Map()
for (const block of readFileSync(ignorePath, 'utf8').split('[[IgnoredVulns]]').slice(1)) {
  const id = /^id\s*=\s*"([^"]+)"/m.exec(block)?.[1]
  const until = /^ignoreUntil\s*=\s*(\d{4}-\d{2}-\d{2})/m.exec(block)?.[1]
  if (id) ignored.set(id, until ?? '')
}

const report = JSON.parse(readFileSync(auditPath, 'utf8'))
if (report.error) {
  console.error(`npm audit failed: ${report.error.summary ?? JSON.stringify(report.error)}`)
  process.exit(2)
}

const advisories = new Map()
for (const vulnerability of Object.values(report.vulnerabilities ?? {})) {
  for (const via of vulnerability.via ?? []) {
    if (typeof via === 'object' && BLOCKING.has(via.severity)) advisories.set(via.url, via)
  }
}

const blocking = []
for (const [url, via] of advisories) {
  const id = url.split('/').pop()
  const until = ignored.get(id)
  const line = `${via.name} ${via.range}: ${via.title} (${url})`
  if (until === undefined) blocking.push(`ERROR not accepted: ${line}`)
  else if (until === '' || until < today)
    blocking.push(`ERROR acceptance of ${id} expired (${until || 'no ignoreUntil'}): ${line}`)
  else console.log(`accepted until ${until}: ${line}`)
}
for (const line of blocking) console.log(line)
console.log(`npm audit gate: ${blocking.length} blocking, ${advisories.size - blocking.length} accepted`)
process.exit(blocking.length ? 1 : 0)
