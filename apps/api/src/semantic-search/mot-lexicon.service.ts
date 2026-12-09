import { Inject, Injectable } from '@nestjs/common'
import { EMBEDDING_MODEL } from '@carplates/ai'
import { aiChunks, brandPronunciation, catalogModel } from '@carplates/db'
import { buildMotLexicon, type MotLexicon, type MotLexiconEntry } from '@carplates/shared'
import { and, eq, inArray } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'

/** The names change only with a catalog build or `pnpm ai:index`: an hour-old lexicon is fine. */
const LEXICON_TTL_MS = 60 * 60 * 1000

/**
 * Names of the models the `mot` index covers (the `models` of its chunks) for the query resolver (A5c): catalog make / model
 * names, the make slug, and the ua / ru respelling of the make ("Фольксваген"), so a ua / ru question finds its model.
 */
@Injectable()
export class MotLexiconService {
  private cached: { at: number; lexicon: MotLexicon } | null = null
  private loading: Promise<MotLexicon> | null = null

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async get(): Promise<MotLexicon> {
    if (this.cached && Date.now() - this.cached.at < LEXICON_TTL_MS) return this.cached.lexicon
    this.loading ??= this.read()
      .then(lexicon => {
        // An empty lexicon (no `mot` chunks yet) is never cached: the next read must see a freshly built index.
        this.cached = lexicon.models.size > 0 ? { at: Date.now(), lexicon } : null
        return lexicon
      })
      .finally(() => {
        this.loading = null
      })
    return this.loading
  }

  private async read(): Promise<MotLexicon> {
    const { db } = this.dbService
    // One language is enough: every mot doc exists in all three, with the same `models`.
    const docs = await db
      .selectDistinct({ models: aiChunks.models })
      .from(aiChunks)
      .where(and(eq(aiChunks.source, 'mot'), eq(aiChunks.lang, 'en'), eq(aiChunks.model, EMBEDDING_MODEL)))
    const keys = new Set(docs.flatMap(d => d.models ?? []))
    const makes = [...new Set([...keys].map(k => k.split('/')[0] ?? ''))].filter(Boolean)
    if (keys.size === 0) return buildMotLexicon([])
    const [models, respells] = await Promise.all([
      db
        .select({
          makeSlug: catalogModel.makeSlug,
          modelSlug: catalogModel.modelSlug,
          makeName: catalogModel.makeName,
          modelName: catalogModel.modelName
        })
        .from(catalogModel)
        .where(inArray(catalogModel.makeSlug, makes)),
      db
        .select({ slug: brandPronunciation.brandSlug, respell: brandPronunciation.respell })
        .from(brandPronunciation)
        .where(inArray(brandPronunciation.brandSlug, makes))
    ])
    const respellBySlug = new Map<string, string[]>()
    for (const r of respells)
      if (r.respell) respellBySlug.set(r.slug, [...(respellBySlug.get(r.slug) ?? []), r.respell])
    const entries: MotLexiconEntry[] = []
    for (const m of models) {
      const key = `${m.makeSlug}/${m.modelSlug}`
      if (!keys.has(key)) continue
      entries.push({
        key,
        makeNames: [m.makeName, m.makeSlug.replace(/-/g, ' '), ...(respellBySlug.get(m.makeSlug) ?? [])],
        modelNames: [m.modelName, m.modelSlug]
      })
    }
    return buildMotLexicon(entries)
  }
}
