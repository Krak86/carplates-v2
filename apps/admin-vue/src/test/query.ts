import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'

/** A client that never retries and never refetches by itself, so a failure shows up at once and a test is deterministic. */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
}

/** The `global.plugins` entry that installs Vue Query with a test client. */
export const queryPlugin = (client: QueryClient = createTestQueryClient()) =>
  [VueQueryPlugin, { queryClient: client }] as [typeof VueQueryPlugin, { queryClient: QueryClient }]

/** Runs a composable inside a throwaway component (it needs the app context: the plugin, the active scope). */
export function withQuery<T>(setup: () => T, client: QueryClient = createTestQueryClient()) {
  let result: T | undefined
  const wrapper = mount(
    defineComponent({
      setup() {
        result = setup()
        return () => null
      }
    }),
    { global: { plugins: [queryPlugin(client)] } }
  )
  if (result === undefined) throw new Error('the composable did not run')
  return { result, client, wrapper }
}
