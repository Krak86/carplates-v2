import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Guards the production wiring of the Strapi CMS (Phase 3 step 3.8): the compose service, the deploy script and workflow, and the
// env-file writer have to agree on names, or the first deploy fails on the VPS instead of in CI.
const root = join(import.meta.dirname, '../../../..')
const read = (path: string): string => readFileSync(join(root, path), 'utf8')

const compose = read('infra/docker-compose.prod.yml')
// The service block runs from `  cms:` to the next top-level comment or service (both at two spaces of indent).
const cms = /\n {2}cms:\n([\s\S]*?)(?=\n {2}# |\n {2}[a-z-]+:\n)/.exec(compose)?.[1] ?? ''

describe('docker-compose.prod.yml cms service', () => {
  it('exists and runs a SHA-tagged image that must be set (no latest, no floating tag)', () => {
    expect(cms).not.toBe('')
    expect(cms).toContain('image: ghcr.io/${GH_OWNER}/carsua-cms:${CMS_TAG:?CMS_TAG not set}')
  })

  it('is read-only with tmpfs for the Strapi cache and the (never used) local upload folder', () => {
    expect(cms).toMatch(/^\s*read_only: true$/m)
    expect(cms).toMatch(/- \/tmp:size=(\d+)m/)
    expect(Number(/- \/tmp:size=(\d+)m/.exec(cms)?.[1])).toBeLessThanOrEqual(96)
    expect(cms).toContain('- /app/.tmp')
    expect(cms).toContain('- /app/public/uploads')
  })

  it('stores media in R2 (a half-set R2 refuses to boot, never falls back to the disk)', () => {
    expect(cms).toMatch(/^\s*UPLOAD_PROVIDER: aws-s3$/m)
  })

  it('uses its own database and role, with a pool that fits the role CONNECTION LIMIT 20', () => {
    expect(cms).toMatch(/^\s*DATABASE_NAME: strapi$/m)
    expect(cms).toMatch(/^\s*DATABASE_USERNAME: strapi$/m)
    const max = Number(/^\s*DATABASE_POOL_MAX: '(\d+)'$/m.exec(cms)?.[1])
    expect(max).toBeGreaterThan(0)
    expect(max).toBeLessThanOrEqual(4)
  })

  it('keeps every secret out of the compose file (they come from env/cms.env)', () => {
    expect(cms).toContain('../env/cms.env')
    for (const name of [
      'DATABASE_PASSWORD',
      'APP_KEYS',
      'API_TOKEN_SALT',
      'ADMIN_JWT_SECRET',
      'JWT_SECRET',
      'ENCRYPTION_KEY'
    ])
      expect(cms, name).not.toMatch(new RegExp(`^\\s*${name}:`, 'm'))
  })

  it('is internal only (no published ports) and hardened like the other services', () => {
    expect(cms).not.toMatch(/^\s*ports:/m)
    expect(cms).toMatch(/^\s*cap_drop: \[ALL\]$/m)
    expect(cms).toContain('no-new-privileges:true')
    expect(cms).toMatch(/^\s*stop_grace_period: \d+s$/m)
    expect(cms).toMatch(/^\s*mem_limit: \d+m$/m)
    expect(cms).toMatch(/^\s*networks: \[edge, backend\]$/m)
    expect(cms).toContain('logging: *logging')
  })

  it('lib.sh seeds the CMS_TAG placeholder so every other deploy can still parse the compose file', () => {
    expect(read('infra/vps/lib.sh')).toMatch(/for _k in [^;]*\bCMS_TAG\b/)
  })
})

describe('CMS deploy workflow and scripts', () => {
  const workflow = read('.github/workflows/deploy-cms.yml')
  const deploy = read('.github/workflows/deploy.yml')
  const envWriter = read('infra/ci/sync-cms-env.sh')

  it('the deploy job is bound to the production Environment (the secrets are Environment-scoped)', () => {
    const job = workflow.slice(workflow.indexOf('\n  deploy:'))
    expect(job).toMatch(/^\s*environment: production\b/m)
  })

  it('the workflow passes every input the env-file writer requires', () => {
    const list = /required=\(([^)]*)\)/.exec(envWriter)?.[1] ?? ''
    const names = list.split(/\s+/).filter(Boolean)
    expect(names.length).toBeGreaterThan(8)
    for (const name of names)
      expect(workflow, name).toMatch(new RegExp(`^\\s*${name}: \\$\\{\\{ (secrets|vars)\\.`, 'm'))
  })

  it('the container env names drop the STRAPI_ prefix that the GitHub names carry', () => {
    for (const [github, container] of [
      ['STRAPI_APP_KEYS', 'APP_KEYS'],
      ['STRAPI_API_TOKEN_SALT', 'API_TOKEN_SALT'],
      ['STRAPI_ADMIN_JWT_SECRET', 'ADMIN_JWT_SECRET'],
      ['STRAPI_TRANSFER_TOKEN_SALT', 'TRANSFER_TOKEN_SALT'],
      ['STRAPI_JWT_SECRET', 'JWT_SECRET'],
      ['STRAPI_ENCRYPTION_KEY', 'ENCRYPTION_KEY'],
      ['STRAPI_DB_PASSWORD', 'DATABASE_PASSWORD']
    ] as const)
      expect(envWriter, container).toContain(`printf '${container}=%s\\n' "$${github}"`)
  })

  it('the Pages deploy hook is optional: passed through, validated, and the hooks flag is written only when it is set', () => {
    // Not in `required=(...)`: a CMS deploy before the Pages project exists must still work (hooks stay off).
    const required = /required=\(([^)]*)\)/.exec(envWriter)?.[1] ?? ''
    expect(required).not.toContain('CMS_HOOK_PAGES_URL')
    expect(workflow).toMatch(/^\s*CMS_HOOK_PAGES_URL: \$\{\{ secrets\.CMS_HOOK_PAGES_URL \}\}$/m)
    expect(envWriter).toContain('must be an https URL with a path')
    const guarded =
      /if \[ -n "\$hooks_url" \]; then\n\s*printf 'CMS_PUBLISH_HOOKS=true\\n'\n\s*printf 'CMS_HOOK_PAGES_URL=%s\\n' "\$hooks_url"\n\s*fi/
    expect(envWriter).toMatch(guarded)
    // The Next endpoint (phase 6) is not wired by this step.
    expect(envWriter).not.toContain('CMS_HOOK_NEXT')
  })

  it('reuses the existing R2_ENDPOINT secret for the CMS endpoint', () => {
    expect(workflow).toMatch(/^\s*CMS_R2_ENDPOINT: \$\{\{ secrets\.R2_ENDPOINT \}\}$/m)
  })

  it('deploy.yml builds the CMS with everything else but deploys it last, so a CMS failure blocks nothing', () => {
    const jobs = deploy.split(/\n {2}(?=[a-z-]+:\n)/)
    const needs = (name: string): string =>
      /needs:\s*\[([^\]]*)\]/.exec(jobs.find(j => j.startsWith(`${name}:`)) ?? '')?.[1] ?? ''
    expect(needs('deploy-cms')).toContain('deploy-web')
    for (const job of ['deploy-api', 'deploy-ingest', 'deploy-alpr', 'deploy-web', 'deploy-cms'])
      expect(needs(job), job).toContain('build-cms')
    for (const job of ['deploy-api', 'deploy-ingest', 'deploy-alpr', 'deploy-web'])
      expect(needs(job), job).not.toContain('deploy-cms')
  })

  it('apps/cms changes trigger a deploy and the manual run offers a cms component', () => {
    expect(deploy).toContain("- 'apps/cms/**'")
    expect(deploy).toMatch(/options: \[[^\]]*\bcms\b/)
    expect(read('infra/ci/detect-changes.sh')).toMatch(/\^\(apps\/cms\/\|/)
  })

  it('deploy-cms.sh creates the database role before it starts the container, without the password on a command line', () => {
    const script = read('infra/vps/deploy-cms.sh')
    expect(script.indexOf('init-strapi.sh')).toBeGreaterThan(-1)
    expect(script.indexOf('init-strapi.sh')).toBeLessThan(script.indexOf('set_env CMS_TAG'))
    expect(script).toContain('prune_images')
    expect(script).not.toMatch(/exec[^\n]*(-e|--env)[^\n]*STRAPI_DB_PASSWORD/)
  })
})

describe('backup.sh covers the CMS database', () => {
  const backup = read('infra/vps/backup.sh')

  it('dumps DB strapi, encrypted and uploaded under its own prefix with a 14-day retention', () => {
    expect(backup).toMatch(/pg_dump -Fc -Z 6 -U "\$POSTGRES_USER" strapi'\s*\|\s*encrypt/)
    expect(backup).toContain('"R2:$BACKUP_BUCKET/strapi/')
    expect(backup).toContain('"R2:$BACKUP_BUCKET/strapi" --min-age 14d')
  })

  it('is skipped (not failed) while the database does not exist yet', () => {
    expect(backup).toContain('skip: database strapi does not exist yet')
  })
})
