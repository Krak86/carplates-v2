import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

import { DEFAULT_LOCALE, HREFLANG, LOCALES } from './src/lib/locales.ts'
import { env } from './src/env.ts'

// Static output (no adapter): Cloudflare Pages serves `dist/`. One React island (client:visible), see src/components.
export default defineConfig({
  site: env.SITE_URL,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  i18n: {
    defaultLocale: DEFAULT_LOCALE,
    locales: [...LOCALES],
    // uk lives at `/`, ru and en under `/ru/` and `/en/`
    routing: { prefixDefaultLocale: false }
  },
  integrations: [
    react(),
    sitemap({
      i18n: { defaultLocale: DEFAULT_LOCALE, locales: HREFLANG }
    })
  ],
  // A <meta> CSP with hashes of Astro's own inline scripts and styles (the island loader). Media comes from the CMS bucket.
  // frame-ancestors cannot be set in a <meta>: public/_headers sends X-Frame-Options instead.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: https://media.carsua.app",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'"
      ]
    }
  },
  devToolbar: { enabled: false }
})
