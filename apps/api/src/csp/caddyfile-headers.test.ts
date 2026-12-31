import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Guards the header rules learned the hard way (PLAN.md "Helmet header review"): the Caddyfile is the only source of these
// headers, every CSP row referenced by a header exists, and Report-Only carries no directive browsers reject there.
const root = join(import.meta.dirname, '../../../..')
const caddyfile = readFileSync(join(root, 'infra/Caddyfile'), 'utf8')

const varRows = new Map(
  [...caddyfile.matchAll(/^\s*(csp_[a-z_]+)\s+"([^"]*)"\s*$/gm)].map(m => [m[1] as string, m[2] as string])
)
const cspHeaders = [...caddyfile.matchAll(/^\s*(Content-Security-Policy(?:-Report-Only)?)\s+"([^"]*)"\s*$/gm)].map(
  m => ({
    name: m[1] as string,
    value: m[2] as string
  })
)

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : path.endsWith('.ts') && !path.endsWith('.test.ts')
        ? [path]
        : []
  })

describe('infra/Caddyfile trusted_proxies (security-wiki step 18)', () => {
  const snippet = readFileSync(join(root, 'infra/cloudflare-ips.caddy'), 'utf8')
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8')

  it('imports the generated snippet instead of inlining the ranges', () => {
    expect(caddyfile).toContain('import /etc/caddy/cloudflare-ips.caddy')
    expect(caddyfile).not.toMatch(/^\s*trusted_proxies\s/m)
  })

  it('the baseline snippet is one trusted_proxies line of valid CIDRs', () => {
    const lines = snippet.split('\n').filter(l => l.trim() && !l.startsWith('#'))
    expect(lines).toHaveLength(1)
    const cidrs = (lines[0] as string).replace('trusted_proxies static', '').trim().split(/\s+/)
    expect(cidrs.length).toBeGreaterThanOrEqual(5)
    for (const c of cidrs) expect(c).toMatch(/^[0-9a-fA-F:.]+\/\d+$/)
  })

  it('compose mounts the snippet and the deploy never overwrites a refreshed copy', () => {
    expect(compose).toContain('./cloudflare-ips.caddy:/etc/caddy/cloudflare-ips.caddy')
    const wf = readFileSync(join(root, '.github/workflows/deploy-api.yml'), 'utf8')
    expect(wf).toContain('--ignore-existing infra/cloudflare-ips.caddy')
  })
})

describe('infra/Caddyfile partner API key', () => {
  it('is deleted from the site access log and from the default logger', () => {
    expect(caddyfile.match(/request>headers>X-Api-Key delete/g)).toHaveLength(2)
  })
})

describe('infra/Caddyfile security headers', () => {
  it('defines the site, Telegram-frame, GraphQL, partner portal and the two WordPress CSP headers independently', () => {
    expect(cspHeaders).toHaveLength(6)
  })

  it('the site policy skips /api/graphql, which gets default-src none and no framing', () => {
    expect(caddyfile).toMatch(
      /@notTelegramFrame not path \/telegram-frame\.html \/api\/graphql \/partners \/partners\/\*$/m
    )
    const gql = cspHeaders[2]?.value
    expect(gql).toContain("default-src 'none'")
    expect(gql).toContain("frame-ancestors 'none'")
  })

  it('every {vars.*} placeholder in a CSP header has a row', () => {
    for (const { value } of cspHeaders) {
      for (const [, name] of value.matchAll(/\{vars\.([a-z_]+)\}/g))
        expect(varRows.has(name as string), name).toBe(true)
    }
  })

  it('every CSP row is used by a header (no dead rows)', () => {
    const joined = cspHeaders.map(h => h.value).join(' ')
    for (const name of varRows.keys()) expect(joined, name).toContain(`{vars.${name}}`)
  })

  it('both CSP headers are enforced, not Report-Only', () => {
    for (const h of cspHeaders) expect(h.name).toBe('Content-Security-Policy')
  })

  it('upgrade-insecure-requests is in the enforced site policy only (a Report-Only header would log a console error per frame)', () => {
    const [site, frame] = cspHeaders
    expect(site?.value).toContain('{vars.csp_site_upgrade_insecure}')
    expect(varRows.get('csp_site_upgrade_insecure')).toBe('upgrade-insecure-requests')
    expect(frame?.value).not.toMatch(/upgrade/)
    for (const h of cspHeaders.filter(h => h.name.endsWith('Report-Only')))
      expect(h.value).not.toMatch(/upgrade-insecure-requests/)
  })

  it('every row is a single directive and ends up in the policy once', () => {
    for (const [name, row] of varRows) expect(row.includes(';'), name).toBe(false)
    for (const { value } of cspHeaders) {
      const names = [...value.matchAll(/\{vars\.([a-z_]+)\}/g)].map(m => varRows.get(m[1] as string)?.split(' ')[0])
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it('frame-ancestors stays self on both documents', () => {
    expect(varRows.get('csp_site_frame_ancestors')).toBe("frame-ancestors 'self'")
    expect(varRows.get('csp_frame_frame_ancestors')).toBe("frame-ancestors 'self'")
  })

  it('COOP is same-origin-allow-popups on the site and set exactly once there (same-origin would break the Google / Telegram popups)', () => {
    // The CMS vhost (last in the file) has its own, stricter value: see its describe block.
    const site = caddyfile.slice(0, caddyfile.search(/^cms\.carsua\.app \{$/m))
    const rows = [...site.matchAll(/^\s*Cross-Origin-Opener-Policy\s+"([^"]*)"/gm)]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.[1]).toBe('same-origin-allow-popups')
  })

  it('only the site may use the microphone (voice input); every other vhost keeps it off', () => {
    const rows = [...caddyfile.matchAll(/^\s*Permissions-Policy\s+"([^"]*)"/gm)].map(m => m[1] as string)
    expect(rows[0]).toBe('camera=(self), geolocation=(self), microphone=(self)')
    expect(rows.slice(1)).toHaveLength(3)
    for (const row of rows.slice(1)) expect(row).toContain('microphone=()')
  })

  it('HSTS is one year with includeSubDomains and preload (security-wiki step 17)', () => {
    const rows = [...caddyfile.matchAll(/^\s*Strict-Transport-Security\s+"([^"]*)"/gm)]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.[1]).toBe('max-age=31536000; includeSubDomains; preload')
  })

  it('CORP is same-site and the Server header is removed (step 16)', () => {
    expect(caddyfile).toMatch(/^\s*Cross-Origin-Resource-Policy\s+"same-site"\s*$/m)
    expect(caddyfile).toMatch(/^\s*-Server\s*$/m)
  })

  it('writes a JSON access log to stdout and skips /healthz (step 16)', () => {
    expect(caddyfile).toMatch(/log\s*\{\s*output stdout\s*format json\s*\}/)
    expect(caddyfile).toMatch(/^\s*log_skip \/healthz\s*$/m)
    expect(caddyfile).toMatch(/^\s*log_skip \/readyz\s*$/m)
  })

  it('keeps the admin API on: deploy-api.sh runs `caddy reload`, which needs it (so no `admin off`)', () => {
    expect(caddyfile).not.toMatch(/^\s*admin\s+off\b/m)
  })

  it('only Caddy sets COOP / Origin-Agent-Cluster / X-Permitted-Cross-Domain-Policies (api would double the values)', () => {
    const forbidden = /cross-origin-opener-policy|origin-agent-cluster|x-permitted-cross-domain-policies/i
    const offenders = sourceFiles(join(root, 'apps/api/src')).filter(f => forbidden.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('infra/Caddyfile Angular admin (/admin-ng/)', () => {
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8')

  it('serves the static build with an index.html fallback, before the api catch-all', () => {
    const admin = caddyfile.indexOf('handle_path /admin-ng/*')
    expect(admin).toBeGreaterThan(-1)
    expect(admin).toBeLessThan(caddyfile.indexOf('import api_upstream'))
    expect(caddyfile).toContain('root * /srv/admin-ng/current')
    expect(caddyfile).toMatch(/try_files \{path\} \/index\.html/)
  })

  it('caches hashed js/css as immutable and everything else as no-cache, with disjoint matchers', () => {
    // Caddy runs a matcher-less `header` after matcher ones, so a blanket "no-cache" overwrote the immutable value (found by running
    // Caddy locally, 2026-12-18). Both rules must carry a matcher, and the second must be the negation of the first.
    const start = caddyfile.indexOf('handle_path /admin-ng/*')
    const block = caddyfile.slice(start, caddyfile.indexOf('file_server', start))
    const hashed = /@hashed path_regexp (\S+)/.exec(block)?.[1]
    expect(hashed).toBeTruthy()
    expect(block).toContain(`@unhashed not path_regexp ${hashed}`)
    expect(block).toContain('header @hashed Cache-Control "public, max-age=31536000, immutable"')
    expect(block).toContain('header @unhashed Cache-Control "no-cache"')
    expect(block).not.toMatch(/^\s*header Cache-Control/m)
  })

  it('redirects /admin-ng to the trailing-slash base href', () => {
    expect(caddyfile).toMatch(/redir \* \/admin-ng\/ permanent/)
  })

  it('compose mounts the release folder read-only', () => {
    expect(compose).toContain('../admin-ng:/srv/admin-ng:ro')
  })
})

describe('infra/Caddyfile Vue admin (/admin-vue/)', () => {
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8')
  const start = caddyfile.indexOf('handle_path /admin-vue/*')
  const block = caddyfile.slice(start, caddyfile.indexOf('file_server', start))

  it('serves the static build before the api catch-all, with an index.html fallback for the history-mode router', () => {
    expect(start).toBeGreaterThan(-1)
    expect(start).toBeLessThan(caddyfile.indexOf('import api_upstream'))
    expect(block).toContain('root * /srv/admin-vue/current')
    // Deep links (/admin-vue/drafts) have no file: without this a reload is answered by the api (the SPA catch-all would be the wrong app).
    expect(block).toMatch(/try_files \{path\} \/index\.html/)
  })

  it('caches hashed js/css as immutable and everything else as no-cache, with disjoint matchers', () => {
    const hashed = /@hashed path_regexp (\S+)/.exec(block)?.[1]
    expect(hashed).toBeTruthy()
    expect(block).toContain(`@unhashed not path_regexp ${hashed}`)
    expect(block).toContain('header @hashed Cache-Control "public, max-age=31536000, immutable"')
    expect(block).toContain('header @unhashed Cache-Control "no-cache"')
    expect(block).not.toMatch(/^\s*header Cache-Control/m)
  })

  it('redirects /admin-vue to the trailing-slash base', () => {
    expect(caddyfile).toMatch(/redir \* \/admin-vue\/ permanent/)
  })

  it('gets no CSP of its own: the site policy (no unsafe-eval, no inline script) covers it', () => {
    expect(block).not.toMatch(/Content-Security-Policy/i)
  })

  it('compose mounts the release folder read-only and lib.sh creates it so Docker never makes it as root', () => {
    expect(compose).toContain('../admin-vue:/srv/admin-vue:ro')
    expect(readFileSync(join(root, 'infra/vps/lib.sh'), 'utf8')).toMatch(/mkdir -p .*\.\.\/admin-vue\/releases/)
  })
})

describe('infra/Caddyfile partner portal (/partners, stack expansion 11.13)', () => {
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8').replaceAll('\r\n', '\n')
  const service = compose.slice(compose.indexOf('\n  partners:'), compose.indexOf('\n  # WordPress demo site'))
  const site = caddyfile.slice(caddyfile.search(/^carsua\.app \{/m), caddyfile.search(/^cms\.carsua\.app \{/m))
  const rows = (prefix: string): string =>
    [...varRows]
      .filter(([n]) => n.startsWith(prefix))
      .map(([, v]) => v)
      .join('; ')

  it('proxies /partners to the portal before the api catch-all, with the verified visitor IP', () => {
    expect(site).toMatch(/@partners path \/partners \/partners\/\*\r?\n\s*handle @partners \{/)
    expect(site).toMatch(/reverse_proxy partners:8080 \{[^}]*header_up X-Forwarded-For \{client_ip\}/)
    expect(site.indexOf('handle @partners')).toBeLessThan(site.indexOf('import api_upstream'))
    expect(site.indexOf('handle @maint')).toBeLessThan(site.indexOf('handle @partners'))
  })

  it('has its own CSP: own scripts, styles and WebSocket only, nothing inline or eval, third-party sign-in avatars only', () => {
    const csp = rows('csp_partners_')
    expect(csp).toContain("script-src 'self' 'report-sample';")
    expect(csp).toContain("style-src 'self';")
    expect(csp).toContain("connect-src 'self' wss://carsua.app;")
    expect(csp).toContain("frame-ancestors 'self'")
    const avatarHosts = 'https://*.googleusercontent.com https://t.me https://*.telesco.pe'
    expect(csp).toContain(`img-src 'self' data: ${avatarHosts};`)
    expect(csp.replace(avatarHosts, '')).not.toMatch(/unsafe-|https:/)
  })

  it('the internal listener takes the portal routes and keeps the visitor IP the portal sends', () => {
    expect(caddyfile).toMatch(
      /@portal path \/api\/auth\/me \/api\/partners\/\*\r?\n\s*handle @portal \{\s*import api_upstream \{http\.request\.header\.X-Forwarded-For\}/
    )
    expect(service).toMatch(/^\s*PARTNERS_API_URL: http:\/\/caddy:8081$/m)
    expect(service).toMatch(/^\s*TRUST_PROXY: 'true'/m)
  })

  it('the portal has no route to the database network and keeps its form-token keys in a volume', () => {
    expect(service).toMatch(/^\s*networks: \[edge\]$/m)
    expect(service).toContain('partners_keys:/keys')
    expect(service).not.toContain('env_file')
  })
})

describe('infra/Caddyfile CMS vhost (cms.carsua.app, Phase 3 step 3.8)', () => {
  const vhost = (name: string): string => {
    const start = caddyfile.search(new RegExp(`^${name.replaceAll('.', '\\.')} \\{$`, 'm'))
    expect(start, `${name} vhost`).toBeGreaterThan(-1)
    return caddyfile.slice(start, caddyfile.indexOf('\n}\n', start))
  }
  const cms = vhost('cms.carsua.app')

  it('every vhost takes the origin certificate + Authenticated Origin Pulls from one shared snippet', () => {
    const snippet = caddyfile.slice(caddyfile.indexOf('(origin_tls) {'), caddyfile.indexOf('www.carsua.app {'))
    expect(snippet).toContain('tls /certs/origin.pem /certs/origin.key')
    expect(snippet).toContain('mode require_and_verify')
    for (const name of ['www.carsua.app', 'carsua.app', 'cms.carsua.app', 'console.carsua.app', 'wp.carsua.app'])
      expect(vhost(name), name).toMatch(/^\s*import origin_tls$/m)
    // No vhost may carry its own tls line: a copy that drifts could drop the client-certificate check.
    expect(caddyfile.match(/^\s*tls\s/gm)).toHaveLength(1)
  })

  it('proxies to the cms container only, never to the api', () => {
    expect(cms).toMatch(/reverse_proxy cms:1337\b/)
    expect(cms).not.toContain('api-blue')
    expect(cms).not.toContain('api-green')
  })

  it('leaves the CSP to Strapi (strapi::security) and adds none of the site CSP rows', () => {
    expect(cms).not.toMatch(/Content-Security-Policy/i)
    expect(cms).not.toContain('{vars.')
  })

  it('does not advertise the server software and allows media uploads up to the Cloudflare body cap', () => {
    expect(cms).toMatch(/^\s*-Server$/m)
    // Strapi no longer sends X-Powered-By (strapi::poweredBy is dropped), so Caddy has nothing to strip.
    expect(cms).not.toMatch(/^\s*-X-Powered-By$/m)
    expect(cms).toMatch(/max_size 100MB/)
  })

  it('sets the isolation headers Strapi leaves off (strapi::security turns COOP / CORP / COEP / Origin-Agent-Cluster off)', () => {
    // Why: @strapi/core 5.67.0 `strapi::security` defaults crossOriginOpenerPolicy / crossOriginResourcePolicy / originAgentCluster to false
    // (apps/cms/node_modules/@strapi/core/dist/middlewares/security.js; not read here, the api CI job has no CMS install).
    expect(cms).toMatch(/^\s*Cross-Origin-Opener-Policy "same-origin"$/m)
    expect(cms).toMatch(/^\s*Cross-Origin-Resource-Policy "same-site"$/m)
    expect(cms).toMatch(/^\s*Origin-Agent-Cluster "\?1"$/m)
    // The comment must not claim Strapi sets them again.
    expect(caddyfile).not.toMatch(/Strapi sets its own CSP, frame, HSTS, COOP/)
  })

  it('keeps the health probe out of the access log', () => {
    expect(cms).toMatch(/^\s*log_skip \/_health$/m)
  })
})

describe('infra/Caddyfile console (console.carsua.app + the internal api listener, PLAN.md 6.9.2)', () => {
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8')
  const block = (opening: string): string => {
    const start = caddyfile.search(new RegExp(`^${opening.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{$`, 'm'))
    expect(start, `${opening} block`).toBeGreaterThan(-1)
    return caddyfile.slice(start, caddyfile.indexOf('\n}', start))
  }

  it('the internal listener proxies the two console routes to the shared blue/green upstream and 404s the rest', () => {
    const internal = block('http://:8081')
    expect(internal).toMatch(/^\s*@console path \/api\/admin\/check \/api\/graphql$/m)
    expect(internal).toMatch(/handle @console \{\s*import api_upstream \{client_ip\}\s*\}/)
    expect(internal).toMatch(/handle \{\s*respond 404\s*\}/)
    expect(block('(api_upstream)')).toMatch(/reverse_proxy api-blue:3000 api-green:3000 \{[\s\S]*health_uri \/healthz/)
  })

  it('port 8081 is never published: compose publishes only 443', () => {
    expect([...compose.matchAll(/^\s*ports:\s*(.*)$/gm)].map(m => m[1])).toEqual(["['443:443']"])
  })

  it('the console calls the api through the internal listener', () => {
    expect(compose).toMatch(/^\s*API_URL: http:\/\/caddy:8081$/m)
    expect(block('console.carsua.app')).toMatch(/reverse_proxy console:3200\b/)
  })
})

describe('infra/Caddyfile WordPress demo site (wp.carsua.app, PLAN.md 7.4)', () => {
  const compose = readFileSync(join(root, 'infra/docker-compose.prod.yml'), 'utf8')
  const start = caddyfile.search(/^wp\.carsua\.app \{$/m)
  const block = caddyfile.slice(start, caddyfile.indexOf('\n}', start))
  const csp = (matcher: string): string =>
    new RegExp(`header @${matcher} \\{\\s*Content-Security-Policy "([^"]*)"`).exec(block)?.[1] ?? ''

  it('speaks FastCGI to wp with the verified visitor IP, over files mounted at the same path in both containers', () => {
    expect(start).toBeGreaterThan(-1)
    expect(block).toMatch(/php_fastcgi wp:9000 \{[^}]*env REMOTE_ADDR \{client_ip\}/)
    expect(block).toMatch(/^\s*root \* \/var\/www\/html$/m)
    expect(compose).toContain('wp_files:/var/www/html:ro')
    expect(compose).toContain('wp_files:/var/www/html\n')
  })

  it('blocks XML-RPC, config and backup files and PHP under uploads', () => {
    expect(block).toMatch(/^\s*@blocked_path path \/xmlrpc\.php\* \/wp-config\*/m)
    expect(block).toMatch(/^\s*respond @blocked_path 404$/m)
    expect(block).toMatch(/^\s*respond @blocked_file 404$/m)
    const source = /@blocked_file \{\s*path_regexp (.+)$/m.exec(block)?.[1] ?? ''
    expect(block).toMatch(/^\s*not path \/\.well-known\/\*$/m)
    const blocked = new RegExp(source.replace('(?i)', ''), 'i')
    for (const path of [
      '/.env',
      '/.git/config',
      '/wp-config.php.bak',
      '/dump.sql',
      '/index.php~',
      '/wp-content/debug.log',
      '/wp-content/uploads/2026/12/shell.php',
      '/wp-content/uploads/a.PHTML',
      '/wp-content/uploads/a.php/x'
    ])
      expect(blocked.test(path), path).toBe(true)
    for (const path of [
      '/',
      '/index.php',
      '/wp-login.php',
      '/wp-admin/load-scripts.php',
      '/wp-content/uploads/2026/12/a.jpg',
      '/wp-includes/js/dist/block-editor.min.js'
    ])
      expect(blocked.test(path), path).toBe(false)
  })

  // Caddy compiles regexps with Go's RE2: a lookaround is a startup error, which takes every site on this Caddy down.
  it('no path_regexp in the whole Caddyfile uses a lookaround', () => {
    for (const [line] of caddyfile.matchAll(/path_regexp .+$/gm)) expect(line).not.toMatch(/\(\?<?[=!]/)
  })

  it('only the admin and the login page may eval', () => {
    expect(csp('public')).toContain("default-src 'self'")
    expect(csp('public')).not.toContain('unsafe-eval')
    expect(csp('admin')).toContain("'unsafe-eval'")
    expect(block).toMatch(/^\s*@public not path \/wp-admin\* \/wp-login\.php$/m)
    expect(block).toMatch(/^\s*@admin path \/wp-admin\* \/wp-login\.php$/m)
  })

  it('the database sits on an internal network with WordPress only', () => {
    const db = compose.slice(compose.indexOf('\n  wp-db:'), compose.indexOf('\n  wp-cli:'))
    expect(db).toMatch(/^\s*networks: \[wp_net\]$/m)
    expect(compose).toMatch(/^ {2}wp_net:.*\n {4}internal: true$/m)
  })
})
