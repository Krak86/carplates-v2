import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

import { DEFAULT_LOCALE, HREFLANG, LOCALES } from './src/lib/locales.ts'
import { env } from './src/env.ts'

// Host source, not the file path: the injected tag loads `beacon.min.js/v<hash>`, and a CSP path without a trailing
// slash matches only that exact path, so `.../beacon.min.js` blocked it on prod (checked 2026-12-21).
const CF_BEACON_URL = 'https://static.cloudflareinsights.com'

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
  // Cloudflare Web Analytics (zone automatic setup) injects the beacon and reports to the same host's /cdn-cgi/rum,
  // which default-src 'self' already covers. The Bot Fight Mode inline script cannot be allowed (hash changes per request).
  security: {
    csp: {
      scriptDirective: { resources: ["'self'", CF_BEACON_URL] },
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
