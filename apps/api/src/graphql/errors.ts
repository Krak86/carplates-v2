import { unwrapResolverError } from '@apollo/server/errors'
import { ForbiddenError } from '@pothos/plugin-scope-auth'
import type { GraphQLFormattedError } from 'graphql'

/** A denied admin field is a `FORBIDDEN` error, not an internal one (Apollo's default code for any resolver throw). */
export function formatGraphqlError(formatted: GraphQLFormattedError, error: unknown): GraphQLFormattedError {
  return unwrapResolverError(error) instanceof ForbiddenError
    ? { ...formatted, extensions: { ...formatted.extensions, code: 'FORBIDDEN' } }
    : formatted
}
