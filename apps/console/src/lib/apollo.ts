import 'server-only'

import { registerApolloClient } from '@apollo/client-integration-nextjs'
import type { z } from 'zod'

import { getApiConfig } from '@/lib/api'
import { createApolloClient, runMutation, runQuery } from '@/lib/graphql'
import type { GraphqlMutation, GraphqlQuery } from '@/lib/graphql'

/** One client per request, shared by every Server Component of that request (React `cache()` inside `registerApolloClient`). */
const { getClient } = registerApolloClient(() => createApolloClient(getApiConfig()))

/** The way Server Components and Server Actions query the API's GraphQL: Zod-parsed `data`, see `runQuery`. */
export function gqlQuery<S extends z.ZodType>(options: GraphqlQuery<S>): Promise<z.output<S>> {
  return runQuery(getClient(), options)
}

/** The way Server Actions write through the API's GraphQL: always audited with `actingEmail`, Zod-parsed `data`, see `runMutation`. */
export function gqlMutate<S extends z.ZodType>(options: GraphqlMutation<S>): Promise<z.output<S>> {
  return runMutation(getClient(), options)
}
