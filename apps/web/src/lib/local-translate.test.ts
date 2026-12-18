import { describe, it, expect, vi, beforeEach } from 'vitest'

import { detectOptions, opusSteps, translateLocally } from './local-translate'

const { pipeline, dispose, translator } = vi.hoisted(() => {
  const dispose = vi.fn(async () => {})
  const translator = Object.assign(
    vi.fn(async (s: string) => [{ translation_text: `T(${s})` }]),
    { dispose }
  )
  return { pipeline: vi.fn(async () => translator), dispose, translator }
})

vi.mock(import('@huggingface/transformers'), () => ({ pipeline, env: { backends: { onnx: {} } } }) as never)
vi.mock(import('./ort-env'), () => ({ configureOrtEnv: vi.fn() }))

describe('opusSteps', () => {
  it('pivots through English when neither side is English', () => {
    expect(opusSteps('nl', 'ua')).toEqual(['nl-en', 'en-uk'])
    expect(opusSteps('nl', 'ru')).toEqual(['nl-en', 'en-ru'])
  })

  it('is one step from or to English, and none for the same language', () => {
    expect(opusSteps('en', 'ua')).toEqual(['en-uk'])
    expect(opusSteps('nl', 'en')).toEqual(['nl-en'])
    expect(opusSteps('en', 'en')).toEqual([])
  })
})

describe('detectOptions', () => {
  it('offers the OPUS route with its download size and no built-in translator in a plain browser', async () => {
    const options = await detectOptions('nl', 'ua')
    expect(options.map(o => o.id)).toEqual(['opus'])
    expect(options[0]).toMatchObject({ status: 'download', sizeMb: 215 })
  })
})

describe('translateLocally (opus)', () => {
  beforeEach(() => {
    pipeline.mockClear()
    dispose.mockClear()
    translator.mockClear()
  })

  it('disposes the pipeline of every step', async () => {
    const out = await translateLocally('opus', 'Hallo', 'nl', 'ua', () => {})
    expect(out).toBe('T(T(Hallo))')
    expect(pipeline).toHaveBeenCalledTimes(2)
    expect(dispose).toHaveBeenCalledTimes(2)
  })

  it('disposes the pipeline when translating throws', async () => {
    translator.mockRejectedValueOnce(new Error('boom'))
    await expect(translateLocally('opus', 'Hallo', 'en', 'ua', () => {})).rejects.toMatchObject({ message: 'boom' })
    expect(dispose).toHaveBeenCalledTimes(1)
  })
})
