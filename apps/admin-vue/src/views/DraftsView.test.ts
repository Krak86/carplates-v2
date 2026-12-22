import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { strapiEntryFixture, stubFetch } from '@/test/cms'
import { queryPlugin } from '@/test/query'
import { jsonResponse } from '@/test/session'
import DraftsView from '@/views/DraftsView.vue'

const mountView = () => mount(DraftsView, { global: { plugins: [queryPlugin()] } })

afterEach(() => {
  vi.unstubAllGlobals()
})

const listOf = (
  entries: Record<string, unknown>[],
  pagination = { page: 1, pageSize: 25, pageCount: 1, total: entries.length }
) => ({
  data: entries.map(e => strapiEntryFixture(e)),
  meta: { pagination }
})

describe('DraftsView', () => {
  it('lists the drafts of articles first, each title linking to its Strapi edit page', async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse(listOf([{ documentId: 'a1', title: 'Top 10 plates', slug: 'top-10', locale: 'uk' }]))
    )
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/cms/articles?status=draft&page=1&pageSize=25')
    const link = wrapper.get('tbody a')
    expect(link.text()).toBe('Top 10 plates')
    expect(link.attributes('href')).toContain('/content-manager/collection-types/api::article.article/a1')
    expect(wrapper.findAll('tbody td').map(td => td.text())[0]).toBe('top-10')
    expect(wrapper.get('caption').text()).toContain('1 in total')
  })

  it('switches type and status and starts again from the first page', async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse(listOf([{ title: 'x' }], { page: 1, pageSize: 25, pageCount: 3, total: 60 }))
    )
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    await wrapper.get('button:last-of-type').trigger('click')
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/admin/cms/articles?status=draft&page=2&pageSize=25')
    })

    await wrapper.findAll('select')[0]?.setValue('faqs')
    await wrapper.findAll('select')[1]?.setValue('published')
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/admin/cms/faqs?status=published&page=1&pageSize=25')
    })
  })

  it('names an FAQ by its question and disables Previous on the first page', async () => {
    stubFetch(() =>
      jsonResponse(
        listOf([{ title: undefined, question: 'How do I read a plate?' }], {
          page: 1,
          pageSize: 25,
          pageCount: 2,
          total: 30
        })
      )
    )
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    expect(wrapper.get('tbody a').text()).toBe('How do I read a plate?')
    expect(wrapper.get('nav button').attributes('disabled')).toBeDefined()
    expect(wrapper.get('nav span').text()).toBe('Page 1 of 2')
  })

  it('says so for an empty list, and hides the pager', async () => {
    stubFetch(() => jsonResponse(listOf([], { page: 1, pageSize: 25, pageCount: 0, total: 0 })))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Nothing here.')
    })
    expect(wrapper.find('table').exists()).toBe(false)
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('explains a 503 as "not configured" and a 401 as a session problem', async () => {
    stubFetch(() => jsonResponse({}, 503))
    const unconfigured = mountView()
    await vi.waitFor(() => {
      expect(unconfigured.get('[role="alert"]').text()).toBe('The CMS is not configured on this API.')
    })

    stubFetch(() => jsonResponse({}, 401))
    const signedOut = mountView()
    await vi.waitFor(() => {
      expect(signedOut.get('[role="alert"]').text()).toBe('Your session is not an admin session. Sign in again.')
    })
  })

  it('shows a generic error for a malformed answer', async () => {
    stubFetch(() => jsonResponse({ data: 'nope' }))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.get('[role="alert"]').text()).toBe('Could not load the list.')
    })
  })
})
