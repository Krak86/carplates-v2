// Vitest stand-in for the vite-plugin-pwa virtual module (only exists in a Vite build/dev server); see vitest.config.ts.
export function useRegisterSW(): {
  needRefresh: [boolean, () => void]
  offlineReady: [boolean, () => void]
  updateServiceWorker: () => Promise<void>
} {
  return { needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }
}
