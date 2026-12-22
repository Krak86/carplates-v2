import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { adminCmsListResponseSchema, adminCmsQuerySchema, adminCmsTypeSchema, strapiListSchema } from './adminCms.js'

const entry = {
  id: 7,
  documentId: 'doc',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  publishedAt: null
}
const meta = { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } }

describe('adminCmsQuerySchema', () => {
  it('defaults to the first page of drafts', () => {
    expect(adminCmsQuerySchema.parse({})).toEqual({ status: 'draft', page: 1, pageSize: 25 })
  })

  it('coerces URL strings and rejects out-of-range values', () => {
    expect(adminCmsQuerySchema.parse({ status: 'published', page: '2', pageSize: '100' })).toEqual({
      status: 'published',
      page: 2,
      pageSize: 100
    })
    for (const bad of [{ status: 'archived' }, { page: '0' }, { pageSize: '101' }, { pageSize: 'x' }])
      expect(adminCmsQuerySchema.safeParse(bad).success).toBe(false)
  })
})

describe('adminCmsTypeSchema', () => {
  it('accepts only the four Strapi plural names', () => {
    for (const ok of ['articles', 'data-stories', 'faqs', 'landing-blocks'])
      expect(adminCmsTypeSchema.parse(ok)).toBe(ok)
    for (const bad of ['users', 'article', '../admin', ''])
      expect(adminCmsTypeSchema.safeParse(bad).success).toBe(false)
  })
})

describe('Strapi envelope schemas', () => {
  it('keeps the content fields of an entry and accepts a missing locale', () => {
    const parsed = adminCmsListResponseSchema.parse({ data: [{ ...entry, title: 'Hello' }], meta })
    expect(parsed.data[0]).toMatchObject({ title: 'Hello', publishedAt: null })
  })

  it('rejects an entry without a documentId or with a non-numeric id, and a list without pagination', () => {
    expect(adminCmsListResponseSchema.safeParse({ data: [{ ...entry, documentId: undefined }], meta }).success).toBe(
      false
    )
    expect(adminCmsListResponseSchema.safeParse({ data: [{ ...entry, id: '7' }], meta }).success).toBe(false)
    expect(adminCmsListResponseSchema.safeParse({ data: [], meta: {} }).success).toBe(false)
  })

  it('wraps any entry schema in the same envelope', () => {
    const schema = strapiListSchema(z.object({ title: z.string() }))
    expect(schema.parse({ data: [{ title: 'a' }], meta }).data).toEqual([{ title: 'a' }])
    expect(schema.safeParse({ data: [{ title: 1 }], meta }).success).toBe(false)
  })
})
