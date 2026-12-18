import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { FetchJsonError, fetchJson } from './fetch-json.js'

const schema = z.object({ ok: z.boolean() })
const opts = { timeoutMs: 1_000, maxBytes: 1_000 }

const stub = (impl: (url: unknown, init?: RequestInit) => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))

const kindOf = async (p: Promise<unknown>): Promise<string | undefined> => {
  try {
    await p
  } catch (err) {
    return err instanceof FetchJsonError ? err.kind : 'other'
  }
  return undefined
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchJson', () => {
  it('returns the parsed body', async () => {
    stub(async () => new Response('{"ok":true,"extra":1}'))
    await expect(fetchJson('https://x.test', schema, opts)).resolves.toEqual({ ok: true })
  })

  it('passes init through and adds an abort signal', async () => {
    stub(async () => new Response('{"ok":true}'))
    await fetchJson('https://x.test', schema, { ...opts, init: { method: 'POST' } })
    const init = vi.mocked(fetch).mock.calls[0]?.[1]
    expect(init?.method).toBe('POST')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it('rejects a timeout', async () => {
    stub(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        })
    )
    expect(await kindOf(fetchJson('https://x.test', schema, { ...opts, timeoutMs: 20 }))).toBe('timeout')
  })

  it('rejects a body over the cap while streaming (no Content-Length)', async () => {
    const big = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(400))
      }
    })
    stub(async () => new Response(big))
    expect(await kindOf(fetchJson('https://x.test', schema, opts))).toBe('too-large')
  })

  it('rejects a declared Content-Length over the cap without reading the body', async () => {
    stub(async () => new Response('{"ok":true}', { headers: { 'content-length': '999999' } }))
    expect(await kindOf(fetchJson('https://x.test', schema, opts))).toBe('too-large')
  })

  it('rejects a schema mismatch and invalid JSON', async () => {
    stub(async () => new Response('{"ok":"yes"}'))
    expect(await kindOf(fetchJson('https://x.test', schema, opts))).toBe('schema')
    stub(async () => new Response('<html>'))
    expect(await kindOf(fetchJson('https://x.test', schema, opts))).toBe('invalid-json')
  })

  it('reports the status of a non-ok answer and wraps network errors', async () => {
    stub(async () => new Response('{}', { status: 429 }))
    await expect(fetchJson('https://x.test', schema, opts)).rejects.toMatchObject({ kind: 'status', status: 429 })
    stub(async () => Promise.reject(new TypeError('fetch failed')))
    expect(await kindOf(fetchJson('https://x.test', schema, opts))).toBe('network')
  })

  it.each([
    'http://x.test',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://169.254.169.254/latest',
    'https://172.20.0.5/a',
    'https://[::1]/a',
    'https://user:pw@x.test',
    'not a url'
  ])('refuses the unsafe target %s without calling fetch', async url => {
    const fn = vi.fn(async () => new Response('{"ok":true}'))
    stub(fn)
    expect(await kindOf(fetchJson(url, schema, opts))).toBe('network')
    expect(fn).not.toHaveBeenCalled()
  })

  it('carries the status of an answer that fails later, and the headers of a status error', async () => {
    stub(async () => new Response(null, { status: 204 }))
    await expect(fetchJson('https://x.test', schema, opts)).rejects.toMatchObject({ kind: 'invalid-json', status: 204 })
    stub(async () => new Response('{"ok":"yes"}'))
    await expect(fetchJson('https://x.test', schema, opts)).rejects.toMatchObject({ kind: 'schema', status: 200 })
    stub(async () => new Response('{}', { status: 429, headers: { 'retry-after': '30' } }))
    const err = await fetchJson('https://x.test', schema, opts).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(FetchJsonError)
    expect((err as FetchJsonError).headers?.get('retry-after')).toBe('30')
  })

  it('parses the body of an accepted non-2xx status and still throws the others', async () => {
    const accepting = { ...opts, acceptStatus: [400] }
    stub(async () => new Response('{"ok":false}', { status: 400 }))
    await expect(fetchJson('https://x.test', schema, accepting)).resolves.toEqual({ ok: false })
    stub(async () => new Response('{"ok":false}', { status: 500 }))
    await expect(fetchJson('https://x.test', schema, accepting)).rejects.toMatchObject({ kind: 'status', status: 500 })
    stub(async () => new Response('nope', { status: 400 }))
    expect(await kindOf(fetchJson('https://x.test', schema, accepting))).toBe('invalid-json')
  })

  describe('allowInternal', () => {
    it.each(['http://alpr:8088/recognize', 'http://127.0.0.1:3100/loki', 'https://172.20.0.5/a'])(
      'reaches the configured internal target %s',
      async url => {
        const fn = vi.fn(async () => new Response('{"ok":true}'))
        stub(fn)
        await expect(fetchJson(url, schema, { ...opts, allowInternal: true })).resolves.toEqual({ ok: true })
        expect(fn).toHaveBeenCalledTimes(1)
      }
    )

    it.each(['ftp://x.test/a', 'file:///etc/passwd', 'not a url'])('still refuses %s', async url => {
      const fn = vi.fn(async () => new Response('{"ok":true}'))
      stub(fn)
      expect(await kindOf(fetchJson(url, schema, { ...opts, allowInternal: true }))).toBe('network')
      expect(fn).not.toHaveBeenCalled()
    })

    it('keeps the byte cap, status mapping and schema check', async () => {
      const internal = { ...opts, allowInternal: true }
      stub(async () => new Response('{"ok":true}', { headers: { 'content-length': '999999' } }))
      expect(await kindOf(fetchJson('http://alpr:8088/x', schema, internal))).toBe('too-large')
      stub(async () => new Response('{}', { status: 503 }))
      await expect(fetchJson('http://alpr:8088/x', schema, internal)).rejects.toMatchObject({
        kind: 'status',
        status: 503
      })
      stub(async () => new Response('{"ok":"yes"}'))
      expect(await kindOf(fetchJson('http://alpr:8088/x', schema, internal))).toBe('schema')
    })
  })
})
