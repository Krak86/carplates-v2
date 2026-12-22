import { describe, expect, it } from 'vitest'

import { router } from '@/router'

// Vite's `base` (/admin-vue/ in the build, / under Vitest): every route is served under it.
const base = import.meta.env.BASE_URL.replace(/\/$/, '')

describe('router', () => {
  it('names every page and serves it under the Vite base', () => {
    const paths = Object.fromEntries(
      router.getRoutes().map(route => [String(route.name), router.resolve({ name: route.name }).href])
    )
    expect(paths).toEqual({
      home: `${base}/`,
      drafts: `${base}/drafts`,
      'content-gaps': `${base}/content-gaps`
    })
  })

  it('resolves a path back to its named route', () => {
    expect(router.resolve('/drafts').name).toBe('drafts')
    expect(router.resolve('/content-gaps').name).toBe('content-gaps')
    expect(router.resolve('/').name).toBe('home')
  })

  it('has no match for an unknown path (the layout then shows an empty page area)', () => {
    expect(router.resolve('/nope').matched).toHaveLength(0)
  })

  // The whole app is gated by the admin check in App.vue and every page needs only that, so no route carries a rule of its own.
  it('has no per-route rule (no meta, no guard): App.vue gates the whole app', () => {
    for (const route of router.getRoutes()) expect(route.meta).toEqual({})
  })
})
