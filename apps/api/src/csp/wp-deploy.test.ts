import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string): string =>
  readFileSync(resolve(__dirname, '../../../..', path), 'utf8').replaceAll('\r\n', '\n')

describe('WordPress demo deploy workflow and scripts (PLAN.md 7.4)', () => {
  const workflow = read('.github/workflows/deploy-wp.yml')
  const deploy = read('.github/workflows/deploy.yml')
  const envWriter = read('infra/ci/sync-wp-env.sh')
  const script = read('infra/vps/deploy-wp.sh')
  const compose = read('infra/docker-compose.prod.yml')

  const service = (name: string): string => new RegExp(`\\n  ${name}:\\n(?:    .*\\n|\\n)+`).exec(compose)?.[0] ?? ''
  const jobs = deploy.split(/\n {2}(?=[a-z-]+:\n)/)
  const needs = (name: string): string =>
    /needs:\s*\[([^\]]*)\]/.exec(jobs.find(j => j.startsWith(`${name}:`)) ?? '')?.[1] ?? ''

  it('the deploy job is bound to the production Environment and passes both database secrets', () => {
    const job = workflow.slice(workflow.indexOf('\n  deploy:'))
    expect(job).toMatch(/^\s*environment: production\b/m)
    for (const name of ['WP_DB_PASSWORD', 'WP_DB_ROOT_PASSWORD'])
      expect(job).toContain(`${name}: \${{ secrets.${name} }}`)
  })

  it('runs the VPS script in the form the CI key forced command lets through', () => {
    expect(read('infra/vps/bootstrap.sh')).toContain('"bash -s -- "*)')
    expect(workflow).toMatch(/run: ssh vps bash -s -- .*< infra\/vps\/deploy-wp\.sh/)
  })

  it('WordPress never receives the database root password', () => {
    expect(envWriter.match(/MARIADB_ROOT_PASSWORD=/g)).toHaveLength(1)
    expect(service('wp')).not.toContain('wp-db.env')
    expect(service('wp-cli')).not.toContain('wp-db.env')
  })

  it('images are pinned by tag and digest, capabilities are dropped, the database has no ports', () => {
    for (const name of ['wp', 'wp-db', 'wp-cli']) {
      expect(service(name), name).toMatch(/^ {4}image: [a-z]+:[\w.-]+@sha256:[0-9a-f]{64}\b/m)
      expect(service(name), name).toContain('cap_drop: [ALL]')
      expect(service(name), name).not.toMatch(/^\s*ports:/m)
    }
  })

  it('the demo-only must-use plugin is mounted outside the core volume, copied to the VPS, and is not part of the partner plugin', () => {
    expect(service('wp')).toContain('- ./wp-mu-plugins:/usr/local/share/carsua-mu:ro')
    expect(compose).toContain("define( 'WPMU_PLUGIN_DIR', '/usr/local/share/carsua-mu' );")
    expect(workflow).toContain('infra/wp-mu-plugins/ vps:/opt/carsua/compose/wp-mu-plugins/')
    expect(read('infra/ci/detect-changes.sh')).toContain('|infra/wp-mu-plugins/|')
    expect(read('infra/wp-mu-plugins/carsua-site-admin.php')).toContain('https://carsua.app/admin')
  })

  it('wp keeps KILL, or the root FPM master cannot stop its www-data workers', () => {
    expect(service('wp')).toMatch(/cap_add: \[[^\]]*\bKILL\b/)
  })

  it('the deploy script refuses to start without its files and installs the plugin only into an installed site', () => {
    expect(script.indexOf('[ -s "$f" ]')).toBeGreaterThan(-1)
    expect(script.indexOf('[ -s "$f" ]')).toBeLessThan(script.indexOf('pull_image'))
    expect(script).toContain('if wp_cli core is-installed; then')
    expect(script).toContain('plugin install /plugin/carsua.zip --force --activate')
    // lib.sh creates the bind-mounted folder, so Docker never makes it as root.
    expect(read('infra/vps/lib.sh')).toContain('mkdir -p ../wp-plugin')
  })

  it('deploy.yml deploys WordPress last, so its failure blocks nothing', () => {
    expect(needs('deploy-wp')).toContain('deploy-api')
    expect(needs('deploy-wp')).toContain('deploy-console')
    for (const job of ['deploy-api', 'deploy-ingest', 'deploy-alpr', 'deploy-web', 'deploy-cms', 'deploy-console']) {
      expect(needs(job), job).toContain('build-wp')
      expect(needs(job), job).not.toContain('deploy-wp')
    }
  })

  it('plugin and image-pin changes trigger a deploy and the manual run offers a wp component', () => {
    expect(deploy).toContain("- 'apps/wp-carsua/**'")
    expect(deploy).toMatch(/options: \[[^\]]*\bwp\b/)
    const planner = read('infra/ci/detect-changes.sh')
    expect(planner).toMatch(/\^\(apps\/wp-carsua\/\|infra\/docker-compose\\\.prod\\\.yml\$/)
  })
})
