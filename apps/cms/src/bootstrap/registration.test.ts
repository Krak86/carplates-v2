import { describe, expect, it, vi } from 'vitest'
import { closeRegistration, type SettingsStore } from './registration'

const fakeStore = (value: Record<string, unknown> | null | undefined): SettingsStore => ({
  get: vi.fn(async () => value),
  set: vi.fn(async () => {})
})

describe('closeRegistration', () => {
  it('turns registration off and keeps the other settings', async () => {
    const store = fakeStore({ allow_register: true, unique_email: true, default_role: 'authenticated' })
    expect(await closeRegistration(store)).toBe(true)
    expect(store.set).toHaveBeenCalledWith({ allow_register: false, unique_email: true, default_role: 'authenticated' })
  })

  it('does nothing when it is already off', async () => {
    const store = fakeStore({ allow_register: false })
    expect(await closeRegistration(store)).toBe(false)
    expect(store.set).not.toHaveBeenCalled()
  })

  it('does nothing when the plugin has no settings yet', async () => {
    const store = fakeStore(null)
    expect(await closeRegistration(store)).toBe(false)
    expect(store.set).not.toHaveBeenCalled()
  })
})
