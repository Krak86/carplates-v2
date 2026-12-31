import { appendFileSync, copyFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { ROOT_DIR } from './paths.js'
import type { Run } from './run-step.js'
import type { ServiceId } from './services.js'

/**
 * Local env files. A file that exists is NEVER read or changed (it may hold real keys); a missing one is created from its
 * `.env.example` plus a short block that points the app at the services this run started. Everything works with the block
 * alone: keys for optional features stay unset and those features answer "not configured".
 */

const BLOCK_HEADER = '# --- local services (written once by pnpm setup:demo / setup:real) ---'

/** `apps/api/.env`: only the services that really came up, plus two demo fakes so those cards are not empty. */
export function apiEnvLines(up: ReadonlySet<ServiceId>): string[] {
  return [
    ...(up.has('redis') ? ['REDIS_URL=redis://localhost:6379'] : []),
    ...(up.has('loki') ? ['LOKI_URL=http://localhost:3100'] : []),
    ...(up.has('alpr') ? ['ALPR_LOCAL_URL=http://localhost:8088'] : []),
    ...(up.has('asr') ? ['ASR_LOCAL_URL=http://localhost:8089'] : []),
    ...(up.has('mailpit') ? ['MAIL_TRANSPORT=smtp # Mailpit inbox: http://localhost:8025'] : []),
    'PUBLIC_SITE_URL=http://localhost:5173',
    '# demo fakes, no keys needed (remove them to see the real "not configured" state):',
    'AI_CHAT_FAKE=true',
    'ALARM_MOCK=true'
  ]
}

/** `apps/landing/.env.local`: the landing reads the local CMS and API instead of production. */
export function landingEnvLines(up: ReadonlySet<ServiceId>): string[] {
  return [...(up.has('cms') ? ['CMS_URL=http://localhost:1337'] : []), 'CARSUA_API_URL=http://localhost:3000']
}

type Target = { file: string; example?: string; lines: string[] }

function ensure(run: Run, root: string, t: Target): void {
  const target = join(root, t.file)
  if (existsSync(target)) {
    run.record(
      t.file,
      'ok',
      'already there, left untouched (see docs/local-setup.md for the keys the local services use)'
    )
    return
  }
  const example = t.example ? join(root, t.example) : undefined
  if (example && existsSync(example)) copyFileSync(example, target)
  else writeFileSync(target, '')
  if (t.lines.length) appendFileSync(target, `\n${BLOCK_HEADER}\n${t.lines.join('\n')}\n`)
  run.record(t.file, 'ok', 'created')
}

export function ensureEnvFiles(run: Run, up: ReadonlySet<ServiceId>, root: string = ROOT_DIR): void {
  ensure(run, root, { file: 'apps/api/.env', example: 'apps/api/.env.example', lines: apiEnvLines(up) })
  ensure(run, root, { file: 'apps/web/.env', example: 'apps/web/.env.example', lines: [] })
  ensure(run, root, { file: 'apps/landing/.env.local', lines: landingEnvLines(up) })
}
