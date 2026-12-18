import { inject } from '@angular/core'
import { ApolloClient, InMemoryCache } from '@apollo/client'
import { HttpLink } from 'apollo-angular/http'

import { GRAPHQL_URL } from '@/core/urls'

/** Apollo options for `provideApollo`: the admin session cookie rides along (same origin through Caddy / the dev proxy). */
export function apolloOptions(): ApolloClient.Options {
  return {
    link: inject(HttpLink).create({ uri: GRAPHQL_URL, withCredentials: true }),
    cache: new InMemoryCache()
  }
}
