import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AdminLayout from '@/components/AdminLayout.vue'
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { queryPlugin } from '@/test/query'
import { adminSession, anonymousSession, jsonResponse } from '@/test/session'

const base = import.meta.env.BASE_URL.replace(/\/$/, '')

async function mountLayout(path = '/') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = adminSession.user
  await router.push(path)
  await router.isReady()
  return mount(AdminLayout, { global: { plugins: [pinia, router, queryPlugin()] } })
}

describe('AdminLayout', () => {
  beforeEach(() => {
    // The pages mount inside the layout and ask for data; a request that never answers keeps them in their loading state.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined))
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('links every page from the sidebar, in order', async () => {
    const wrapper = await mountLayout()
    const links = wrapper.findAll('nav[aria-label="Admin"] a.nav-link')
    expect(links.map(link => [link.text(), link.attributes('href')])).toEqual([
      ['Overview', `${base}/`],
      ['Drafts', `${base}/drafts`],
      ['Content gaps', `${base}/content-gaps`]
    ])
  })

  it('links back to the overview from the brand and to the other apps from the header', async () => {
    const wrapper = await mountLayout()
    expect(wrapper.get('a.brand').attributes('href')).toBe(`${base}/`)
    expect(wrapper.findAll('.external a').map(link => link.text())).toEqual([
      'Classic admin',
      'CMS (Strapi)',
      'Landing (Astro)',
      'Back to carsua.app'
    ])
  })

  it('names the signed-in admin in the header', async () => {
    const wrapper = await mountLayout()
    expect(wrapper.get('header').text()).toContain('Signed in as ada@example.com')
  })

  it('signs the admin out through the api', async () => {
    const wrapper = await mountLayout()
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(anonymousSession))
    vi.stubGlobal('fetch', fetchMock)
    await wrapper.get('.account button').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    expect(useAuthStore().user).toBeNull()
  })

  it('renders the page of the current route inside the one main landmark', async () => {
    const wrapper = await mountLayout('/content-gaps')
    expect(wrapper.findAll('main')).toHaveLength(1)
    expect(wrapper.get('main h1').text()).toBe('Content gaps')
  })

  it('switches the page and marks the current link when a sidebar link is clicked', async () => {
    const wrapper = await mountLayout('/')
    expect(wrapper.get('main h1').text()).toBe('Cars UA content admin')
    const drafts = wrapper.findAll('a.nav-link').find(link => link.text() === 'Drafts')
    await drafts?.trigger('click')
    await flushPromises()
    expect(wrapper.get('main h1').text()).toBe('Drafts and publish queue')
    expect(wrapper.get('a.nav-link[aria-current="page"]').text()).toBe('Drafts')
  })
})
