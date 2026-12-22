import { spawnSync } from 'node:child_process'
import { statfsSync } from 'node:fs'

import { ROOT_DIR } from './paths.js'
import { FatalStepError, type Run } from './run-step.js'

/** First number of a version string: `v24.1.0` / `pnpm 12.3.4` -> 24 / 12. */
export function parseMajor(version: string): number | null {
  const m = /(\d+)\.\d+/.exec(version)
  return m?.[1] ? Number(m[1]) : null
}

export const bytesToGb = (bytes: number): number => bytes / 1024 ** 3

function capture(command: string): string | null {
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true - constant version probes; the shell resolves pnpm/docker shims on Windows
  const r = spawnSync(command, { shell: true, encoding: 'utf8', timeout: 20_000 })
  return r.status === 0 ? r.stdout.trim() : null
}

export type PreflightOptions = {
  /** Free disk below this many GB only warns. */
  minFreeGb: number
}

/** Checks the host before anything starts. Docker missing is fatal (nothing works without Postgres); the rest only warns. */
export function preflight(run: Run, { minFreeGb }: PreflightOptions): void {
  const nodeMajor = parseMajor(process.versions.node)
  if (nodeMajor === 24) run.record('Node', 'ok', process.versions.node)
  else
    run.record(
      'Node',
      'warn',
      `${process.versions.node}, the repo wants 24 (.nvmrc); install it before \`pnpm install\``
    )

  const pnpm = capture('pnpm --version')
  const pnpmMajor = pnpm ? parseMajor(pnpm) : null
  if (pnpmMajor !== null && pnpmMajor >= 12) run.record('pnpm', 'ok', pnpm ?? '')
  else run.record('pnpm', 'warn', `${pnpm ?? 'not found'}, the repo wants pnpm 12 (\`corepack enable\`)`)

  if (capture('docker info --format "{{.ServerVersion}}"') === null)
    throw new FatalStepError('Docker is not running (or not installed). Start Docker Desktop and run this again.')
  run.record('Docker', 'ok', capture('docker --version') ?? '')
  if (capture('docker compose version') === null)
    throw new FatalStepError('`docker compose` (v2) is missing. Update Docker Desktop.')

  const memGb = bytesToGb(Number(capture('docker info --format "{{.MemTotal}}"') ?? 0))
  if (memGb > 0 && memGb < 6)
    run.record(
      'Docker memory',
      'warn',
      `${memGb.toFixed(1)} GB; give Docker Desktop 8 GB or more (Postgres + Strapi + ALPR)`
    )

  try {
    const fs = statfsSync(ROOT_DIR)
    const freeGb = bytesToGb(fs.bavail * fs.bsize)
    if (freeGb < minFreeGb)
      run.record('Disk', 'warn', `${freeGb.toFixed(0)} GB free here, ${String(minFreeGb)} GB or more is advised`)
    else run.record('Disk', 'ok', `${freeGb.toFixed(0)} GB free`)
  } catch {
    // statfs is not available everywhere; the check is advice only.
  }

  if (process.env.NODE_ENV === 'production')
    run.record('NODE_ENV', 'warn', 'is "production" in this shell; unset it, or `pnpm dev` and the tests misbehave')
}
