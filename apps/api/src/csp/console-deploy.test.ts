import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string): string =>
  readFileSync(resolve(__dirname, '../../../..', path), 'utf8').replaceAll('\r\n', '\n')

describe('console deploy workflow and scripts', () => {
  const workflow = read('.github/workflows/deploy-console.yml')
  const deploy = read('.github/workflows/deploy.yml')
  const envWriter = read('infra/ci/sync-console-env.sh')
  const script = read('infra/vps/deploy-console.sh')

  const jobs = deploy.split(/\n {2}(?=[a-z-]+:\n)/)
  const needs = (name: string): string =>
    /needs:\s*\[([^\]]*)\]/.exec(jobs.find(j => j.startsWith(`${name}:`)) ?? '')?.[1] ?? ''

  it('the deploy job is bound to the production Environment (the secrets are Environment-scoped)', () => {
    const job = workflow.slice(workflow.indexOf('\n  deploy:'))
    expect(job).toMatch(/^\s*environment: production\b/m)
  })

  it('the workflow passes every input the env-file writer requires, and the preview token stays optional', () => {
    const required = /required=\(([^)]*)\)/.exec(envWriter)?.[1]?.split(/\s+/).filter(Boolean) ?? []
    expect(required).toHaveLength(4)
    expect(required).not.toContain('CONSOLE_CMS_PREVIEW_TOKEN')
    for (const name of [...required, 'CONSOLE_CMS_PREVIEW_TOKEN'])
      expect(workflow, name).toContain(`${name}: \${{ secrets.${name} }}`)
  })

  it('writes every name env.ts reads that compose does not set', () => {
    const env = read('apps/console/src/lib/env.ts')
    const compose = read('infra/docker-compose.prod.yml')
    const service = compose.slice(compose.indexOf('\n  console:'), compose.indexOf('\n  ingest:'))
    const names = [...env.matchAll(/^ {2}([A-Z_]+): z/gm)].map(m => m[1] ?? '')
    expect(names.length).toBeGreaterThan(6)
    for (const name of names) {
      const fromCompose = new RegExp(`^\\s*${name}: `, 'm').test(service)
      const fromFile = envWriter.includes(`'${name}=%s\\n'`) || envWriter.includes(`emit ${name}`)
      expect(fromCompose || fromFile, name).toBe(true)
    }
  })

  it('deploy.yml deploys the console last, so a console failure blocks nothing', () => {
    expect(needs('deploy-console')).toContain('deploy-api')
    expect(needs('deploy-console')).toContain('deploy-cms')
    for (const job of ['deploy-api', 'deploy-ingest', 'deploy-alpr', 'deploy-web', 'deploy-cms']) {
      expect(needs(job), job).toContain('build-console')
      expect(needs(job), job).not.toContain('deploy-console')
    }
  })

  it('console changes trigger a deploy and the manual run offers a console component', () => {
    expect(deploy).toContain("- 'apps/console/**'")
    expect(deploy).toMatch(/options: \[[^\]]*\bconsole\b/)
    expect(read('infra/ci/detect-changes.sh')).toMatch(/\^\(apps\/console\/\|/)
  })

  it('deploy-console.sh refuses to start without the env file and prunes old images', () => {
    expect(script.indexOf('[ -s "$ENV_FILE" ]')).toBeGreaterThan(-1)
    expect(script.indexOf('[ -s "$ENV_FILE" ]')).toBeLessThan(script.indexOf('set_env CONSOLE_TAG'))
    expect(script).toContain('wait_healthy console')
    expect(script).toContain('prune_images')
  })
})
