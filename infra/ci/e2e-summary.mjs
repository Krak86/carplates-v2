// Playwright result in the run summary (ci.yml `integration`). Reads the JSON report written by the `json` reporter.
//   node infra/ci/e2e-summary.mjs <report.json>      appends to $GITHUB_STEP_SUMMARY (stdout when unset)
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const file = process.argv[2]
const lines = ['### e2e (Playwright)']

if (!file || !existsSync(file)) {
  lines.push('No JSON report (the run stopped before Playwright finished).')
} else {
  const report = JSON.parse(readFileSync(file, 'utf8'))
  const { expected = 0, unexpected = 0, flaky = 0, skipped = 0, duration = 0 } = report.stats ?? {}
  lines.push('| passed | failed | flaky | skipped | time |', '| --- | --- | --- | --- | --- |')
  lines.push(`| ${expected} | ${unexpected} | ${flaky} | ${skipped} | ${(duration / 1000).toFixed(0)} s |`)

  // Failed and flaky tests by title + project (a flaky one passed only on retry, so it still deserves a look).
  const bad = []
  const walk = (suite, trail) => {
    const path = suite.title ? [...trail, suite.title] : trail
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        if (t.status === 'unexpected' || t.status === 'flaky')
          bad.push(`- ${t.status}: \`${t.projectName}\` ${[...path, spec.title].join(' › ')}`)
      }
    }
    for (const child of suite.suites ?? []) walk(child, path)
  }
  for (const suite of report.suites ?? []) walk(suite, [])
  if (bad.length) lines.push('', ...bad, '', 'Traces are in the `playwright-report` artifact.')
}

const out = lines.join('\n') + '\n'
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out)
else process.stdout.write(out)
