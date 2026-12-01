import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { test as base, expect } from '@playwright/test'

/**
 * The site CSP is set by Caddy (`infra/Caddyfile`), not the api, so the e2e server sends none. Rebuild the enforced header from the
 * Caddyfile's own `csp_site_*` rows and inject it into every document response: a regression in the app (e.g. `eval` from a Zod
 * JIT chunk, an inline script, a new third-party host) then fails here instead of only in production.
 * Left out: `upgrade-insecure-requests` (the local server is http) and `report-uri` (nothing to report to).
 */
const caddyfile = readFileSync(fileURLToPath(new URL('../../infra/Caddyfile', import.meta.url)), 'utf8')
const LOCAL_ONLY = new Set(['csp_site_upgrade_insecure', 'csp_site_report_uri'])
export const siteCsp = [...caddyfile.matchAll(/^\s*(csp_site_[a-z_]+)\s+"([^"]*)"\s*$/gm)]
  .filter(m => !LOCAL_ONLY.has(m[1] as string))
  .map(m => m[2])
  .join('; ')

export type PageProblems = {
  consoleErrors: string[]
  pageErrors: string[]
  /** `securitypolicyviolation` events seen so far (also logged as console errors by the browser). */
  cspViolations: () => Promise<string[]>
}

export const test = base.extend<{ problems: PageProblems }>({
  problems: async ({ page }, use) => {
    const problems: PageProblems = {
      consoleErrors: [],
      pageErrors: [],
      cspViolations: () => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
    }

    await page.route('**/*', async route => {
      if (route.request().resourceType() !== 'document') return route.continue()
      const response = await route.fetch()
      await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': siteCsp } })
    })

    await page.addInitScript(() => {
      const w = window as unknown as { __csp: string[] }
      w.__csp = []
      document.addEventListener('securitypolicyviolation', e => {
        w.__csp.push(
          `${e.violatedDirective} blocked ${e.blockedURI || 'inline/eval'} (${e.sourceFile}:${e.lineNumber})`
        )
      })
    })

    page.on('console', msg => {
      if (msg.type() === 'error') problems.consoleErrors.push(msg.text())
    })
    page.on('pageerror', err => problems.pageErrors.push(err.message))

    await use(problems)
  }
})

export { expect }
