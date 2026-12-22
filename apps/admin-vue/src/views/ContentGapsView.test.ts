import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { strapiEntryFixture, stubFetch, urlOf } from '@/test/cms'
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
  it('lists the biggest makes without a story, skipping the covered ones, with a create button', async () => {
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
    const button = wrapper.get('tbody button')
    expect(button.text()).toBe('Create draft for Make 2')
    expect(wrapper.find('tbody a').exists()).toBe(false)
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

describe('ContentGapsView quick-create', () => {
  const CREATE_URL = '/api/admin/cms/data-stories'
  const isCreate = (url: string, init?: RequestInit) => url === CREATE_URL && init?.method === 'POST'

  async function mountLoaded(handler: (url: string, init?: RequestInit) => Response, existing: string[] = []) {
    const slugs = [...existing]
    const mock = stubFetch((url, init) => {
      if (url === '/api/graphql') return jsonResponse({ data: { makes } })
      if (isCreate(url, init)) {
        const response = handler(url, init)
        // A created draft shows up in the next read of the story list, like the real CMS.
        if (response.ok) slugs.push((JSON.parse(init?.body as string) as { brandSlug: string }).brandSlug)
        return response
      }
      return jsonResponse(storiesBody(slugs))
    })
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    return { wrapper, mock }
  }

  const createCalls = (mock: ReturnType<typeof stubFetch>) =>
    mock.mock.calls.filter(([url, init]) => isCreate(urlOf(url), init))

  it('creates the prefilled draft, drops the gap and links to the draft in Strapi', async () => {
    const { wrapper, mock } = await mountLoaded(() => jsonResponse({ documentId: 'doc-new' }, 201))
    expect(wrapper.findAll('tbody tr')[0]?.text()).toContain('Make 1')
    await wrapper.get('tbody button').trigger('click')

    await vi.waitFor(() => {
      expect(wrapper.get('[role="status"].created a').attributes('href')).toMatch(
        /api::data-story\.data-story\/doc-new$/
      )
    })
    const body = JSON.parse((createCalls(mock)[0]?.[1] as RequestInit).body as string) as Record<string, unknown>
    expect(body).toMatchObject({ title: 'Make 1 в Україні', slug: 'make-1-ukraine', brandSlug: 'make-1' })
    expect(wrapper.get('[role="status"].created').text()).toContain('Draft created for Make 1.')
    expect(wrapper.get('[role="status"].created a').text()).toBe('Finish Make 1 in Strapi')
    expect(wrapper.get('[role="status"].created a').attributes('rel')).toContain('noopener')

    // The story list was read again, so the make is no longer a gap.
    await vi.waitFor(() => {
      expect(wrapper.findAll('tbody tr')[0]?.text()).toContain('Make 2')
    })
    expect(wrapper.get('caption').text()).toContain('29 of 30 makes have no data story')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('disables every button and says "Creating draft..." on the clicked row while the request is open', async () => {
    let release: (response: Response) => void = () => undefined
    const pending = new Promise<Response>(resolve => {
      release = resolve
    })
    const slugs: string[] = []
    stubFetch((url, init) => {
      if (url === '/api/graphql') return jsonResponse({ data: { makes } })
      if (isCreate(url, init)) return pending
      return jsonResponse(storiesBody(slugs))
    })
    const wrapper = mountView()
    await vi.waitFor(() => {
      expect(wrapper.find('table').exists()).toBe(true)
    })
    await wrapper.get('tbody button').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.get('tbody button').text()).toBe('Creating draft...')
    })
    const buttons = wrapper.findAll('tbody button')
    expect(buttons.every(b => b.attributes('disabled') !== undefined)).toBe(true)
    release(jsonResponse({ documentId: 'late' }, 201))
    await vi.waitFor(() => {
      expect(wrapper.find('[role="status"].created a').exists()).toBe(true)
    })
  })

  it.each([
    [503, 'Story creation is not configured on this API (no Strapi create token).'],
    [401, 'Your session is not an admin session. Sign in again.'],
    [403, 'Your session is not an admin session. Sign in again.'],
    [422, 'Strapi rejected the story, most likely because a story with this slug already exists.'],
    [502, 'The CMS did not accept the story. Try again, or create it in Strapi.']
  ])('explains a %i, keeps the gap and lets the editor try again', async (code, text) => {
    const { wrapper } = await mountLoaded(() => jsonResponse({}, code))
    await wrapper.get('tbody button').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.get('[role="alert"]').text()).toBe(`Make 1: ${text}`)
    })
    expect(wrapper.find('.created a').exists()).toBe(false)
    expect(wrapper.findAll('tbody tr')[0]?.text()).toContain('Make 1')
    expect(wrapper.get('tbody button').attributes('disabled')).toBeUndefined()
  })

  it('clears the error when the next attempt succeeds', async () => {
    let first = true
    const { wrapper } = await mountLoaded(() => {
      if (first) {
        first = false
        return jsonResponse({}, 502)
      }
      return jsonResponse({ documentId: 'doc-2' }, 201)
    })
    await wrapper.get('tbody button').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    })
    await wrapper.get('tbody button').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.find('.created a').exists()).toBe(true)
    })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})
