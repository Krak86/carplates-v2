import { describe, expect, it } from 'vitest'

import { curationQueueSchema, parseReviewForm, reviewVariables } from '@/lib/curation'

function form(fields: Record<string, string | Blob>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

const valid = { brand: 'bmw', model: 'x5', title: 'File:BMW X5.jpg', decision: 'rejected' }

describe('parseReviewForm', () => {
  it('reads a valid form and ignores the extra fields Next adds', () => {
    expect(parseReviewForm(form({ ...valid, $ACTION_ID_x: '' }))).toEqual(valid)
  })

  it('refuses a missing, empty, oversized or non-text field', () => {
    expect(parseReviewForm(form({ brand: 'bmw', model: 'x5', decision: 'approved' }))).toBeNull()
    expect(parseReviewForm(form({ ...valid, title: '' }))).toBeNull()
    expect(parseReviewForm(form({ ...valid, title: 'x'.repeat(501) }))).toBeNull()
    expect(parseReviewForm(form({ ...valid, brand: new Blob(['x']) }))).toBeNull()
  })

  it('accepts only the two decisions', () => {
    expect(parseReviewForm(form({ ...valid, decision: 'approved' }))?.decision).toBe('approved')
    expect(parseReviewForm(form({ ...valid, decision: 'deleted' }))).toBeNull()
    expect(parseReviewForm(form({ ...valid, decision: 'REJECTED' }))).toBeNull()
  })
})

describe('reviewVariables', () => {
  it('sends the decision as the GraphQL enum', () => {
    expect(reviewVariables({ brand: 'bmw', model: 'x5', title: 't', decision: 'approved' })).toEqual({
      brand: 'bmw',
      model: 'x5',
      title: 't',
      decision: 'APPROVED'
    })
  })
})

describe('curationQueueSchema', () => {
  const candidate = {
    brand: 'bmw',
    model: 'x5',
    title: 'File:BMW X5.jpg',
    imageUrl: 'https://upload.wikimedia.org/x.jpg',
    imageWidth: 1280,
    imageHeight: 720,
    photoYear: null,
    attrAuthor: null,
    attrLicense: 'CC BY-SA 4.0',
    attrLicenseUrl: null,
    bucket: 'black',
    quality: 1.2
  }

  it('parses a queue page', () => {
    const parsed = curationQueueSchema.parse({ wikiCandidateQueue: { pending: 3, candidates: [candidate] } })
    expect(parsed.wikiCandidateQueue.candidates[0]?.title).toBe('File:BMW X5.jpg')
  })

  it('fails on a null queue (the token was refused) and on a bad candidate', () => {
    expect(curationQueueSchema.safeParse({ wikiCandidateQueue: null }).success).toBe(false)
    expect(
      curationQueueSchema.safeParse({
        wikiCandidateQueue: { pending: 1, candidates: [{ ...candidate, imageWidth: 'wide' }] }
      }).success
    ).toBe(false)
  })
})
