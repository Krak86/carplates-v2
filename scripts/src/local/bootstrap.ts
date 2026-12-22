import { ensureEnvFiles } from './env-files.js'
import { preflight } from './preflight.js'
import { ROOT_DIR, SCRIPTS_DIR } from './paths.js'
import { Run, FatalStepError } from './run-step.js'
import { serviceTable, startServices, type OptionalGroup, type ServiceId } from './services.js'
import type { Source } from './sources.js'

/** The steps every setup CLI starts with, and the wrapper that turns a fatal error into a clean summary and exit code. */

export type BootstrapOptions = {
  skip: ReadonlySet<OptionalGroup>
  /** A free-disk warning threshold in GB. */
  minFreeGb: number
}

/** Host checks, the Docker stack, env files, migrations. Postgres and the migrations are fatal; nothing else is. */
export async function bootstrap(run: Run, { skip, minFreeGb }: BootstrapOptions): Promise<Set<ServiceId>> {
  preflight(run, { minFreeGb })
  const up = await startServices(run, skip)
  ensureEnvFiles(run, up)
  run.step({ name: 'Database migrations', command: 'pnpm db:migrate', cwd: ROOT_DIR, fatal: true })
  return up
}

/** Runs a list of manifest entries, each best-effort with its own time limit. Returns the ones that succeeded. */
export function runSources(run: Run, sources: readonly Source[]): Source[] {
  const ok: Source[] = []
  for (const s of sources) {
    const done = run.step({
      name: `${s.id}${s.note ? ` (${s.note})` : ''}`,
      command: s.command,
      cwd: s.cwd === 'root' ? ROOT_DIR : SCRIPTS_DIR,
      timeoutMin: s.timeoutMin
    })
    if (done) ok.push(s)
  }
  return ok
}

export function printNextSteps(up: ReadonlySet<ServiceId>, extra: readonly string[] = []): void {
  console.log(`\nLocal services:\n${serviceTable(up)}`)
  console.log(
    [
      '',
      'Next:',
      '  pnpm dev:all       web http://localhost:5173, api http://localhost:3000, admin http://localhost:4200, landing http://localhost:4321',
      '  pnpm smoke:local   checks that no route answers a 5xx (with `pnpm dev` or `dev:all` running)',
      ...extra,
      '',
      'No keys are needed: features that need one (Google/Telegram sign-in, Pixabay, PostHog, ...) answer "not configured".',
      'The full env and GitHub-secrets inventory: docs/local-setup.md'
    ].join('\n')
  )
}

/** Runs a CLI body: prints the summary at the end, a fatal error as one clear line, and sets the exit code. */
export async function runCli(title: string, body: (run: Run) => Promise<void>): Promise<void> {
  const run = new Run()
  console.log(`\n${title}\n`)
  try {
    await body(run)
    console.log(`\n${run.summary()}`)
  } catch (e) {
    console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}`)
    if (!(e instanceof FatalStepError)) console.error(e)
    console.log(`\n${run.summary()}`)
    process.exitCode = 1
  }
}
