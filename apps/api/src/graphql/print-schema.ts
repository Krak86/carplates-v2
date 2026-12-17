import { printSchema } from 'graphql'
import type { GraphQLSchema } from 'graphql'

import { buildSchema } from './schema.js'
import type { SchemaDeps } from './schema.js'

/** The schema never calls a service while it is built, so the contract can be printed without a Nest app or a database. */
export function printContract(): string {
  const schema: GraphQLSchema = buildSchema({} as SchemaDeps)
  return printSchema(schema) + '\n'
}
