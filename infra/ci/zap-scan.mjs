// OWASP ZAP scan of the API as built from this checkout (wiki step 24): `pnpm pentest:zap [--mode baseline|active]`.
// The single implementation behind the local run, the weekly workflow (zap-baseline.yml) and `pnpm pentest` (pentest.mjs).
// Needs Docker. Everything it starts is throwaway: its own Postgres container (name, port and DB below), synthetic seed data,
// an API on a spare port. It never touches the dev DB and refuses any target that is not localhost.
//
//   node infra/ci/zap-scan.mjs                  baseline (passive), production-mode API
//   node infra/ci/zap-scan.mjs --mode active    attack payloads; API runs unthrottled in dev mode (see startApi)
//   --skip-build   reuse existing dist/ folders
//   --target URL   scan an already running LOCAL server instead of starting a stack (baseline only)
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Images are pinned by digest (the tag only documents the version); bump both together.
export const ZAP_IMAGE =
  'ghcr.io/zaproxy/zaproxy:stable@sha256:9624669db72f54d86c4b46a7064518bd9bf79d8c61a4c31befa9923489f328af'
// Built from infra/postgres (official Postgres + pgvector + PostGIS), the same image as dev, CI and prod.
const POSTGRES_IMAGE = 'carsua-postgres:pentest'
const POSTGRES_CONTEXT = resolve(fileURLToPath(import.meta.url), '../../postgres')

const PG_CONTAINER = 'carplates-pentest-pg'
const ZAP_CONTAINER = 'carplates-pentest-zap'
const PG_DB = 'carplates_pentest'
const PG_USER = 'pentest'
const PG_PORT = Number(process.env.PENTEST_PG_PORT ?? 55432)
export const API_PORT = Number(process.env.PENTEST_API_PORT ?? 3199)
/** Synthetic seed is ~1000 rows. Anything near real data (millions) must never be reseeded. */
const MAX_SEED_ROWS = 5000
// Only for the active scan, whose API runs in dev mode (see startApi): dev CORS reflects any origin by design. Production CORS is
// pinned to PUBLIC_SITE_URL and checked by the 'CORS origin allowlist' probe (pentest-probes.mjs) against the production-mode API.
const DEV_MODE_RULES =
  '40040	IGNORE	CORS reflects any origin in dev mode only; production allowlist is covered by a probe\n'
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'])

export const repo = resolve(fileURLToPath(import.meta.url), '..', '..', '..')
const isWin = process.platform === 'win32'
// The ZAP container reaches the host API via the host network on Linux, via Docker Desktop's alias elsewhere.
const zapNetwork = isWin || process.platform === 'darwin' ? [] : ['--network', 'host']
const zapHost = isWin || process.platform === 'darwin' ? 'host.docker.internal' : '127.0.0.1'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = msg => console.log(`[pentest] ${msg}`)

/** Throws unless `target` is an http(s) URL on this machine. Called before anything is started. */
export function assertLocalTarget(target) {
  let url
  try {
    url = new URL(target)
  } catch {
    throw new Error(`Refusing target "${target}": not a valid URL`)
  }
  if (!['http:', 'https:'].includes(url.protocol) || !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing target "${target}": only localhost is allowed (Cloudflare WAF treats scans as an attack)`)
  }
}

/** Environment for child processes: a small allowlist, so shell variables like DATABASE_URL or SENTRY_DSN cannot leak in. */
function cleanEnv(extra) {
  const keep = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'ComSpec', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']
  keep.push('APPDATA', 'LOCALAPPDATA', 'PNPM_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME')
  const env = {}
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k]
  return { ...env, ...extra }
}

function run(cmd, args, { env, quiet = false, cwd = repo } = {}) {
  // nosemgrep: javascript.lang.security.audit.spawn-shell-true - fixed args built in this file; shell only on Windows for pnpm.cmd
  const res = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: 'utf8',
    shell: isWin && cmd === 'pnpm',
    stdio: quiet ? 'pipe' : 'inherit'
  })
  return res
}

const docker = (args, opts) => run('docker', args, { quiet: true, ...opts })

function mustSucceed(res, what) {
  if (res.status !== 0)
    throw new Error(`${what} failed (exit ${res.status})${res.stderr ? `: ${res.stderr.trim()}` : ''}`)
}

const databaseUrl = password => `postgres://${PG_USER}:${password}@127.0.0.1:${PG_PORT}/${PG_DB}`

/** Starts the throwaway Postgres, migrates, checks it is empty enough to seed, seeds synthetic data. Returns its DATABASE_URL. */
export async function startDb() {
  docker(['rm', '-f', PG_CONTAINER]) // only our own name: a leftover of a crashed run
  mustSucceed(docker(['build', '--tag', POSTGRES_IMAGE, POSTGRES_CONTEXT]), 'docker build postgres')
  const password = randomBytes(12).toString('hex')
  log(`starting throwaway Postgres ${PG_CONTAINER} on 127.0.0.1:${PG_PORT} (db ${PG_DB})`)
  mustSucceed(
    docker([
      'run',
      '-d',
      '--name',
      PG_CONTAINER,
      '-e',
      `POSTGRES_USER=${PG_USER}`,
      '-e',
      `POSTGRES_PASSWORD=${password}`,
      '-e',
      `POSTGRES_DB=${PG_DB}`,
      '-p',
      `127.0.0.1:${PG_PORT}:5432`,
      '--tmpfs',
      '/var/lib/postgresql', // postgres:18 keeps data under /var/lib/postgresql/<major>; RAM-only, gone with the container
      POSTGRES_IMAGE
    ]),
    'docker run postgres'
  )
  for (let i = 0; ; i++) {
    const ready = docker(['exec', PG_CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', PG_USER, '-d', PG_DB])
    if (ready.status === 0) break
    if (i > 60) throw new Error('Postgres did not become ready in 60 s')
    await sleep(1000)
  }
  const url = databaseUrl(password)
  const env = cleanEnv({ DATABASE_URL: url })
  mustSucceed(run('pnpm', ['--filter', '@carplates/db', 'db:migrate'], { env }), 'db:migrate')

  // CLAUDE.md: never reseed a real-data DB. The container is brand new, so this is a guard against a future edit pointing it elsewhere.
  const count = docker([
    'exec',
    PG_CONTAINER,
    'psql',
    '-U',
    PG_USER,
    '-d',
    PG_DB,
    '-tAc',
    'SELECT count(*) FROM registry.registrations'
  ])
  mustSucceed(count, 'count(*) on registry.registrations')
  const rows = Number(count.stdout.trim())
  if (!Number.isFinite(rows) || rows > MAX_SEED_ROWS) {
    throw new Error(
      `Refusing to seed: registry.registrations holds ${count.stdout.trim()} rows (more than ${MAX_SEED_ROWS}, looks like real data)`
    )
  }
  mustSucceed(run('pnpm', ['--filter', '@carplates/scripts', 'seed'], { env }), 'db:seed')
  return url
}

/**
 * Starts the built API on API_PORT and waits for /healthz.
 * `production: true` (baseline, probes): NODE_ENV=production, so the fallback HSTS/CSP from step 10, throttling and prod CORS are live.
 * `production: false` (active scan): dev mode with THROTTLE_DISABLED, because production ignores that flag and the per-IP limits
 * (150/min) would turn a multi-thousand-request attack scan into 429s. Throttling is covered by the probes' burst test instead.
 */
export async function startApi(databaseUrl, { production = true } = {}) {
  const apiDir = join(repo, 'apps', 'api')
  const webDist = join(repo, 'apps', 'web', 'dist')
  if (!existsSync(join(apiDir, 'dist', 'main.js')) || !existsSync(webDist)) {
    throw new Error('apps/api/dist or apps/web/dist is missing: run without --skip-build')
  }
  const env = cleanEnv({
    NODE_ENV: production ? 'production' : 'development',
    PORT: String(API_PORT),
    DATABASE_URL: databaseUrl,
    WEB_DIST_DIR: webDist,
    // The production check rejects localhost here; this host never resolves and only feeds <meta> URLs and the CORS/Origin allowlist.
    PUBLIC_SITE_URL: 'http://pentest.carsua.invalid',
    // Throwaway secrets, same boot requirements as production (assertProductionEnv). No mail, Turnstile, ALPR or telemetry is reachable.
    AUTH_SECRET: randomBytes(24).toString('hex'),
    TURNSTILE_SECRET_KEY: randomBytes(8).toString('hex'),
    ALPR_API_KEY: randomBytes(8).toString('hex'),
    MAIL_TRANSPORT: 'smtp',
    SMTP_URL: 'smtp://127.0.0.1:1',
    ...(production ? {} : { THROTTLE_DISABLED: 'true' })
  })
  log(`starting API (${production ? 'production' : 'development, unthrottled'}) on port ${API_PORT}`)
  const child = spawn(process.execPath, ['dist/main.js'], { cwd: apiDir, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  const collect = d => (output = (output + d).slice(-4000))
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  let exited = false
  child.on('exit', () => (exited = true))
  for (let i = 0; ; i++) {
    if (exited) throw new Error(`API exited during startup:\n${output}`)
    try {
      const res = await fetch(`http://127.0.0.1:${API_PORT}/healthz`)
      if (res.ok) break
    } catch {
      // not listening yet
    }
    if (i > 60) throw new Error(`API did not become healthy in 60 s:\n${output}`)
    await sleep(1000)
  }
  return {
    url: `http://127.0.0.1:${API_PORT}`,
    stop() {
      if (exited) return
      // On Windows child.kill() ends the process directly (no shell wrapper); the tree kill is a safety net.
      if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      else child.kill('SIGTERM')
    }
  }
}

export function stopDb() {
  docker(['rm', '-f', PG_CONTAINER])
}

export function buildAll() {
  log('building shared, db, api and web (pnpm build)')
  mustSucceed(run('pnpm', ['build'], { env: cleanEnv({}) }), 'pnpm build')
}

/**
 * Runs ZAP in Docker against `target` (reachable from this machine, e.g. http://127.0.0.1:3199) and writes reports to `outDir`.
 * Returns { status, alerts } where alerts counts the report's findings by risk. Exit codes of the ZAP scripts: 0 pass, 1 FAIL rule hit,
 * 2 warnings, 3 error.
 */
export function runZap({ mode, target, outDir }) {
  assertLocalTarget(target)
  const url = new URL(target)
  const hostUrl = new URL(target)
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') hostUrl.hostname = zapHost // how the container sees the host
  mkdirSync(outDir, { recursive: true })
  chmodSync(outDir, 0o777) // the ZAP user (uid 1000) must be able to write here on a Linux runner
  // Effective rules = .zap/rules.tsv (+ dev-mode-only ignores for the active scan), written next to the reports and mounted with them.
  const rules =
    readFileSync(join(repo, '.zap', 'rules.tsv'), 'utf8').trimEnd() + '\n' + (mode === 'active' ? DEV_MODE_RULES : '')
  writeFileSync(join(outDir, 'rules-effective.tsv'), rules)
  const script = mode === 'active' ? 'zap-full-scan.py' : 'zap-baseline.py'
  const base = `zap-${mode}`
  const args = [
    'run',
    '--rm',
    '--name',
    ZAP_CONTAINER,
    ...zapNetwork,
    '-v',
    `${outDir}:/zap/wrk:rw`,
    ZAP_IMAGE,
    script,
    '-t',
    hostUrl.href,
    '-c',
    '/zap/wrk/rules-effective.tsv',
    '-r',
    `${base}.html`,
    '-J',
    `${base}.json`,
    '-w',
    `${base}.md`,
    '-I' // exit 0 on warnings; FAIL rules and errors still fail the run. The summary below counts medium+ alerts itself.
  ]
  if (mode === 'active') args.push('-m', '5') // spider minutes
  log(`ZAP ${mode} against ${hostUrl.href}, reports in ${outDir}`)
  const res = run('docker', args, {})
  const alerts = { high: 0, medium: 0, low: 0, informational: 0 }
  const jsonPath = join(outDir, `${base}.json`)
  if (existsSync(jsonPath)) {
    const report = JSON.parse(readFileSync(jsonPath, 'utf8'))
    const ignored = ignoredRuleIds(rules)
    const names = ['informational', 'low', 'medium', 'high']
    for (const site of report.site ?? [])
      for (const a of site.alerts ?? []) {
        if (ignored.has(String(a.pluginid))) continue // the JSON report still lists IGNOREd rules
        alerts[names[Number(a.riskcode)] ?? 'informational']++
      }
  }
  return { status: res.status ?? 3, alerts, report: `${base}.md` }
}

/** Rule ids that the effective rules text marks IGNORE. */
function ignoredRuleIds(rules) {
  const lines = rules.split(/\r?\n/)
  const ids = lines.map(l => l.split('\t')).filter(([id, action]) => /^\d+$/.test(id ?? '') && action === 'IGNORE')
  return new Set(ids.map(([id]) => id))
}

export function parseArgs(argv) {
  const opts = { mode: 'baseline', target: undefined, skipBuild: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--mode') opts.mode = argv[++i]
    else if (a === '--target') opts.target = argv[++i]
    else if (a === '--skip-build') opts.skipBuild = true
    else if (a !== '--') throw new Error(`Unknown argument ${a}`)
  }
  if (!['baseline', 'active'].includes(opts.mode))
    throw new Error(`--mode must be baseline or active, got "${opts.mode}"`)
  return opts
}

export const reportDir = () => join(repo, '.pentest', new Date().toISOString().slice(0, 10))

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.target) {
    assertLocalTarget(opts.target)
    if (opts.mode === 'active')
      throw new Error('--target runs baseline only: an active scan would write into whatever DB that server uses')
  }
  const cleanup = []
  const teardown = () => {
    while (cleanup.length) cleanup.pop()()
  }
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      teardown()
      process.exit(130)
    })
  }
  let result
  try {
    let target = opts.target
    if (!target) {
      if (!opts.skipBuild) buildAll()
      cleanup.push(stopDb)
      const dbUrl = await startDb()
      const api = await startApi(dbUrl, { production: opts.mode === 'baseline' })
      cleanup.push(() => api.stop())
      target = api.url
    }
    result = runZap({ mode: opts.mode, target, outDir: reportDir() })
  } finally {
    teardown()
  }
  const { high, medium, low } = result.alerts
  log(
    `ZAP exit ${result.status}; alerts: high ${high}, medium ${medium}, low ${low}; report ${join(reportDir(), result.report)}`
  )
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### ZAP ${opts.mode}\n| exit | high | medium | low | info |\n| --- | --- | --- | --- | --- |\n` +
        `| ${result.status} | ${high} | ${medium} | ${low} | ${result.alerts.informational} |\n\nReports: \`zap-reports\` artifact (${result.report}).\n`
    )
  }
  process.exit(result.status === 1 || result.status === 3 ? 1 : 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(`[pentest] ${err.message}`)
    process.exit(1)
  })
}
