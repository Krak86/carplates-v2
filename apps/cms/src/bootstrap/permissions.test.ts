import { describe, expect, it, vi } from 'vitest'
import {
  PUBLIC_ACTIONS,
  PUBLIC_TYPES,
  type PermissionStore,
  publicActionsFor,
  syncPublicPermissions,
  WANTED_PUBLIC_ACTIONS
} from './permissions'

const fakeStore = (actions: string[]): PermissionStore => ({
  list: vi.fn(async () => actions.map((action, index) => ({ id: index + 1, action }))),
  add: vi.fn(async () => {}),
  remove: vi.fn(async () => {})
})

describe('public permissions', () => {
  it('grants only find and findOne', () => {
    expect([...PUBLIC_ACTIONS]).toEqual(['find', 'findOne'])
    expect(WANTED_PUBLIC_ACTIONS).toHaveLength(PUBLIC_TYPES.length * 2)
    for (const action of WANTED_PUBLIC_ACTIONS) expect(action).toMatch(/^api::[a-z-]+\.[a-z-]+\.(find|findOne)$/)
  })

  it('builds the Strapi action uid per type', () => {
    expect(publicActionsFor('data-story')).toEqual([
      'api::data-story.data-story.find',
      'api::data-story.data-story.findOne'
    ])
  })
})

describe('syncPublicPermissions', () => {
  it('grants everything on an empty role', async () => {
    const store = fakeStore([])
    const result = await syncPublicPermissions(store)
    expect(result.added).toEqual([...WANTED_PUBLIC_ACTIONS])
    expect(result.removed).toEqual([])
    expect(store.add).toHaveBeenCalledTimes(WANTED_PUBLIC_ACTIONS.length)
    expect(store.remove).not.toHaveBeenCalled()
  })

  it('is idempotent on a synced role', async () => {
    const store = fakeStore([...WANTED_PUBLIC_ACTIONS])
    const result = await syncPublicPermissions(store)
    expect(result).toEqual({ added: [], removed: [] })
    expect(store.add).not.toHaveBeenCalled()
    expect(store.remove).not.toHaveBeenCalled()
  })

  it('adds only the missing grants', async () => {
    const store = fakeStore(['api::faq.faq.find', 'api::faq.faq.findOne'])
    const result = await syncPublicPermissions(store)
    expect(result.added).not.toContain('api::faq.faq.find')
    expect(result.added).toContain('api::article.article.find')
    expect(result.added).toHaveLength(WANTED_PUBLIC_ACTIONS.length - 2)
  })

  it('revokes widened grants on our types (create, update, delete)', async () => {
    const store = fakeStore([...WANTED_PUBLIC_ACTIONS, 'api::article.article.create', 'api::faq.faq.delete'])
    const result = await syncPublicPermissions(store)
    expect(result.removed).toEqual(['api::article.article.create', 'api::faq.faq.delete'])
    expect(store.remove).toHaveBeenCalledTimes(2)
    expect(store.add).not.toHaveBeenCalled()
  })

  it('revokes grants on any other api type', async () => {
    const store = fakeStore([...WANTED_PUBLIC_ACTIONS, 'api::secret.secret.find'])
    const result = await syncPublicPermissions(store)
    expect(result.removed).toEqual(['api::secret.secret.find'])
  })

  it('removes by permission id', async () => {
    const store: PermissionStore = {
      list: vi.fn(async () => [{ id: 'abc', action: 'api::faq.faq.update' }]),
      add: vi.fn(async () => {}),
      remove: vi.fn(async () => {})
    }
    await syncPublicPermissions(store)
    expect(store.remove).toHaveBeenCalledWith('abc')
  })

  it('leaves plugin permissions alone (users-permissions, upload, i18n)', async () => {
    const store = fakeStore([
      ...WANTED_PUBLIC_ACTIONS,
      'plugin::users-permissions.auth.callback',
      'plugin::upload.content-api.find'
    ])
    const result = await syncPublicPermissions(store)
    expect(result.removed).toEqual([])
    expect(store.remove).not.toHaveBeenCalled()
  })

  it('does not swallow store errors', async () => {
    const store = fakeStore([])
    vi.mocked(store.add).mockRejectedValueOnce(new Error('db down'))
    await expect(syncPublicPermissions(store)).rejects.toThrow('db down')
  })
})
