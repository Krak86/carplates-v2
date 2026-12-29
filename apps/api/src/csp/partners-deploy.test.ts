import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string): string =>
  readFileSync(resolve(__dirname, '../../../..', path), 'utf8').replaceAll('\r\n', '\n')

describe('partner portal deploy workflow and scripts', () => {
  const workflow = read('.github/workflows/deploy-partners.yml')
  const deploy = read('.github/workflows/deploy.yml')
  const script = read('infra/vps/deploy-partners.sh')

  const jobs = deploy.split(/\n {2}(?=[a-z-]+:\n)/)
  const needs = (name: string): string[] =>
    (/needs:\s*\[([^\]]*)\]/.exec(jobs.find(j => j.startsWith(`${name}:`)) ?? '')?.[1] ?? '')
      .split(',')
      .map(n => n.trim())

  it('builds from services/dotnet and deploys in the production Environment', () => {
    expect(workflow).toMatch(/^\s*context: services\/dotnet$/m)
    expect(workflow.slice(workflow.indexOf('\n  deploy:'))).toMatch(/^\s*environment: production\b/m)
  })

  it('deploy.yml deploys the portal last, so its failure blocks nothing', () => {
    for (const job of [
      'deploy-api',
      'deploy-ingest',
      'deploy-alpr',
      'deploy-web',
      'deploy-cms',
      'deploy-console',
      'deploy-wp'
    ]) {
      expect(needs(job), job).toContain('build-partners')
      expect(needs(job), job).not.toContain('deploy-partners')
      expect(needs('deploy-partners')).toContain(job)
    }
  })

  it('portal changes trigger a deploy and the manual run offers a partners component', () => {
    expect(deploy).toContain("- 'services/dotnet/**'")
    expect(deploy).toMatch(/options: \[[^\]]*\bpartners\b/)
    expect(read('infra/ci/detect-changes.sh')).toContain('partners) partners=true')
  })

  it('every deploy script can parse the compose file, and the image is scanned', () => {
    expect(read('infra/vps/lib.sh')).toMatch(/for _k in .*\bPARTNERS_TAG\b/)
    for (const file of ['security-images', 'verify-release'])
      expect(read(`.github/workflows/${file}.yml`), file).toMatch(/image: \[.*\bcarsua-partners\b.*\]/)
    expect(script).toContain('wait_healthy partners')
    expect(script).toContain('prune_images')
  })
})
