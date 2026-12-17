import DataLoader from 'dataloader'
import type { CaRecall, CatalogMake } from '@carplates/shared'

import type { SchemaDeps } from './schema.js'

/** Request-scoped loaders: one per request, so a query that asks for the same make or model twice reads it once. */
export type Loaders = {
  /** Make slug → the make with its models. */
  make: DataLoader<string, CatalogMake | null>
  /** `{ brand, model }` display names → Canadian recall campaigns (empty when the model has no match). */
  recalls: DataLoader<{ brand: string; model: string }, CaRecall[], string>
}

export function createLoaders(deps: Pick<SchemaDeps, 'catalog' | 'recalls'>): Loaders {
  return {
    make: new DataLoader(slugs => Promise.all(slugs.map(slug => deps.catalog.make(slug)))),
    recalls: new DataLoader(
      keys => Promise.all(keys.map(async k => (await deps.recalls.recalls(k.brand, k.model)).match?.recalls ?? [])),
      { cacheKeyFn: k => `${k.brand}\u0000${k.model}` }
    )
  }
}
