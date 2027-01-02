// One lookup per kind of pin: what upstream has now, compared with what the repo pins.
import { z } from 'zod'

import type { Http } from './ai-check-http.js'
import type { Pin, PinnedFile } from './ai-check-pins.js'

export type Status = 'current' | 'update' | 'unknown' | 'info'

export type Row = {
  name: string
  current: string
  latest: string
  status: Status
  note?: string
  /** New revision + sha256 of what changed, one line each. */
  changes?: string[]
}

type Of<K extends Pin['kind']> = Extract<Pin, { kind: K }>

const HF = 'https://huggingface.co'
const GH = 'https://api.github.com/repos'

const short = (hash: string): string => hash.slice(0, 12)

const HfModel = z.object({ sha: z.string() })
const HfTree = z.array(
  z.object({ type: z.string(), path: z.string(), oid: z.string(), lfs: z.object({ oid: z.string() }).optional() })
)
type HfFile = z.infer<typeof HfTree>[number]

const Release = z.object({
  tag_name: z.string(),
  assets: z.array(z.object({ name: z.string(), digest: z.string().nullish(), browser_download_url: z.url() }))
})
type Asset = z.infer<typeof Release>['assets'][number]

/** Files that never change what a model answers. */
const isModelFile = (file: HfFile): boolean =>
  file.type === 'file' && !/(^|\/)\.|\.(md|png|jpe?g|svg|gif)$/i.test(file.path)

const tree = (http: Http, repo: string, revision: string): Promise<HfFile[]> =>
  http.pages(`${HF}/api/models/${repo}/tree/${revision}?recursive=true`, HfTree)

const fileSha = async (http: Http, repo: string, revision: string, file: HfFile): Promise<string> =>
  file.lfs?.oid ?? http.hash(`${HF}/${repo}/resolve/${revision}/${file.path}`)

/** Changed files of a repo that moved: the pinned ones by hash, or (no file list) every model file by git id. */
async function changedFiles(http: Http, pin: Of<'hf'>, head: string, latest: HfFile[]): Promise<string[]> {
  if (pin.files) {
    return pin.files.flatMap((file: PinnedFile) => {
      const now = latest.find(f => f.path === file.path)
      if (!now) return [`${file.path}: removed`]
      // A pinned file that is not in LFS has no sha256 in the listing; none of the pins is that small.
      if (!now.lfs) throw new Error(`${file.path} has no LFS hash upstream`)
      return now.lfs.oid === file.sha256 ? [] : [`${file.path}: sha256 ${now.lfs.oid}`]
    })
  }
  const before = new Map((await tree(http, pin.repo, pin.revision)).filter(isModelFile).map(f => [f.path, f.oid]))
  const changed: string[] = []
  for (const file of latest.filter(isModelFile)) {
    if (before.get(file.path) !== file.oid) {
      changed.push(`${file.path}: sha256 ${await fileSha(http, pin.repo, head, file)}`)
    }
    before.delete(file.path)
  }
  return [...changed, ...[...before.keys()].map(path => `${path}: removed`)]
}

async function checkHf(http: Http, pin: Of<'hf'>): Promise<Row> {
  const { sha: head } = await http.json(`${HF}/api/models/${pin.repo}`, HfModel)
  const row = { name: pin.name, current: short(pin.revision), latest: short(head) }
  if (head === pin.revision) return { ...row, status: 'current' }

  const latest = await tree(http, pin.repo, head)
  const changed = await changedFiles(http, pin, head, latest)
  let others = ''
  if (pin.watchDir) {
    const old = new Map((await tree(http, pin.repo, pin.revision)).map(f => [f.path, f.oid]))
    const names = latest
      .filter(f => isModelFile(f) && f.path.startsWith(`${pin.watchDir}/`) && old.get(f.path) !== f.oid)
      .map(f => f.path)
      .filter(path => !pin.files?.some(p => p.path === path))
    if (names.length > 0) others = `; other files new or changed: ${names.join(', ')}`
  }
  if (changed.length === 0) return { ...row, status: 'current', note: `repo moved, pinned files unchanged${others}` }
  return {
    ...row,
    status: 'update',
    note: `model files changed${others}`,
    changes: [`revision ${head}`, ...changed]
  }
}

async function assetSha(http: Http, asset: Asset): Promise<string> {
  // Assets uploaded before GitHub computed digests have none: hash the download.
  return asset.digest?.replace(/^sha256:/, '') ?? http.hash(asset.browser_download_url)
}

async function checkAsset(http: Http, pin: Of<'asset'>): Promise<Row> {
  const match = /github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+)$/.exec(pin.url)
  if (!match) throw new Error(`not a release asset URL: ${pin.url}`)
  const [, repo, tag, file] = match
  const release = await http.json(`${GH}/${repo}/releases/tags/${tag}`, Release)
  const asset = release.assets.find(a => a.name === file)
  if (!asset) throw new Error(`asset ${file} is gone from ${repo} ${tag}`)
  const sha = await assetSha(http, asset)
  const row = { name: pin.name, current: short(pin.sha256), latest: short(sha) }
  if (sha === pin.sha256) return { ...row, status: 'current' }
  return { ...row, status: 'update', note: 'the release asset was replaced', changes: [`${file}: sha256 ${sha}`] }
}

/** Where each committed file came from; the pin is the file itself. */
type Source = (http: Http, pin: Of<'committed'>) => Promise<Row>

const compare = (pin: Of<'committed'>, sha: string, where: string): Row => ({
  name: pin.name,
  current: short(pin.sha256),
  latest: short(sha),
  status: sha === pin.sha256 ? 'current' : 'update',
  note: where,
  changes: sha === pin.sha256 ? undefined : [`${where}: sha256 ${sha}`]
})

const fromHfFile =
  (repo: string, path: string): Source =>
  async (http, pin) => {
    const { sha: head } = await http.json(`${HF}/api/models/${repo}`, HfModel)
    const file = (await tree(http, repo, head)).find(f => f.path === path)
    if (!file) throw new Error(`${path} is gone from ${repo}`)
    return compare(pin, await fileSha(http, repo, head, file), `${repo}@${short(head)} ${path}`)
  }

const fromLatestRelease =
  (repo: string, assetName: string): Source =>
  async (http, pin) => {
    const releases = await http.json(`${GH}/${repo}/releases?per_page=30`, z.array(Release))
    for (const release of releases) {
      const asset = release.assets.find(a => a.name === assetName)
      if (asset) return compare(pin, await assetSha(http, asset), `${repo} ${release.tag_name}`)
    }
    throw new Error(`no release of ${repo} ships ${assetName}`)
  }

/** `2023mar` -> 2023 * 12 + 2, so the newer date code wins. */
function dateCode(name: string): number {
  const match = /_(\d{4})([a-z]{3})\.onnx$/.exec(name)
  const month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(match?.[2] ?? '') / 3
  return match ? Number(match[1]) * 12 + month : 0
}

const yunet: Source = async (http, pin) => {
  const dir = 'models/face_detection_yunet'
  const entries = await http.json(`${GH}/opencv/opencv_zoo/contents/${dir}`, z.array(z.object({ name: z.string() })))
  const newest = entries
    .map(e => e.name)
    .filter(name => dateCode(name) > 0)
    .sort((a, b) => dateCode(b) - dateCode(a))[0]
  if (!newest) throw new Error('no YuNet model in opencv_zoo')
  // The files are in Git LFS: the raw URL answers with the pointer, which carries the sha256.
  const pointer = await http.text(`https://raw.githubusercontent.com/opencv/opencv_zoo/main/${dir}/${newest}`)
  const sha = /oid sha256:([0-9a-f]{64})/.exec(pointer)?.[1]
  if (!sha) throw new Error(`no LFS pointer for ${newest}`)
  return compare(pin, sha, `opencv_zoo ${newest}`)
}

const COMMITTED_SOURCES: Readonly<Record<string, Source>> = {
  'face-detection-yunet-2026may.onnx': yunet,
  'face_detection_yunet_2026may.onnx': yunet,
  'modnet-q8.onnx': fromHfFile('Xenova/modnet', 'onnx/model_quantized.onnx'),
  'yolox_nano.onnx': fromLatestRelease('Megvii-BaseDetection/YOLOX', 'yolox_nano.onnx'),
  'plate-detector.onnx': fromLatestRelease('ankandrew/open-image-models', 'yolo-v9-t-384-license-plates-end2end.onnx')
}

async function checkCommitted(http: Http, pin: Of<'committed'>): Promise<Row> {
  const source = COMMITTED_SOURCES[pin.file]
  if (!source) throw new Error('no upstream known for this file: add it to COMMITTED_SOURCES')
  return source(http, pin)
}

async function checkLlama(http: Http, pin: Of<'llama'>): Promise<Row> {
  // `/releases/latest` answers with something else than the newest build: take the highest `b<number>` of the list.
  const releases = await http.json(
    `${GH}/ggml-org/llama.cpp/releases?per_page=30`,
    z.array(z.object({ tag_name: z.string() }))
  )
  const build = Math.max(...releases.map(r => Number(/^b(\d+)$/.exec(r.tag_name)?.[1] ?? 0)))
  if (!(build > 0)) throw new Error('no b<number> release in the list')
  const row = { name: pin.name, current: `b${pin.build}`, latest: `b${build}` }
  if (build <= pin.build) return { ...row, status: 'current' }

  const image = await llamaImage(http, pin.build, build)
  return { ...row, status: 'update', note: 'needs the VPS speed check (infra/vps/llm-bench.sh)', changes: [image] }
}

/** How many build numbers below the newest release are asked for an image. */
const IMAGE_SEARCH = 60

/** The newest build that can be pinned: not every release has a `server` image in the registry. */
async function llamaImage(http: Http, pinned: number, newest: number): Promise<string> {
  try {
    const { token } = await http.json(
      'https://ghcr.io/token?scope=repository:ggml-org/llama.cpp:pull',
      z.object({ token: z.string() })
    )
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json'
    }
    const oldest = Math.max(pinned + 1, newest - IMAGE_SEARCH + 1)
    for (let build = newest; build >= oldest; build--) {
      const url = `https://ghcr.io/v2/ggml-org/llama.cpp/manifests/server-b${build}`
      try {
        const manifest = await http.request(url, { method: 'HEAD', headers })
        const digest = manifest.headers.get('docker-content-digest')
        if (digest) return `server-b${build}@${digest}`
      } catch (err) {
        // Only "no such tag" moves on to an older build.
        if (!(err instanceof Error && err.message.startsWith('HTTP 404 '))) throw err
      }
    }
    return `no server image for b${oldest} - b${newest}`
  } catch (err) {
    return `image digest unknown: ${err instanceof Error ? err.message : String(err)}`
  }
}

async function checkVendor(http: Http, pin: Of<'vendor'>): Promise<Row> {
  const { sha: head } = await http.json(`${GH}/${pin.repo}/commits/main`, z.object({ sha: z.string() }))
  const row = { name: pin.name, current: short(pin.commit), latest: short(head) }
  if (head === pin.commit) return { ...row, status: 'current' }
  const diff = await http.json(
    `${GH}/${pin.repo}/compare/${pin.commit}...${head}`,
    z.object({ files: z.array(z.object({ filename: z.string() })) })
  )
  const ours = diff.files.map(f => f.filename).filter(name => /^(src\/|Cargo\.toml$|LICENSE$)/.test(name))
  // The compare API stops at 300 files: a cut list must not read as "nothing of ours changed".
  if (ours.length === 0 && diff.files.length < 300) {
    return { ...row, status: 'current', note: 'upstream moved outside the vendored files' }
  }
  return {
    ...row,
    status: 'update',
    note: `${ours.length || '300+'} vendored file(s) changed`,
    changes: [`commit ${head}`, ...ours]
  }
}

async function checkPypi(http: Http, pin: Of<'pypi'>): Promise<Row> {
  const Package = z.object({ info: z.object({ version: z.string() }) })
  const latest = (await http.json(`https://pypi.org/pypi/${pin.package}/json`, Package)).info.version
  let note: string | undefined
  if (pin.successor) {
    const next = (await http.json(`https://pypi.org/pypi/${pin.successor}/json`, Package)).info.version
    note = `successor package: ${pin.successor} ${next}`
  }
  return {
    name: pin.name,
    current: pin.version,
    latest,
    status: latest === pin.version ? 'current' : 'update',
    note
  }
}

async function checkGemini(http: Http, pin: Of<'gemini'>): Promise<Row> {
  if (!http.hasGeminiKey) throw new Error('needs GEMINI_API_KEY to list models')
  const { models } = await http.json(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    z.object({ models: z.array(z.object({ name: z.string() })) })
  )
  const ids = models.map(m => m.name.replace(/^models\//, ''))
  const version = (id: string): number => Number(/^gemini-(\d+(?:\.\d+)?)-flash-lite$/.exec(id)?.[1] ?? 0)
  const newest = [...ids].sort((a, b) => version(b) - version(a))[0]
  if (!newest || !version(newest)) throw new Error('no gemini-*-flash-lite in the model list')
  const row = { name: pin.name, current: pin.model, latest: newest }
  if (!ids.includes(pin.model)) return { ...row, status: 'update', note: 'the pinned model is no longer listed' }
  return { ...row, status: version(newest) > version(pin.model) ? 'update' : 'current' }
}

function lookup(http: Http, pin: Pin): Promise<Row> {
  switch (pin.kind) {
    case 'hf':
      return checkHf(http, pin)
    case 'asset':
      return checkAsset(http, pin)
    case 'committed':
      return checkCommitted(http, pin)
    case 'llama':
      return checkLlama(http, pin)
    case 'vendor':
      return checkVendor(http, pin)
    case 'pypi':
      return checkPypi(http, pin)
    case 'gemini':
      return checkGemini(http, pin)
  }
}

const pinnedValue = (pin: Pin): string => {
  if (pin.kind === 'hf') return short(pin.revision)
  if (pin.kind === 'llama') return `b${pin.build}`
  if (pin.kind === 'vendor') return short(pin.commit)
  if (pin.kind === 'pypi') return pin.version
  if (pin.kind === 'gemini') return pin.model
  return short(pin.sha256)
}

/** Never throws: a lookup that failed for any reason is "unknown". */
export async function checkPin(http: Http, pin: Pin): Promise<Row> {
  try {
    return await lookup(http, pin)
  } catch (err) {
    const note = err instanceof Error ? err.message : String(err)
    return { name: pin.name, current: pinnedValue(pin), latest: '?', status: 'unknown', note }
  }
}

/**
 * Silero VAD comes inside TinyASR's repo with no version in it, so this can only show what the model's authors released.
 */
export async function sileroRow(http: Http): Promise<Row> {
  const name = 'Silero VAD (upstream release)'
  const current = 'version not recorded'
  try {
    const release = await http.json(`${GH}/snakers4/silero-vad/releases/latest`, z.object({ tag_name: z.string() }))
    const note = 'the file is pinned through TinyASR (above)'
    return { name, current, latest: release.tag_name, status: 'info', note }
  } catch (err) {
    return { name, current, latest: '?', status: 'unknown', note: err instanceof Error ? err.message : String(err) }
  }
}
