import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Static SPA served by Caddy at /admin-vue/ (Phase 4 step 7). Same-origin in dev too: the proxies keep the session
// cookie and the CMS calls off CORS (the CMS allows only https://carsua.app).
export default defineConfig({
  base: '/admin-vue/',
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      // `/cms/api/articles` -> the local Strapi (`pnpm cms:up`) `/api/articles`.
      '/cms': { target: 'http://localhost:1337', changeOrigin: true, rewrite: path => path.replace(/^\/cms/, '') }
    }
  },
  test: { name: 'admin-vue', environment: 'jsdom', include: ['src/**/*.test.ts'] }
})
