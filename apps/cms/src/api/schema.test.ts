import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PUBLIC_TYPES } from '../bootstrap/permissions'
import { DRAFT_CREATE_ROUTE, PUBLISHED_ONLY_ROUTE } from '../utils/published-only'

// Replaces the Strapi router factory with one that records its arguments: the real one needs a booted `strapi` global.
vi.mock(import('@strapi/strapi'), () => ({
  factories: {
    createCoreRouter: (
      uid: string,
      config?: { only?: string[]; except?: string[]; config?: Record<string, unknown> }
    ) => ({
      uid,
      config
    }),
    createCoreController: (uid: string) => ({ uid }),
    createCoreService: (uid: string) => ({ uid })
  } as never
}))

type Schema = {
  kind: string
  collectionName: string
  info: { singularName: string; pluralName: string; displayName: string }
  options?: { draftAndPublish?: boolean }
  pluginOptions?: { i18n?: { localized?: boolean } }
  attributes: Record<string, { pluginOptions?: { i18n?: { localized?: boolean } } }>
}

const apiDir = join(import.meta.dirname)
// Reads are public everywhere; the data story also has the token-only draft `create` of the Vue admin quick-create.
const READ_ACTIONS = ['find', 'findOne']
const WRITE_ROUTES: Record<string, { actions: string[]; config: Record<string, unknown> }> = {
  'data-story': { actions: ['create'], config: { create: DRAFT_CREATE_ROUTE } }
}
const types = readdirSync(apiDir, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort()

const readSchema = (type: string): Schema =>
  JSON.parse(readFileSync(join(apiDir, type, 'content-types', type, 'schema.json'), 'utf8')) as Schema

describe('content types', () => {
  it('are exactly the public types of the bootstrap permissions', () => {
    expect(types).toEqual([...PUBLIC_TYPES].sort())
  })

  describe.each(types)('%s', type => {
    const schema = readSchema(type)

    it('has draftAndPublish', () => {
      expect(schema.options?.draftAndPublish).toBe(true)
    })

    it('has i18n enabled', () => {
      expect(schema.pluginOptions?.i18n?.localized).toBe(true)
    })

    it('localizes the editorial fields it declares as localized, nothing is left undecided', () => {
      for (const [name, attribute] of Object.entries(schema.attributes)) {
        if (name === 'seo') continue
        expect(attribute.pluginOptions?.i18n?.localized, `${type}.${name}`).toBeTypeOf('boolean')
      }
    })

    it('is a collection type named after its folder', () => {
      expect(schema.kind).toBe('collectionType')
      expect(schema.info.singularName).toBe(type)
    })

    it('has a router that exposes find and findOne, plus only the write routes listed above', async () => {
      const router = (await import(`./${type}/routes/${type}.ts`)).default as {
        uid: string
        config?: { only?: string[]; except?: string[]; config?: Record<string, unknown> }
      }
      expect(router.uid).toBe(`api::${type}.${type}`)
      expect(router.config?.only).toEqual([...READ_ACTIONS, ...(WRITE_ROUTES[type]?.actions ?? [])])
      expect(router.config?.except).toBeUndefined()
    })

    it('guards the reads with the published-only policy and a write with the draft-create policy', async () => {
      const router = (await import(`./${type}/routes/${type}.ts`)).default as {
        config?: { config?: Record<string, unknown> }
      }
      expect(router.config?.config).toEqual({
        find: PUBLISHED_ONLY_ROUTE,
        findOne: PUBLISHED_ONLY_ROUTE,
        ...WRITE_ROUTES[type]?.config
      })
    })
  })
})
