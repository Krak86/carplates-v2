import { spawnSync } from 'node:child_process'

/** Runs the steps of a setup / sync CLI and keeps the score for the closing summary. */

export type StepStatus = 'ok' | 'warn' | 'fail' | 'skip'

export type StepResult = { name: string; status: StepStatus; note: string; ms: number }

export type StepSpec = {
  name: string
  /** One shell command line built from constants of this repo (never user input). */
  command: string
  cwd: string
  /** Kills the step after this long and records a warning (or stops the run, when `fatal`). */
  timeoutMin?: number
  /** A failure stops the whole run; every other step only warns and the run goes on. */
  fatal?: boolean
  /** What to tell the user when it fails. */
  hint?: string
}

/** Thrown after a `fatal` step failed; the CLI prints the summary and exits 1. */
export class FatalStepError extends Error {}

const ICON: Record<StepStatus, string> = { ok: '✓', warn: '⚠', fail: '✗', skip: '-' }

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${String(Math.round(ms))} ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)} s`
  const totalMin = Math.floor(s / 60)
  if (totalMin < 60) return `${String(totalMin)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`
  return `${String(Math.floor(totalMin / 60))} h ${String(totalMin % 60).padStart(2, '0')} min`
}

/** Why a finished child process counts as failed (`undefined` = it succeeded). */
export function failureReason(
  r: { status: number | null; error?: Error | undefined },
  timeoutMin?: number
): string | undefined {
  if ((r.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT')
    return `timed out after ${String(timeoutMin ?? '?')} min`
  if (r.error) return r.error.message
  return r.status === 0 ? undefined : `exit code ${String(r.status)}`
}

export class Run {
  readonly results: StepResult[] = []
  private readonly startedAt = Date.now()

  /** Records a result without running anything (a check done in code, a skipped group). */
  record(name: string, status: StepStatus, note = '', ms = 0): void {
    this.results.push({ name, status, note, ms })
    console.log(`${ICON[status]} ${name}${note ? `: ${note}` : ''}`)
  }

  skip(name: string, why: string): void {
    this.record(name, 'skip', why)
  }

  /** Runs one command; throws `FatalStepError` only for a failed `fatal` step. Returns whether it succeeded. */
  step(spec: StepSpec): boolean {
    console.log(`\n▶ ${spec.name}`)
    const t0 = Date.now()
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true - constant command lines of this repo; the shell resolves pnpm/tsx/docker shims on Windows
    const r = spawnSync(spec.command, {
      cwd: spec.cwd,
      stdio: 'inherit',
      shell: true,
      ...(spec.timeoutMin ? { timeout: spec.timeoutMin * 60_000 } : {})
    })
    const ms = Date.now() - t0
    const reason = failureReason(r, spec.timeoutMin)
    if (!reason) {
      this.record(spec.name, 'ok', formatDuration(ms), ms)
      return true
    }
    const note = spec.hint ? `${reason}. ${spec.hint}` : reason
    this.record(spec.name, spec.fatal ? 'fail' : 'warn', note, ms)
    if (spec.fatal) throw new FatalStepError(`${spec.name} failed: ${note}`)
    return false
  }

  /** The closing report: one line per step that did not fully succeed, then the totals. */
  summary(): string {
    const count = (s: StepStatus): number => this.results.filter(r => r.status === s).length
    const lines = this.results
      .filter(r => r.status === 'warn' || r.status === 'fail')
      .map(r => `  ${ICON[r.status]} ${r.name}: ${r.note}`)
    const totals = `${String(count('ok'))} ok, ${String(count('warn'))} warnings, ${String(count('skip'))} skipped, ${String(count('fail'))} failed in ${formatDuration(Date.now() - this.startedAt)}`
    return [...(lines.length ? ['Needs a look:', ...lines] : []), totals].join('\n')
  }
}
