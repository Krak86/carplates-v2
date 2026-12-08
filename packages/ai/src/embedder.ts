import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

/** Model id stored in `app.ai_chunks.model`; a different id means the row must be re-embedded. */
export const EMBEDDING_MODEL = 'Xenova/multilingual-e5-small'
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

/** Lazy singleton: the first call loads (and, if needed, downloads) the model; later calls reuse it. */
function load(options: EmbedderOptions): Promise<FeatureExtractionPipeline> {
  extractor ??= (async (): Promise<FeatureExtractionPipeline> => {
    if (options.cacheDir) env.cacheDir = options.cacheDir
    if (options.localOnly) env.allowRemoteModels = false
    return (await pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: 'q8' })) as FeatureExtractionPipeline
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
