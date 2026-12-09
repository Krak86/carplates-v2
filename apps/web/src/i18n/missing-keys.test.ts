import { describe, expect, it, vi } from 'vitest'

import i18n, { i18nReady } from '@/i18n'
import { createMissingKeyHandler } from '@/i18n/missing-keys'

describe('createMissingKeyHandler', () => {
  it('reports a missing key once, with its slice', () => {
    const report = vi.fn()
    const handler = createMissingKeyHandler({ isSettling: () => false, report })
    handler(['ua'], 'translation', 'admin.logs.title')
    handler(['ua'], 'translation', 'admin.logs.title')
    handler(['ua'], 'translation', 'nav.home.unknown')
    expect(report).toHaveBeenCalledTimes(2)
    expect(report).toHaveBeenNthCalledWith(1, 'admin.logs.title', 'admin')
    expect(report).toHaveBeenNthCalledWith(2, 'nav.home.unknown', 'core')
  })

  it('skips a key whose pack is still loading and reports it later if it stays missing', () => {
    const report = vi.fn()
    let settling = true
    const handler = createMissingKeyHandler({ isSettling: () => settling, report })
    handler(['ua'], 'translation', 'admin.logs.title')
    expect(report).not.toHaveBeenCalled()
    settling = false
    handler(['ua'], 'translation', 'admin.logs.title')
    expect(report).toHaveBeenCalledTimes(1)
  })
})

describe('i18n missing keys wiring', () => {
  it('does not report keys that exist, and reports an unknown one once', async () => {
    await i18nReady
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const existing = Object.keys(i18n.getResourceBundle('ua', 'translation') as Record<string, string>)[0] ?? ''
    i18n.t(existing)
    i18n.t('zz.missing.key.for.test')
    i18n.t('zz.missing.key.for.test')
    const reported = warn.mock.calls.filter(call => String(call[0]).includes('zz.missing.key.for.test'))
    expect(reported).toHaveLength(1)
    expect(warn.mock.calls.some(call => String(call[0]).includes(existing))).toBe(false)
    warn.mockRestore()
  })
})
