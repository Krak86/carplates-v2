import { join } from 'node:path'
import { statSync } from 'node:fs'

import { runCli } from './local/bootstrap.js'
import { ROOT_DIR } from './local/paths.js'
import { preflight } from './local/preflight.js'
import { startWordPress, WP_LOGIN, WP_URL } from './local/services.js'

/** `pnpm local:wp`: build apps/wp-carsua and run it on a local copy of the demo site (docs/local-setup.md "Demo WordPress"). */

const PLUGIN_DIR = join(ROOT_DIR, 'apps', 'wp-carsua')

const mtime = (path: string): number => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0

await runCli('Local demo WordPress', async run => {
  preflight(run, { minFreeGb: 3 })

  // npm writes node_modules/.package-lock.json on every install: skip `npm ci` while it is newer than the lockfile.
  if (mtime(join(PLUGIN_DIR, 'node_modules', '.package-lock.json')) >= mtime(join(PLUGIN_DIR, 'package-lock.json')))
    run.skip('Plugin dependencies', 'up to date')
  // --include=dev: a shell with NODE_ENV=production would otherwise leave out the build tools.
  else run.step({ name: 'Plugin dependencies', command: 'npm ci --include=dev', cwd: PLUGIN_DIR, fatal: true })
  run.step({ name: 'Plugin build', command: 'npm run build', cwd: PLUGIN_DIR, fatal: true })
  run.step({ name: 'Plugin zip', command: 'npm run zip', cwd: PLUGIN_DIR, fatal: true })

  await startWordPress(run)

  console.log(
    [
      '',
      `Site:   ${WP_URL}/`,
      `Admin:  ${WP_URL}/wp-admin/  (${WP_LOGIN.user} / ${WP_LOGIN.password}, local only)`,
      'Again after a code change: pnpm local:wp. Stop: pnpm local:down'
    ].join('\n')
  )
})
