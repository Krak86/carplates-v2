import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { createHttp, type Fetch } from './ai-check-http.js'
import { readPins, type Pin } from './ai-check-pins.js'
import { fingerprint, renderReport } from './ai-check-report.js'
import { checkPin, type Row } from './ai-check-upstream.js'

const OLD = 'a'.repeat(40)
const NEW = 'b'.repeat(40)
const SHA = '1'.repeat(64)
const SHA2 = '2'.repeat(64)

/** No network: every URL a test expects is in `routes`, anything else is a 404. */
function httpFor(routes: Record<string, unknown>, extra: { geminiKey?: string } = {}) {
  const fetch = vi.fn<Fetch>(async url => {
    const body = routes[url]
    if (body instanceof Response) return body.clone()
    if (body === undefined) return new Response('', { status: 404 })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body))
  })
  return { fetch, http: createHttp({ fetch, sleep: async () => {}, ...extra }) }
}

describe('readPins (the real repo files)', () => {
  const pins = readPins(join(import.meta.dirname, '..', '..'))
  const repos = pins.flatMap(p => (p.kind === 'hf' ? [p.repo] : []))

  it('finds every model repo with a full commit', () => {
    expect(repos).toEqual(
      expect.arrayContaining([
        'Xenova/multilingual-e5-small',
        'Xenova/opus-mt-nl-en',
        'Xenova/opus-mt-en-uk',
        'Xenova/opus-mt-en-ru',
        'onnx-community/depth-anything-v2-small',
        'Xenova/nllb-200-distilled-600M',
        'Xenova/segformer-b0-finetuned-ade-512-512',
        'onnx-community/siglip2-base-patch16-224-ONNX',
        'Xenova/clip-vit-base-patch32',
        'TelegramMessenger/TinyASR',
        'google/gemma-4-E2B-it-qat-q4_0-gguf'
      ])
    )
    for (const pin of pins) if (pin.kind === 'hf') expect(pin.revision).toMatch(/^[0-9a-f]{40}$/)
  })

  it('finds the other kinds', () => {
    const kinds = new Set(pins.map(p => p.kind))
    expect([...kinds].sort()).toEqual(['asset', 'committed', 'gemini', 'hf', 'llama', 'pypi', 'vendor'])
    // One llama.cpp row: compose and the bench script pin the same image.
    expect(pins.filter(p => p.kind === 'llama')).toHaveLength(1)
  })
})

describe('checkPin', () => {
  const repo = 'org/model'
  const api = 'https://huggingface.co/api/models/org/model'
  const pin: Pin = { kind: 'hf', name: repo, repo, revision: OLD, files: [{ path: 'onnx/m.onnx', sha256: SHA }] }
  const file = (oid: string) => ({ type: 'file', path: 'onnx/m.onnx', oid, lfs: { oid } })

  it('is up to date on the same revision', async () => {
    const { http } = httpFor({ [api]: { sha: OLD } })
    expect(await checkPin(http, pin)).toMatchObject({ status: 'current' })
  })

  it('stays up to date when the repo moved but the pinned file did not', async () => {
    const { http } = httpFor({ [api]: { sha: NEW }, [`${api}/tree/${NEW}?recursive=true`]: [file(SHA)] })
    expect(await checkPin(http, pin)).toMatchObject({ status: 'current', note: expect.stringContaining('moved') })
  })

  it('reports the new revision and sha256 of a changed file', async () => {
    const { http } = httpFor({ [api]: { sha: NEW }, [`${api}/tree/${NEW}?recursive=true`]: [file(SHA2)] })
    expect(await checkPin(http, pin)).toMatchObject({
      status: 'update',
      changes: [`revision ${NEW}`, `onnx/m.onnx: sha256 ${SHA2}`]
    })
  })

  it.each([
    ['a missing page', new Response('', { status: 404 })],
    ['a server error', new Response('', { status: 504 })],
    ['a rate limit', new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0' } })],
    ['an unexpected shape', { nope: true }]
  ])('is "unknown", never up to date, on %s', async (_what, answer) => {
    const { http } = httpFor({ [api]: answer })
    expect(await checkPin(http, pin)).toMatchObject({ status: 'unknown', latest: '?' })
  })

  it('retries a 504 and uses the answer that follows', async () => {
    const fetch = vi
      .fn<Fetch>()
      .mockResolvedValueOnce(new Response('', { status: 504 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ sha: OLD })))
    const http = createHttp({ fetch, sleep: async () => {} })
    expect(await checkPin(http, pin)).toMatchObject({ status: 'current' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('takes the highest b<number> llama.cpp release, not the first one', async () => {
    const releases = [{ tag_name: 'gguf-v1' }, { tag_name: 'b90' }, { tag_name: 'b120' }]
    const { http } = httpFor({ 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=30': releases })
    const row = await checkPin(http, { kind: 'llama', name: 'llama.cpp', build: 100, digest: `sha256:${SHA}` })
    expect(row).toMatchObject({ status: 'update', current: 'b100', latest: 'b120' })
    expect(row.changes).toEqual([expect.stringContaining('image digest unknown')])
  })

  it('names the newest llama.cpp build that has a server image', async () => {
    const manifest = 'https://ghcr.io/v2/ggml-org/llama.cpp/manifests'
    const { http } = httpFor({
      'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=30': [{ tag_name: 'b120' }],
      'https://ghcr.io/token?scope=repository:ggml-org/llama.cpp:pull': { token: 't' },
      [`${manifest}/server-b118`]: new Response('', { headers: { 'docker-content-digest': `sha256:${SHA2}` } })
    })
    const row = await checkPin(http, { kind: 'llama', name: 'llama.cpp', build: 100, digest: `sha256:${SHA}` })
    expect(row.changes).toEqual([`server-b118@sha256:${SHA2}`])
  })

  it('cannot check Gemini without a key', async () => {
    const { http, fetch } = httpFor({})
    const row = await checkPin(http, { kind: 'gemini', name: 'GEMINI_CHAT_MODEL', model: 'gemini-3.5-flash-lite' })
    expect(row.status).toBe('unknown')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends the GitHub token to the GitHub API only', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response('{}'))
    const http = createHttp({ fetch, githubToken: 't' })
    await http.request('https://api.github.com/x')
    await http.request('https://huggingface.co/x')
    expect(fetch.mock.calls[0]?.[1]?.headers).toHaveProperty('Authorization', 'Bearer t')
    expect(fetch.mock.calls[1]?.[1]?.headers).not.toHaveProperty('Authorization')
  })
})

describe('renderReport', () => {
  const rows: Row[] = [
    { name: 'a', current: '1', latest: '1', status: 'current' },
    { name: 'b', current: '1', latest: '2', status: 'update', changes: ['revision 2'] },
    { name: 'c', current: '1', latest: '?', status: 'unknown', note: 'HTTP 504 | retry' }
  ]

  it('counts, puts updates first and lists the changes', () => {
    const report = renderReport(rows, '2027-01-02')
    expect(report).toContain('**1 update(s)**, 1 unknown, 1 up to date')
    expect(report.indexOf('| b |')).toBeLessThan(report.indexOf('| a |'))
    expect(report).toContain('HTTP 504 \\| retry')
    expect(report).toContain('revision 2')
  })

  it('keeps the fingerprint until the updates change', () => {
    expect(fingerprint(rows)).toBe(fingerprint(rows.filter(r => r.status === 'update')))
    expect(fingerprint(rows)).not.toBe(fingerprint([]))
  })
})
