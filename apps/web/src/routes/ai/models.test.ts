import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import en from '@/i18n/en.json'
import ru from '@/i18n/ru.json'
import ua from '@/i18n/ua.json'
import { AI_FEATURES, AI_MODELS, AI_PLACES, modelsOfFeature } from '@/routes/ai/models'

// The `/ai` page has to follow the repo: each pinned model found here must be listed in `models.ts`, and each listed
// pin must still exist. A new way of pinning a model (another lock file, another folder) needs a new source below.
const root = resolve(__dirname, '../../../../..')
const read = (path: string): string => readFileSync(join(root, path), 'utf8')
const matches = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map(m => m[1] as string)

// The vision towers are gitignored (downloaded at image build), so CI has no such file: they are read from
// `model_guess.py` instead, and skipped here to make a local run see what CI sees.
const onnxFiles = (dir: string): string[] =>
  readdirSync(join(root, dir)).filter(name => name.endsWith('.onnx') && !name.endsWith('_vision_int8.onnx'))

/** Hugging Face ids written in non-test TypeScript sources. */
const hubIds = (): string[] =>
  ['apps/web/src', 'apps/api/src', 'packages/ai/src', 'scripts/src'].flatMap(dir =>
    readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
      .filter(name => /\.tsx?$/.test(name) && !name.includes('.test.') && !/routes[\\/]ai[\\/]/.test(name))
      .flatMap(name => matches(read(join(dir, name)), /['"`]((?:Xenova|onnx-community)\/[\w.-]+)/g))
  )

const alprLock = JSON.parse(read('services/alpr/car_models.lock.json')) as {
  alpr: { detector: { model: string }; ocr: { model: string } }
  models: Record<string, { repo: string }>
}

const found = [
  ...new Set([
    alprLock.alpr.detector.model,
    alprLock.alpr.ocr.model,
    ...Object.values(alprLock.models).map(m => m.repo),
    ...onnxFiles('services/alpr/models'),
    ...onnxFiles('apps/web/public/models'),
    ...matches(read('services/alpr/model_guess.py'), /"file": "([\w.-]+\.onnx)"/g),
    ...matches(read('services/asr/Dockerfile'), /\$\{HF\}\/([\w.-]+)/g),
    ...matches(read('infra/docker-compose.prod.yml'), /\/models\/([\w.-]+\.gguf)/g),
    ...matches(read('apps/api/src/env.ts'), /GEMINI_CHAT_MODEL: .*default\('([^']+)'\)/g),
    ...matches(read('services/alpr/requirements.in'), /^(rapidocr-onnxruntime)/gm),
    ...hubIds()
  ])
]

const pins = AI_MODELS.flatMap(m => m.pins ?? [])

describe('/ai model list', () => {
  it('lists every model the repo pins', () => {
    expect(found.filter(id => !pins.includes(id))).toEqual([])
  })

  it('pins nothing the repo no longer has', () => {
    expect(pins.filter(pin => !found.includes(pin))).toEqual([])
  })

  it('has unique model ids and at least one model per feature and place', () => {
    expect(new Set(AI_MODELS.map(m => m.id)).size).toBe(AI_MODELS.length)
    expect(AI_FEATURES.filter(f => modelsOfFeature(f.id).length === 0)).toEqual([])
    expect(AI_PLACES.filter(p => !AI_MODELS.some(m => m.place === p))).toEqual([])
  })

  it.each([
    ['ua', ua],
    ['ru', ru],
    ['en', en]
  ])('has the %s strings of every model, feature and place', (_lang, dictionary) => {
    const keys = [
      ...AI_MODELS.map(m => `ai.model.${m.id}`),
      ...AI_FEATURES.flatMap(f => [`ai.feature.${f.id}.name`, `ai.feature.${f.id}.text`]),
      ...AI_PLACES.flatMap(p => [`ai.place.${p}.h`, `ai.place.${p}.text`])
    ]
    expect(keys.filter(key => !(key in dictionary))).toEqual([])
  })
})
