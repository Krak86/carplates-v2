// Reads every AI model / engine pin from the file that pins it. There is no second list here: a pin that moves to another
// file or shape makes its reader throw, so `pnpm ai:check` can never silently stop watching it.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { z } from 'zod'

/** One file of a Hugging Face repo, pinned by hash. */
export type PinnedFile = { path: string; sha256: string }

export type Pin =
  /** A repo at a commit. With `files` only those count; without, every model file of the repo does. */
  | { kind: 'hf'; name: string; repo: string; revision: string; files?: PinnedFile[]; watchDir?: string }
  /** A GitHub release asset (mutable, so the hash is the pin). */
  | { kind: 'asset'; name: string; url: string; sha256: string }
  /** A model file committed to this repo. */
  | { kind: 'committed'; name: string; file: string; sha256: string }
  | { kind: 'llama'; name: string; build: number; digest: string }
  /** Vendored source, pinned by the upstream commit it was copied from. */
  | { kind: 'vendor'; name: string; repo: string; commit: string }
  | { kind: 'pypi'; name: string; package: string; version: string; successor?: string }
  | { kind: 'gemini'; name: string; model: string }

export type ReadText = (path: string) => string

function one(text: string, pattern: RegExp, what: string): string {
  const value = pattern.exec(text)?.[1]
  if (!value) throw new Error(`ai:check: no ${what} found`)
  return value
}

const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
const commit = z.string().regex(/^[0-9a-f]{40}$/)

const Download = z.object({ url: z.url(), sha256 })
const Tower = z.object({ file: z.string(), sha256 })
const Lock = z.object({
  alpr: z.object({
    detector: Download.extend({ model: z.string(), package: z.string() }),
    ocr: z.object({ model: z.string(), package: z.string(), onnx: Download, config: Download })
  }),
  models: z.record(
    z.string(),
    z.object({ repo: z.string(), revision: commit, vision: Tower, text: Tower, tokenizer: Tower })
  )
})

function pypiPin(requirement: string, successor?: string): Pin {
  const [name = '', version = ''] = requirement.split('==')
  if (!name || !version) throw new Error(`ai:check: "${requirement}" is not an exact pin`)
  return { kind: 'pypi', name: `PyPI ${name}`, package: name, version, successor }
}

function lockPins(read: ReadText): Pin[] {
  const lock = Lock.parse(JSON.parse(read('services/alpr/car_models.lock.json')))
  const { detector, ocr } = lock.alpr
  const towers: Pin[] = Object.entries(lock.models).map(([id, m]) => ({
    kind: 'hf',
    name: id,
    repo: m.repo,
    revision: m.revision,
    files: [m.vision, m.text, m.tokenizer].map(f => ({ path: f.file, sha256: f.sha256 }))
  }))
  const rapidocr = one(read('services/alpr/requirements.txt'), /^(rapidocr-onnxruntime==[\w.]+)/m, 'rapidocr pin')
  return [
    ...towers,
    { kind: 'asset', name: detector.model, url: detector.url, sha256: detector.sha256 },
    { kind: 'asset', name: `${ocr.model} (weights)`, url: ocr.onnx.url, sha256: ocr.onnx.sha256 },
    { kind: 'asset', name: `${ocr.model} (config)`, url: ocr.config.url, sha256: ocr.config.sha256 },
    pypiPin(detector.package),
    pypiPin(ocr.package),
    pypiPin(rapidocr, 'rapidocr')
  ]
}

/** Models that transformers.js loads by id and revision from TypeScript. */
function transformersPins(read: ReadText): Pin[] {
  const repoPin = (repo: string, revision: string): Pin => ({ kind: 'hf', name: repo, repo, revision })
  const constant = (path: string, id: string): string =>
    one(read(path), new RegExp(`\\b${id} =\\s*'([^']+)'`), `${id} in ${path}`)
  const pair = (path: string, id: string, revision: string): Pin =>
    repoPin(constant(path, id), constant(path, revision))

  const translate = 'apps/web/src/lib/local-translate.ts'
  const opusBlock = one(read(translate), /OPUS_REVISIONS[^=]*=\s*\{([^}]*)\}/, 'OPUS_REVISIONS')
  const opus = [...opusBlock.matchAll(/'([\w-]+)':\s*'([0-9a-f]{40})'/g)].map(m =>
    repoPin(`Xenova/opus-mt-${m[1]}`, m[2] as string)
  )
  if (opus.length === 0) throw new Error('ai:check: OPUS_REVISIONS is empty')

  return [
    pair('packages/ai/src/embedder.ts', 'EMBEDDING_MODEL', 'EMBEDDING_REVISION'),
    ...opus,
    pair('apps/web/src/components/hero-fx/depth-types.ts', 'DEPTH_MODEL_ID', 'DEPTH_MODEL_REVISION'),
    pair('scripts/src/nllb.ts', 'NLLB_MODEL', 'NLLB_REVISION'),
    pair('scripts/src/wiki-paint-image.ts', 'MODEL', 'MODEL_REVISION')
  ]
}

function asrPins(read: ReadText): Pin[] {
  const dockerfile = read('services/asr/Dockerfile')
  const base = /^ARG HF=https:\/\/huggingface\.co\/(.+)\/resolve\/([0-9a-f]{40})\/(\S+)$/m.exec(dockerfile)
  if (!base) throw new Error('ai:check: no HF base in services/asr/Dockerfile')
  const [, repo = '', revision = '', dir = ''] = base
  const files = [...dockerfile.matchAll(/--checksum=sha256:([0-9a-f]{64}) \$\{HF\}\/([\w.-]+)/g)].map(m => ({
    path: `${dir}/${m[2]}`,
    sha256: m[1] as string
  }))
  if (files.length === 0) throw new Error('ai:check: no model files in services/asr/Dockerfile')
  const rules = read('.claude/rules/asr-rust.md')
  const vendorRepo = one(
    read('services/asr/vendor/tinyasr/Cargo.toml'),
    /^repository = "https:\/\/github\.com\/([^"]+)"/m,
    'tinyasr repository'
  )
  return [
    { kind: 'hf', name: 'TinyASR pack + Silero VAD', repo, revision, files, watchDir: dir },
    {
      kind: 'vendor',
      name: 'tinyasr engine (vendored)',
      repo: vendorRepo,
      commit: one(rules, /at commit `([0-9a-f]{40})`/, 'vendored tinyasr commit')
    }
  ]
}

function llmPins(read: ReadText): Pin[] {
  const deploy = read('infra/vps/deploy-api.sh')
  const value = (name: string): string => one(deploy, new RegExp(`^${name}=(\\S+)`, 'm'), `${name} in deploy-api.sh`)
  const bench = read('infra/vps/llm-bench.sh')
  const benchModels = [...bench.matchAll(/REPO=(\S+)\s+REV=(\S+)\s+FILE=(\S+)\s+SHA=(\S+)/g)]
  if (benchModels.length === 0) throw new Error('ai:check: no models in llm-bench.sh')
  const gguf = (name: string, repo: string, revision: string, file: string, hash: string): Pin => ({
    kind: 'hf',
    name,
    repo,
    revision,
    files: [{ path: file, sha256: hash }]
  })

  const pins: Pin[] = [
    gguf(value('LLM_FILE'), value('LLM_REPO'), value('LLM_REV'), value('LLM_FILE'), value('LLM_SHA'))
  ]
  for (const [, repo = '', revision = '', file = '', hash = ''] of benchModels) {
    // The bench repeats the production model; only a difference (or the extra comparison file) is worth a row.
    const same = pins.some(p => p.kind === 'hf' && p.revision === revision && p.files?.[0]?.sha256 === hash)
    if (!same) pins.push(gguf(`${file} (llm-bench.sh only)`, repo, revision, file, hash))
  }

  const images = ['infra/docker-compose.prod.yml', 'infra/vps/llm-bench.sh'].map(path => {
    const match = /llama\.cpp:server-b(\d+)@(sha256:[0-9a-f]{64})/.exec(read(path))
    if (!match) throw new Error(`ai:check: no llama.cpp image in ${path}`)
    return { path, build: Number(match[1]), digest: match[2] as string }
  })
  const distinct = [...new Map(images.map(i => [i.digest, i])).values()]
  for (const image of distinct) {
    const where = distinct.length > 1 ? ` (${image.path})` : ''
    pins.push({ kind: 'llama', name: `llama.cpp server${where}`, build: image.build, digest: image.digest })
  }
  return pins
}

/** Model files committed to the repo. The vision towers are downloaded at image build and live in the lock file. */
function committedPins(root: string): Pin[] {
  return ['apps/web/public/models', 'services/alpr/models'].flatMap(dir =>
    readdirSync(join(root, dir))
      .filter(name => name.endsWith('.onnx') && !name.endsWith('_vision_int8.onnx'))
      .sort()
      .map((name): Pin => {
        const bytes = readFileSync(join(root, dir, name))
        return {
          kind: 'committed',
          name: `${dir}/${name}`,
          file: name,
          sha256: createHash('sha256').update(bytes).digest('hex')
        }
      })
  )
}

export function readPins(root: string): Pin[] {
  const read: ReadText = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n')
  const gemini = one(read('apps/api/src/env.ts'), /GEMINI_CHAT_MODEL: .*default\('([^']+)'\)/, 'GEMINI_CHAT_MODEL')
  return [
    ...transformersPins(read),
    ...lockPins(read),
    ...committedPins(root),
    ...asrPins(read),
    ...llmPins(read),
    { kind: 'gemini', name: 'GEMINI_CHAT_MODEL', model: gemini }
  ]
}
