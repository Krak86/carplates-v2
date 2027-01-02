import { AutoModel, AutoTokenizer, env, FeatureExtractionPipeline } from '@huggingface/transformers'

/** Model id stored in `app.ai_chunks.model`; a different id means the row must be re-embedded. */
export const EMBEDDING_MODEL = 'Xenova/multilingual-e5-small'
/**
 * Hugging Face commit of the weights. A new revision may move the vectors: then every stored chunk needs `pnpm ai:index`
 * with a new model id, so check the file hashes first (`pnpm ai:check`).
 */
export const EMBEDDING_REVISION = '761b726dd34fb83930e26aab4e9ac3899aa1fa78'
/** Must equal `AI_EMBEDDING_DIMENSIONS` in `@carplates/db` (the `vector(384)` column). */
export const EMBEDDING_DIMENSIONS = 384

/** E5 was trained with these prefixes; without them retrieval quality drops. */
export const E5_PREFIX = { query: 'query: ', passage: 'passage: ' } as const
export type EmbedKind = keyof typeof E5_PREFIX

export type EmbedderOptions = {
  /** Where the ONNX weights are cached (downloaded on first use). Default: transformers.js default cache. */
  cacheDir?: string
  /** Never download: the weights must already be in `cacheDir` (the API container is read-only and has no HF access at runtime). */
  localOnly?: boolean
}

let extractor: Promise<FeatureExtractionPipeline> | undefined

/**
 * Not `pipeline()`: in transformers.js 4.3.2 it looks for the model's files on `main` whatever `revision` says, so an
 * offline load from a pinned cache would come up without its tokenizer.
 */
async function loadPinned(): Promise<FeatureExtractionPipeline> {
  const revision = EMBEDDING_REVISION
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(EMBEDDING_MODEL, { revision }),
    AutoModel.from_pretrained(EMBEDDING_MODEL, { revision, dtype: 'q8' })
  ])
  return new FeatureExtractionPipeline({ task: 'feature-extraction', tokenizer, model })
}

/** Lazy singleton: the first call loads (and, if needed, downloads) the model; later calls reuse it. */
function load(options: EmbedderOptions): Promise<FeatureExtractionPipeline> {
  extractor ??= (async (): Promise<FeatureExtractionPipeline> => {
    if (options.cacheDir) env.cacheDir = options.cacheDir
    if (options.localOnly) env.allowRemoteModels = false
    return loadPinned()
  })().catch((err: unknown) => {
    extractor = undefined // a failed load (offline, disk) must not poison later calls
    throw err
  })
  return extractor
}

/**
 * Embeds texts with multilingual-e5-small: E5 prefix, mean pooling, L2-normalized (cosine distance = dot product).
 * Inputs are embedded one batch at a time; callers pass at most a few dozen texts per call.
 */
export async function embed(texts: string[], kind: EmbedKind, options: EmbedderOptions = {}): Promise<number[][]> {
  if (texts.length === 0) return []
  const model = await load(options)
  const out = await model(
    texts.map(t => E5_PREFIX[kind] + t),
    { pooling: 'mean', normalize: true }
  )
  const rows = out.tolist() as number[][]
  if (rows.some(r => r.length !== EMBEDDING_DIMENSIONS)) {
    throw new Error(`embedder: expected ${EMBEDDING_DIMENSIONS} dims from ${EMBEDDING_MODEL}`)
  }
  return rows
}

/** Cosine similarity of two L2-normalized vectors. */
export function dot(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += (a[i] ?? 0) * (b[i] ?? 0)
  return s
}
