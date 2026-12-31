import { spawnSync } from 'node:child_process'
import { createServer } from 'node:net'

import { COMPOSE_ALPR, COMPOSE_ASR, COMPOSE_DEV, ROOT_DIR } from './paths.js'
import type { Run } from './run-step.js'

/** The optional Docker groups a setup can skip (`--skip cms,alpr,asr,logs`); Postgres, Redis and Mailpit always start. */
export const OPTIONAL_GROUPS = ['logs', 'cms', 'alpr', 'asr'] as const
export type OptionalGroup = (typeof OPTIONAL_GROUPS)[number]

export type ServiceDef = {
  id: string
  /** `wp` (`pnpm local:wp`) and `dotnet` (`pnpm dotnet:docker`) are started on demand, never by a setup. */
  group: 'core' | OptionalGroup | 'wp' | 'dotnet'
  /** Host port the container publishes (checked before it starts). */
  port?: number
  /** Where to find it (shown in the summary). */
  url: string
  what: string
}

/** Every Docker service of the local stack. A new service in `infra/docker-compose*.yml` needs a row here and a start step below. */
export const SERVICES = [
  {
    id: 'postgres',
    group: 'core',
    port: 5432,
    url: 'postgres://carplates:carplates@localhost:5432/carplates',
    what: 'database'
  },
  {
    id: 'redis',
    group: 'core',
    port: 6379,
    url: 'redis://localhost:6379',
    what: 'shared throttler counters, mail queue'
  },
  { id: 'mailpit', group: 'core', port: 8025, url: 'http://localhost:8025', what: 'inbox for sign-in codes and mails' },
  { id: 'loki', group: 'logs', port: 3100, url: 'http://localhost:3100', what: 'admin Logs tab: log store' },
  { id: 'vector', group: 'logs', url: '(no port)', what: 'admin Logs tab: reads the container logs' },
  { id: 'cms', group: 'cms', port: 1337, url: 'http://localhost:1337/admin', what: 'Strapi CMS for the landing site' },
  {
    id: 'alpr',
    group: 'alpr',
    port: 8088,
    url: 'http://localhost:8088',
    what: 'plate / VIN photo recognition, face blur'
  },
  { id: 'asr', group: 'asr', port: 8089, url: 'http://localhost:8089', what: 'speech-to-text (voice input)' },
  {
    id: 'partners',
    group: 'dotnet',
    port: 8092,
    url: 'http://localhost:8092/partners',
    what: '.NET partner portal, `pnpm dotnet:docker`'
  },
  { id: 'wp-db', group: 'wp', url: '(no port)', what: 'demo WordPress database, `pnpm local:wp`' },
  { id: 'wp', group: 'wp', url: '(no port)', what: 'demo WordPress PHP, `pnpm local:wp`' },
  { id: 'wp-web', group: 'wp', port: 9410, url: 'http://localhost:9410', what: 'demo WordPress site, `pnpm local:wp`' }
] as const satisfies readonly ServiceDef[]

export type ServiceId = (typeof SERVICES)[number]['id']

const ALL: readonly ServiceDef[] = SERVICES

const compose = (file: string, rest: string): string => `docker compose -f ${file} ${rest}`

const portFree = (port: number): Promise<boolean> =>
  new Promise(resolve => {
    const srv = createServer()
    srv.once('error', () => resolve(false))
    srv.listen(port, '127.0.0.1', () => srv.close(() => resolve(true)))
  })

/** A busy port is fine when one of our containers already publishes it (a re-run); a foreign program is a warning. */
async function warnAboutBusyPorts(run: Run, group: ServiceDef['group']): Promise<void> {
  for (const s of ALL.filter(x => x.group === group)) {
    if (s.port === undefined) continue
    if (await portFree(s.port)) continue
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true - constant port number from SERVICES
    const ours = spawnSync(`docker ps --filter publish=${String(s.port)} -q`, {
      shell: true,
      encoding: 'utf8'
    }).stdout.trim()
    if (!ours)
      run.record(
        `Port ${String(s.port)}`,
        'warn',
        `in use by another program, ${s.id} may fail to start. Stop that program first`
      )
  }
}

/**
 * Starts the stack and returns the ids that came up. Core services are fatal; each optional group only warns, so a slow or
 * failing ALPR image build never blocks the data steps that follow.
 */
export async function startServices(run: Run, skip: ReadonlySet<OptionalGroup>): Promise<Set<ServiceId>> {
  const up = new Set<ServiceId>()
  const mark = (group: ServiceDef['group']): void => {
    for (const s of SERVICES) if (s.group === group) up.add(s.id)
  }

  await warnAboutBusyPorts(run, 'core')
  run.step({
    name: 'Docker: postgres, redis, mailpit',
    command: compose(COMPOSE_DEV, 'up -d --wait postgres redis mailpit'),
    cwd: ROOT_DIR,
    fatal: true,
    hint: 'Is another Postgres on port 5432? `docker compose -f infra/docker-compose.yml logs postgres` shows why.'
  })
  mark('core')

  if (skip.has('logs')) run.skip('Docker: loki, vector', '--skip logs')
  else if (
    run.step({
      name: 'Docker: loki, vector',
      command: compose(COMPOSE_DEV, '--profile logs up -d --wait loki vector'),
      cwd: ROOT_DIR
    })
  )
    mark('logs')

  if (skip.has('cms')) run.skip('Strapi CMS', '--skip cms')
  else {
    await warnAboutBusyPorts(run, 'cms')
    const dbOk = run.step({ name: 'Strapi database + role (idempotent)', command: 'pnpm cms:db', cwd: ROOT_DIR })
    const cmsOk =
      dbOk &&
      run.step({
        name: 'Strapi CMS (first build takes a few minutes)',
        command: compose(COMPOSE_DEV, '--profile cms up -d --build --wait --wait-timeout 600 cms'),
        cwd: ROOT_DIR
      })
    if (cmsOk) mark('cms')
  }

  if (skip.has('alpr')) run.skip('ALPR', '--skip alpr')
  else {
    await warnAboutBusyPorts(run, 'alpr')
    const built = run.step({
      name: 'ALPR image (first build downloads the model weights, 5-10 min)',
      command: compose(COMPOSE_ALPR, 'build'),
      cwd: ROOT_DIR
    })
    const alprOk =
      built &&
      run.step({
        name: 'ALPR container',
        command: compose(COMPOSE_ALPR, 'up -d --wait --wait-timeout 300'),
        cwd: ROOT_DIR
      })
    if (alprOk) mark('alpr')
  }

  if (skip.has('asr')) run.skip('Speech service', '--skip asr')
  else {
    await warnAboutBusyPorts(run, 'asr')
    const built = run.step({
      name: 'Speech image (first build compiles Rust and downloads the models)',
      command: compose(COMPOSE_ASR, 'build'),
      cwd: ROOT_DIR
    })
    const asrOk =
      built && run.step({ name: 'Speech container', command: compose(COMPOSE_ASR, 'up -d --wait'), cwd: ROOT_DIR })
    if (asrOk) mark('asr')
  }
  return up
}

export const WP_URL = 'http://localhost:9410'
/** Local-only throwaway login of the demo WordPress: the site listens on localhost and holds no real data. */
export const WP_LOGIN = { user: 'admin', password: 'carsua-local' } as const

/**
 * The on-demand demo WordPress (`pnpm local:wp`), the local twin of infra/vps/deploy-wp.sh plus the install wizard. Every step is
 * fatal and safe to repeat; `dist/carsua.zip` must exist. No MSYS path conversion: the shell is cmd / sh started by Node.
 */
export async function startWordPress(run: Run): Promise<void> {
  const wp = (rest: string): string => compose(COMPOSE_DEV, `--profile wp ${rest}`)
  const cli = (rest: string): string => wp(`run --rm --no-deps -T wp-cli wp ${rest}`)

  await warnAboutBusyPorts(run, 'wp')
  run.step({
    name: 'Docker: wp-db, wp, wp-web',
    command: wp('up -d --wait --wait-timeout 300 wp-db wp wp-web'),
    cwd: ROOT_DIR,
    fatal: true,
    hint: `\`${wp('logs wp-db wp wp-web')}\` shows why.`
  })
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true - constant command line of this repo
  const installed = spawnSync(cli('core is-installed'), { cwd: ROOT_DIR, shell: true, stdio: 'inherit' }).status === 0
  if (installed) run.skip('WordPress install', 'already installed')
  else
    run.step({
      name: 'WordPress install',
      command: cli(
        `core install --url=${WP_URL} --title="carsua demo" --admin_user=${WP_LOGIN.user} --admin_password=${WP_LOGIN.password} --admin_email=admin@example.com --skip-email`
      ),
      cwd: ROOT_DIR,
      fatal: true
    })
  run.step({
    name: 'carsua plugin: install and activate',
    command: cli('plugin install /plugin/carsua.zip --force --activate'),
    cwd: ROOT_DIR,
    fatal: true
  })
}

/** The "what runs where" table printed at the end. */
export function serviceTable(up: ReadonlySet<ServiceId>): string {
  const width = Math.max(...SERVICES.map(s => s.id.length))
  return SERVICES.map(
    s => `  ${up.has(s.id) ? '✓' : '-'} ${s.id.padEnd(width)}  ${up.has(s.id) ? s.url : 'not running'}  (${s.what})`
  ).join('\n')
}
