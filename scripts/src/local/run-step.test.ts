import { describe, expect, it, vi } from 'vitest'

import { failureReason, FatalStepError, formatDuration, Run } from './run-step.js'

describe('formatDuration', () => {
  it('scales from ms to hours', () => {
    expect(formatDuration(250)).toBe('250 ms')
    expect(formatDuration(3200)).toBe('3.2 s')
    expect(formatDuration(4 * 60_000 + 5000)).toBe('4 min 05 s')
    expect(formatDuration(2 * 3_600_000 + 3 * 60_000)).toBe('2 h 03 min')
  })
})

describe('failureReason', () => {
  it('is undefined on exit 0', () => {
    expect(failureReason({ status: 0 })).toBeUndefined()
  })

  it('names a non-zero exit, a timeout and a spawn error', () => {
    expect(failureReason({ status: 2 })).toBe('exit code 2')
    const timeout = Object.assign(new Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' })
    expect(failureReason({ status: null, error: timeout }, 15)).toBe('timed out after 15 min')
    expect(failureReason({ status: null, error: new Error('boom') })).toBe('boom')
  })
})

describe('Run', () => {
  it('counts results and lists only warnings and failures', () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const run = new Run()
    run.record('a', 'ok')
    run.skip('b', 'not wanted')
    run.record('c', 'warn', 'exit code 1')
    const text = run.summary()
    expect(text).toContain('c: exit code 1')
    expect(text).not.toContain('b: not wanted')
    expect(text).toMatch(/1 ok, 1 warnings, 1 skipped, 0 failed/)
  })

  it('runs a real command and throws only when a fatal step fails', () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const run = new Run()
    expect(run.step({ name: 'fine', command: 'node -e "process.exit(0)"', cwd: process.cwd() })).toBe(true)
    expect(run.step({ name: 'soft', command: 'node -e "process.exit(3)"', cwd: process.cwd() })).toBe(false)
    expect(() =>
      run.step({
        name: 'hard',
        command: 'node -e "process.exit(3)"',
        cwd: process.cwd(),
        fatal: true,
        hint: 'try again'
      })
    ).toThrow(FatalStepError)
    expect(run.results.map(r => r.status)).toEqual(['ok', 'warn', 'fail'])
  })
})
