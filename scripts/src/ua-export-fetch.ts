/**
 * Polite fetch + disk cache + robots.txt for the ua-export.com research report (docs/bus-families-plan.md).
 * A **local research aid only**: nothing from the site is stored in the DB, shown in the app or re-hosted. At most
 * 0.5 requests/s, generic User-Agent, robots.txt read at runtime and obeyed, backs off on 429. Raw responses are
 * cached to scripts/.data/ua-export/ (gitignored), so a re-run or a resumed run re-fetches nothing.
 *
 *   tsx src/ua-export-fetch.ts                 # list the product URLs and cache every page (~810, ~30 min)
 *   tsx src/ua-export-fetch.ts --limit 5       # first N product pages, for a trial run
 *   tsx src/ua-export-fetch.ts --list          # list the product URLs only
 *   tsx src/ua-export-fetch.ts --rps 0.2       # slower (values above 0.5 are capped)
 *   tsx src/ua-export-fetch.ts --refresh       # re-fetch even if cached on disk
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { isAllowed, parseRobots } from './infocar-robots.js'
import type { RobotsRules } from './infocar-robots.js'
import { UA_EXPORT_ORIGIN, parseProductSitemaps, parseProductUrls } from './ua-export-sitemap.js'

const USER_AGENT = 'Mozilla/5.0 (compatible; research-fetch/1.0)'
const DATA_DIR = join(import.meta.dirname, '..', '.data', 'ua-export')
const MAX_RPS = 0.5
const MAX_ATTEMPTS = 4
const BACKOFF_MS = 30_000
const TIMEOUT_MS = 30_000

const log = (...m: unknown[]): void => {
  console.log(...m)
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

let minIntervalMs = 1000 / MAX_RPS
let lastRequestAt = 0

/** Slows the crawl down; anything faster than MAX_RPS (or not a positive number) keeps the MAX_RPS pace. */
export function setRps(rps: number): void {
  minIntervalMs = 1000 / (rps > 0 ? Math.min(rps, MAX_RPS) : MAX_RPS)
}

async function throttledFetch(url: string): Promise<Response> {
  const wait = lastRequestAt + minIntervalMs - Date.now()
  if (wait > 0) await sleep(wait)
  lastRequestAt = Date.now()
  return fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) })
}

/** The body, or `null` for a 404. A 429/503 that outlasts every back-off throws, to stop the whole run. */
async function download(url: string): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    let res: Response | undefined
    let body = ''
    try {
      res = await throttledFetch(url)
      if (res.status === 404) return null
      if (res.ok) body = await res.text()
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS) throw err
      await sleep(attempt * 3000)
      continue
    }
    if (res.ok) return body
    const limited = res.status === 429 || res.status === 503
    if (attempt >= MAX_ATTEMPTS || (!limited && res.status < 500)) throw new Error(`${url}: status ${res.status}`)
    const retryAfterMs = Number(res.headers.get('retry-after')) * 1000 || 0
    const waitMs = limited ? Math.max(retryAfterMs, BACKOFF_MS * 2 ** (attempt - 1)) : attempt * 3000
    log(`  status ${res.status}, waiting ${Math.round(waitMs / 1000)} s`)
    await sleep(waitMs)
  }
}

/** A short, collision-free file name: product slugs are long enough to break Windows path limits. */
function cachePathFor(url: string): string {
  const { pathname } = new URL(url)
  const slug = pathname.split('/').filter(Boolean).at(-1) ?? 'index'
  const hash = createHash('sha1').update(pathname).digest('hex').slice(0, 10)
  return join(DATA_DIR, `${slug.slice(0, 60)}-${hash}.cache`)
}

/** One cached response, or `null` for a 404 (cached as an empty file) or a path robots.txt disallows. */
export async function getPage(url: string, rules: RobotsRules, refresh: boolean): Promise<string | null> {
  const { pathname, search } = new URL(url)
  if (!isAllowed(rules, `${pathname}${search}`)) {
    log(`  robots.txt disallows ${pathname} - skipped`)
    return null
  }
  const cachePath = cachePathFor(url)
  if (!refresh && existsSync(cachePath)) return (await readFile(cachePath, 'utf8')) || null
  const body = await download(url)
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(cachePath, body ?? '')
  return body
}

export async function loadRobots(refresh: boolean): Promise<RobotsRules> {
  const cachePath = join(DATA_DIR, 'robots.txt')
  let txt: string
  if (!refresh && existsSync(cachePath)) {
    txt = await readFile(cachePath, 'utf8')
  } else {
    const body = await download(`${UA_EXPORT_ORIGIN}/robots.txt`)
    if (body === null) throw new Error('robots.txt: not found')
    txt = body
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(cachePath, txt)
  }
  return parseRobots(txt, USER_AGENT)
}

/** Every product URL, from the sitemap index through its monthly product sitemaps. */
export async function listProductUrls(rules: RobotsRules, refresh: boolean): Promise<string[]> {
  const index = await getPage(`${UA_EXPORT_ORIGIN}/sitemap.xml`, rules, refresh)
  const sitemaps = parseProductSitemaps(index ?? '')
  if (!sitemaps.length) throw new Error('no product sitemaps in sitemap.xml')
  const urls = new Set<string>()
  for (const sitemap of sitemaps) {
    for (const url of parseProductUrls((await getPage(sitemap, rules, refresh)) ?? '')) urls.add(url)
  }
  return [...urls]
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter(a => a !== '--'),
    options: {
      rps: { type: 'string' },
      limit: { type: 'string' },
      list: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false }
    }
  })
  if (values.rps) setRps(Number(values.rps))
  const rules = await loadRobots(values.refresh)
  const all = await listProductUrls(rules, values.refresh)
  const urls = values.limit ? all.slice(0, Number(values.limit)) : all
  log(`${all.length} product URLs`)
  if (values.list) {
    for (const url of urls) log(url)
    return
  }
  let cached = 0
  for (const [i, url] of urls.entries()) {
    if (await getPage(url, rules, values.refresh)) cached++
    if ((i + 1) % 25 === 0 || i + 1 === urls.length) log(`  ${i + 1}/${urls.length}`)
  }
  log(`${cached}/${urls.length} pages cached in ${DATA_DIR}`)
}

if (process.argv[1] === import.meta.filename) await main()
