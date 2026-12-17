import SchemaBuilder from '@pothos/core'
import type { CatalogMake, CatalogMakeSummary, CatalogSibling, SessionUser } from '@carplates/shared'
import type { GraphQLSchema } from 'graphql'

/** Per-request GraphQL context: the signed-in user (cookie session) or null. Loaders arrive with the DataLoader step. */
export type GraphqlContext = { sessionUser: SessionUser | null }

/** The Nest services the schema reads, passed in so the schema stays buildable (and testable) without a Nest app. */
export type SchemaDeps = {
  catalog: {
    makes: () => Promise<CatalogMakeSummary[]>
    make: (slug: string) => Promise<CatalogMake | null>
  }
}

/** Builds the schema. `printSchema(buildSchema(...))` is committed as `packages/graphql/schema.graphql`. */
export function buildSchema(deps: SchemaDeps): GraphQLSchema {
  const builder = new SchemaBuilder<{ Context: GraphqlContext }>({})

  const ModelRef = builder.objectRef<CatalogSibling>('Model')
  ModelRef.implement({
    description: 'A model page of the catalog.',
    fields: t => ({
      id: t.exposeString('model', { description: 'URL slug, e.g. `3series`.' }),
      name: t.exposeString('modelName'),
      cars: t.exposeInt('n', { description: 'Current passenger cars of the model in the registry.' })
    })
  })

  const MakeRef = builder.objectRef<CatalogMakeSummary>('Make')
  MakeRef.implement({
    description: 'A car make of the catalog.',
    fields: t => ({
      id: t.exposeString('make', { description: 'URL slug, e.g. `bmw`.' }),
      name: t.exposeString('makeName'),
      cars: t.exposeInt('n', { description: 'Current passenger cars of the make in the registry.' }),
      modelCount: t.exposeInt('modelCount'),
      models: t.field({
        type: [ModelRef],
        resolve: async make => (await deps.catalog.make(make.make))?.models ?? []
      })
    })
  })

  builder.queryType({
    fields: t => ({
      makes: t.field({
        type: [MakeRef],
        description: 'Every make, biggest first.',
        resolve: () => deps.catalog.makes()
      })
    })
  })

  return builder.toSchema()
}
