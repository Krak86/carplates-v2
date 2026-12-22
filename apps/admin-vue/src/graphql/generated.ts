import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core'
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] }
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never }
export type MakesQueryVariables = Exact<{ [key: string]: never }>

export type MakesQuery = { makes: Array<{ id: string; name: string; cars: number; modelCount: number }> }

export const MakesDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'Makes' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'makes' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'cars' } },
                { kind: 'Field', name: { kind: 'Name', value: 'modelCount' } }
              ]
            }
          }
        ]
      }
    }
  ]
} as unknown as DocumentNode<MakesQuery, MakesQueryVariables>
