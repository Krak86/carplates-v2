import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { cmsCountsHandler, stubFetch } from '@/test/cms'
import { queryPlugin } from '@/test/query'
import { jsonResponse } from '@/test/session'
import HomeView from '@/views/HomeView.vue'

const mountHome = () => mount(HomeView, { global: { plugins: [queryPlugin()], stubs: { RouterLink: true } } })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomeView', () => {
  it('shows one count card per content type, headed by its label', async () => {
    stubFetch(cmsCountsHandler({ draft: 8, published: 5 }))
    const wrapper = mountHome()
    await vi.waitFor(() => {
      expect(wrapper.findAll('dl')).toHaveLength(4)
    })
    expect(wrapper.findAll('h2').map(h => h.text())).toEqual(['Articles', 'Data stories', 'FAQ', 'Landing blocks'])
    const card = wrapper.get('article')
    expect(card.get('dt').text()).toBe('Never published')
    expect(card.findAll('dd').map(d => d.text())).toEqual(['3', '5', '8'])
  })

  it('says loading while the counts are on the way', () => {
    stubFetch(() => new Promise<Response>(() => undefined))
    const wrapper = mountHome()
    expect(wrapper.findAll('[role="status"]')).toHaveLength(4)
    expect(wrapper.find('dl').exists()).toBe(false)
  })

  it('explains a 503 as "not configured" instead of a generic failure', async () => {
    stubFetch(() => jsonResponse({ message: 'The CMS is not configured' }, 503))
    const wrapper = mountHome()
    await vi.waitFor(() => {
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(4)
    })
    expect(wrapper.get('[role="alert"]').text()).toBe('The CMS is not configured on this API.')
  })

  it('shows a generic error for a malformed answer, per card', async () => {
    stubFetch(() => jsonResponse({ data: 'nope' }))
    const wrapper = mountHome()
    await flushPromises()
    await vi.waitFor(() => {
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(4)
    })
    expect(wrapper.get('[role="alert"]').text()).toBe('Could not load the CMS counts.')
  })
})
