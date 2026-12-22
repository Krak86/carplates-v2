import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { strapiEntryFixture, stubFetch } from '@/test/cms'
import { queryPlugin } from '@/test/query'
import { jsonResponse } from '@/test/session'
import ContentGapsView from '@/views/ContentGapsView.vue'

const mountView = () => mount(ContentGapsView, { global: { plugins: [queryPlugin()] } })

afterEach(() => {
  vi.unstubAllGlobals()
})

const makes = Array.from({ length: 30 }, (_, i) => ({
  id: `make-${i + 1}`,
  name: `Make ${i + 1}`,
  cars: (30 - i) * 1000,
  modelCount: i + 1
}))

const storiesBody = (brandSlugs: string[]) => ({
  data: brandSlugs.map((brandSlug, i) => strapiEntryFixture({ id: i + 1, documentId: `s${i}`, brandSlug })),
  meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: brandSlugs.length } }
})

const answer =
  (stories: string[], makeList = makes) =>
  (url: string): Response =>
    url === '/api/graphql' ? jsonResponse({ data: { makes: makeList } }) : jsonResponse(storiesBody(stories))

describe('ContentGapsView', () => {
  it('lists the biggest makes without a story, skipping the covered ones, with a Strapi create link', async () => {
    stubFetch(answer(['make-1', 'make-3']))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(25)
    expect(rows[0]?.text()).toContain('Make 2')
    expect(rows[0]?.text()).toContain('29,000')
    expect(rows[1]?.text()).toContain('Make 4')
    expect(rows[0]?.findAll('td')[0]?.text()).toBe('2')
    expect(wrapper.get('caption').text()).toContain('28 of 30 makes have no data story')
    const link = wrapper.get('tbody a')
    expect(link.text()).toBe('Create story for Make 2')
    expect(link.attributes('href')).toContain('/content-manager/collection-types/api::data-story.data-story/create')
  })

  it('shows more rows when the limit grows', async () => {
    stubFetch(answer([]))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    await wrapper.get('select').setValue(10)
    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    await wrapper.get('select').setValue(50)
    expect(wrapper.findAll('tbody tr')).toHaveLength(30)
  })

  it('says so when every make has a story', async () => {
    stubFetch(answer(makes.map(m => m.id)))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain('Every make has a data story.')
    })
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('labels the limit select', () => {
    stubFetch(answer([]))
    const wrapper = mountView()
    expect(wrapper.get('label[for="gaps-limit"]').text()).toContain('Show')
    expect(wrapper.find('#gaps-limit').exists()).toBe(true)
  })

  it.each([
    [503, 'The CMS is not configured on this API.'],
    [403, 'Your session is not an admin session. Sign in again.'],
    [502, 'Could not read the data stories from the CMS.']
  ])('explains a %i from the CMS proxy', async (code, text) => {
    stubFetch(url => (url === '/api/graphql' ? jsonResponse({ data: { makes } }) : jsonResponse({}, code)))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.get('[role="alert"]').text()).toBe(text)
    })
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('explains a GraphQL failure', async () => {
    stubFetch(url => (url === '/api/graphql' ? jsonResponse({}, 500) : jsonResponse(storiesBody([]))))
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.get('[role="alert"]').text()).toBe('Could not load the makes from the API.')
    })
  })
})
