import { spawnSync } from 'node:child_process'
import { createServer } from 'node:net'

import { COMPOSE_ALPR, COMPOSE_DEV, ROOT_DIR } from './paths.js'
import type { Run } from './run-step.js'

/** The optional Docker groups a setup can skip (`--skip cms,alpr,logs`); Postgres, Redis and Mailpit always start. */
export const OPTIONAL_GROUPS = ['logs', 'cms', 'alpr'] as const
export type OptionalGroup = (typeof OPTIONAL_GROUPS)[number]

export type ServiceDef = {
  id: string
  group: 'core' | OptionalGroup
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
  }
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
  return up
}

/** The "what runs where" table printed at the end. */
export function serviceTable(up: ReadonlySet<ServiceId>): string {
  const width = Math.max(...SERVICES.map(s => s.id.length))
  return SERVICES.map(
    s => `  ${up.has(s.id) ? '✓' : '-'} ${s.id.padEnd(width)}  ${up.has(s.id) ? s.url : 'not running'}  (${s.what})`
  ).join('\n')
}
