import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from '@/App.vue'
import { router } from '@/router'
import { cmsCountsHandler } from '@/test/cms'
import { queryPlugin } from '@/test/query'
import { adminSession, anonymousSession, jsonResponse } from '@/test/session'

async function mountShell() {
  await router.push('/')
  await router.isReady()
  return mount(App, { global: { plugins: [createPinia(), router, queryPlugin()] } })
}

describe('App shell', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows loading while the session probe is pending', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined))
    )
    const wrapper = await mountShell()
    expect(wrapper.get('[role="status"]').text()).toBe('Loading...')
  })

  it('says it could not reach the API when the probe fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const wrapper = await mountShell()
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not reach the API')
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('sends an anonymous visitor to sign in on carsua.app', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(anonymousSession)))
    const wrapper = await mountShell()
    await flushPromises()
    const link = wrapper.get('a')
    expect(link.text()).toBe('Sign in on carsua.app')
    expect(link.attributes('href')).toBe('http://localhost:5173/')
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('shows the layout (sidebar, header, page) to an admin', async () => {
    const counts = cmsCountsHandler({ draft: 2, published: 1 })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => Promise.resolve(url === '/api/auth/me' ? jsonResponse(adminSession) : counts(url)))
    )
    const wrapper = await mountShell()
    await flushPromises()
    expect(wrapper.get('nav[aria-label="Admin"]').text()).toContain('Overview')
    expect(wrapper.get('header').text()).toContain('Signed in as ada@example.com')
    expect(wrapper.get('h1').text()).toBe('Cars UA content admin')
    expect(wrapper.text()).not.toContain('Sign in on carsua.app')
  })
})
