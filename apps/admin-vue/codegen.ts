import type { CodegenConfig } from '@graphql-codegen/cli'

/** Typed documents from the committed contract (`pnpm --filter @carplates/api graphql:schema`). */
const config: CodegenConfig = {
  schema: '../../packages/graphql/schema.graphql',
  documents: 'src/graphql/*.graphql',
  generates: {
    'src/graphql/generated.ts': {
      plugins: ['typescript-operations', 'typed-document-node'],
      config: {
        useTypeImports: true,
        documentNodeImport: '@graphql-typed-document-node/core#TypedDocumentNode',
        enumsAsTypes: true,
        skipTypename: true,
        avoidOptionals: { field: true }
      }
    }
  },
  hooks: { afterAllFileWrite: ['prettier --write'] }
}

export default config
