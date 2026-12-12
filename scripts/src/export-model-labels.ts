/**
 * Writes `services/alpr/models/car_labels.json`: one label per catalog model with UA registrations (the classes of the photo
 * model guess), keyed `make_slug/model_slug`, with the prompt text the text encoder embeds (`pnpm alpr:labels`). The Cyrillic
 * prompt uses the make's `ua` respelling from `brand_pronunciation` (accent marks stripped), else the make name.
 *
 *   pnpm export:model-labels                 # → services/alpr/models/car_labels.json
 *   pnpm export:model-labels --out ./x.json
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { brandPronunciation, catalogModel, createDb } from '@carplates/db'
import { eq, gt } from 'drizzle-orm'

export type CarLabel = {
  key: string
  make: string
  model: string
  makeName: string
  modelName: string
  n: number
  prompts: { en: string; ua: string }
}

/** Respelling as plain Cyrillic: drops combining accents ("Ла́да" → "Лада") and anything that is not letters/digits/space/dash. */
export function plainCyrillic(respell: string | null | undefined): string | null {
  const s = (respell ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .trim()
  return /\p{L}/u.test(s) ? s : null
}

export function labelFor(
  r: { makeSlug: string; modelSlug: string; makeName: string; modelName: string; n: number },
  uaMake: string | null
): CarLabel {
  const modelName = r.modelName.startsWith(r.makeName) ? r.modelName.slice(r.makeName.length).trim() : r.modelName
  return {
    key: `${r.makeSlug}/${r.modelSlug}`,
    make: r.makeSlug,
    model: r.modelSlug,
    makeName: r.makeName,
    modelName: r.modelName,
    n: r.n,
    prompts: {
      en: `a photo of a ${r.makeName} ${modelName} car`,
      ua: `фото автомобіля ${uaMake ?? r.makeName} ${modelName}`
    }
  }
}

async function main(): Promise<void> {
  const i = process.argv.indexOf('--out')
  const out =
    i > 0 && process.argv[i + 1]
      ? process.argv[i + 1]!
      : join(import.meta.dirname, '..', '..', 'services', 'alpr', 'models', 'car_labels.json')
  const { db, close } = createDb()
  try {
    const models = await db
      .select({
        makeSlug: catalogModel.makeSlug,
        modelSlug: catalogModel.modelSlug,
        makeName: catalogModel.makeName,
        modelName: catalogModel.modelName,
        n: catalogModel.n
      })
      .from(catalogModel)
      .where(gt(catalogModel.n, 0))
      .orderBy(catalogModel.makeSlug, catalogModel.modelSlug)
    const ua = await db
      .select({ slug: brandPronunciation.brandSlug, respell: brandPronunciation.respell })
      .from(brandPronunciation)
      .where(eq(brandPronunciation.lang, 'ua'))
    const uaOf = new Map(ua.map(r => [r.slug, plainCyrillic(r.respell)]))
    const labels = models.map(m => labelFor(m, uaOf.get(m.makeSlug) ?? null))
    await mkdir(dirname(out), { recursive: true })
    await writeFile(out, JSON.stringify({ version: 1, labels }) + '\n')
    const withUa = labels.filter(l => l.prompts.ua.includes('фото автомобіля') && uaOf.get(l.make)).length
    console.log(`wrote ${labels.length} labels (${withUa} with a Cyrillic make) to ${out}`)
  } finally {
    await close()
  }
}

if (process.argv[1]?.endsWith('export-model-labels.ts')) await main()
