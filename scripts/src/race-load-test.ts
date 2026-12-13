/**
 * Load test for the racer WebSocket server (docs/race-multiplayer-plan.md "Step 5 result"): opens many sockets, pairs some of them
 * into races (challenge + accept, state at 10 Hz, hits, finish) and reports round trips, /healthz latency and the api's memory.
 *
 *   pnpm --filter @carplates/scripts exec tsx src/race-load-test.ts --url ws://127.0.0.1:3217 --sockets 300 --races 50 --seconds 60
 *
 * The api must run with TRUST_PROXY=true (each socket sends its own X-Forwarded-For, so the per-IP cap of 3 is not hit),
 * RACE_LOBBY_MAX >= sockets, RACE_ROOMS_MAX >= races and a short RACE_FINISH_KM (0.5 = about 30 s of driving), THROTTLE_DISABLED=true.
 * Never point it at production. Uses the global WebSocket of Node 22+ (no dependency).
 */
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'

import { RACE_PING_SECONDS, RACE_STATE_HZ, RACE_UNITS_PER_KM, serverMessageSchema } from '@carplates/shared'
import type { ClientMessage } from '@carplates/shared'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'ws://127.0.0.1:3217' },
    sockets: { type: 'string', default: '300' },
    races: { type: 'string', default: '50' },
    seconds: { type: 'string', default: '60' },
    pid: { type: 'string' },
    cookie: { type: 'string' }
  }
})

const base = values.url!.replace(/\/$/, '')
const SOCKETS = Number(values.sockets)
const RACES = Math.min(Number(values.races), Math.floor(SOCKETS / 2))
const SECONDS = Number(values.seconds)
const httpBase = base.replace(/^ws/, 'http')
/** Matches the engine: about 0 to 11000 units/s in 16 s. */
const ACCEL = 690
const TOP = 11_000

type WsCtor = new (url: string, options: { headers: Record<string, string> }) => WebSocket
const WS = WebSocket as unknown as WsCtor

type Client = {
  index: number
  ws: WebSocket
  id: string | null
  open: boolean
  role: 'lobby' | 'challenger' | 'target'
  partner: number | null
  racing: boolean
  startAt: number
  finishZ: number
  pingAt: number
  timer?: ReturnType<typeof setInterval>
}

const stats = {
  opened: 0,
  failed: 0,
  closedEarly: 0,
  sent: 0,
  received: 0,
  errors: new Map<string, number>(),
  kicks: new Map<string, number>(),
  started: 0,
  results: new Map<string, number>(),
  oppStates: 0,
  oppHits: 0,
  rtt: [] as number[],
  health: [] as number[],
  rssMb: [] as number[]
}
const bump = (m: Map<string, number>, k: string): void => void m.set(k, (m.get(k) ?? 0) + 1)
const pct = (xs: number[], p: number): number => {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!
}
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

const clients: Client[] = []

function send(c: Client, msg: ClientMessage): void {
  if (c.ws.readyState !== WebSocket.OPEN) return
  c.ws.send(JSON.stringify(msg))
  stats.sent++
}

function driveRace(c: Client): void {
  c.racing = true
  let hitId = 0
  let lastHit = 0
  clearInterval(c.timer)
  c.timer = setInterval(() => {
    const now = Date.now()
    const t = Math.max(0, (now - c.startAt) / 1000)
    const speed = Math.min(TOP, ACCEL * t)
    // distance under constant acceleration up to the top speed, then cruising
    const tTop = TOP / ACCEL
    const z = t <= tTop ? 0.5 * ACCEL * t * t : 0.5 * ACCEL * tTop * tTop + TOP * (t - tTop)
    if (now < c.startAt) return send(c, { t: 'state', z: 0, x: c.role === 'challenger' ? -0.35 : 0.35, speed: 0 })
    send(c, { t: 'state', z, x: c.role === 'challenger' ? -0.35 : 0.35, speed })
    // the challenger bumps the other car every 4 s (close by construction: both cars drive the same curve)
    if (c.role === 'challenger' && now - lastHit > 4000 && t > 2) {
      lastHit = now
      send(c, { t: 'hit', id: ++hitId, side: 1, rear: false })
    }
    if (z >= c.finishZ) {
      send(c, { t: 'finish' })
      clearInterval(c.timer)
    }
  }, 1000 / RACE_STATE_HZ)
}

function connect(index: number): Promise<void> {
  return new Promise(resolve => {
    const ws = new WS(`${base}/api/race/ws`, {
      headers: { 'x-forwarded-for': `10.${(index >> 16) & 255}.${(index >> 8) & 255}.${index & 255}` }
    })
    const c: Client = {
      index,
      ws,
      id: null,
      open: false,
      role: 'lobby',
      partner: null,
      racing: false,
      startAt: 0,
      finishZ: 0,
      pingAt: 0
    }
    clients[index] = c
    ws.onopen = () => {
      c.open = true
      stats.opened++
      send(c, { t: 'hello', car: { body: 'sedan', color: '#1d4e9e' } })
      c.timer = setInterval(() => {
        c.pingAt = performance.now()
        send(c, { t: 'ping' })
      }, RACE_PING_SECONDS * 1000)
      resolve()
    }
    ws.onerror = () => {
      stats.failed++
      resolve()
    }
    ws.onclose = () => {
      if (c.open && !c.racing) stats.closedEarly++
      c.open = false
      clearInterval(c.timer)
    }
    ws.onmessage = event => {
      stats.received++
      let parsed
      try {
        parsed = serverMessageSchema.safeParse(JSON.parse(String(event.data)))
      } catch {
        return
      }
      if (!parsed.success) return
      const msg = parsed.data
      switch (msg.t) {
        case 'welcome':
          c.id = msg.you.id
          break
        case 'pong':
          stats.rtt.push(performance.now() - c.pingAt)
          break
        case 'challenge':
          send(c, { t: 'accept', id: msg.id })
          break
        case 'start':
          stats.started++
          c.startAt = msg.startAt
          c.finishZ = (msg.finishKm ?? 10) * RACE_UNITS_PER_KM
          driveRace(c)
          break
        case 'opp-state':
          stats.oppStates++
          break
        case 'opp-hit':
          stats.oppHits++
          break
        case 'result':
          bump(stats.results, msg.reason)
          c.racing = false
          clearInterval(c.timer)
          break
        case 'error':
          bump(stats.errors, msg.code)
          break
        case 'kick':
          bump(stats.kicks, msg.reason)
          break
        case 'idle':
          send(c, { t: 'here' })
          break
        default:
      }
    }
  })
}

function serverRssMb(pid: string): number | null {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' })
      const kb = out.split('","')[4]?.replace(/[^\d]/g, '')
      return kb ? Number(kb) / 1024 : null
    }
    return Number(execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' }).trim()) / 1024
  } catch {
    return null
  }
}

async function probe(): Promise<void> {
  const started = performance.now()
  try {
    await fetch(`${httpBase}/healthz`)
    stats.health.push(performance.now() - started)
  } catch {
    stats.health.push(9999)
  }
  if (values.pid) {
    const rss = serverRssMb(values.pid)
    if (rss !== null) stats.rssMb.push(rss)
  }
}

async function adminMetrics(): Promise<unknown> {
  if (!values.cookie) return 'not read (pass --cookie "<session cookie>" of an admin to read GET /api/admin/race)'
  const res = await fetch(`${httpBase}/api/admin/race`, { headers: { cookie: values.cookie } })
  return res.ok ? res.json() : `HTTP ${res.status}`
}

async function main(): Promise<void> {
  console.log(`opening ${SOCKETS} sockets on ${base} (${RACES} races of 2, ${SECONDS} s)`)
  const baseline = await (async () => {
    await probe()
    return stats.health.splice(0)
  })()
  // open in batches of 25 so the accept queue is not the thing being measured
  for (let i = 0; i < SOCKETS; i += 25) {
    await Promise.all(Array.from({ length: Math.min(25, SOCKETS - i) }, (_, k) => connect(i + k)))
    await sleep(50)
  }
  await sleep(1500) // welcomes + lobby
  console.log(`opened ${stats.opened}, failed ${stats.failed}`)

  // pair socket 2k (challenger) with 2k+1 (target)
  for (let k = 0; k < RACES; k++) {
    const a = clients[2 * k]
    const b = clients[2 * k + 1]
    if (!a?.id || !b?.id) continue
    a.role = 'challenger'
    b.role = 'target'
    a.partner = b.index
    b.partner = a.index
    send(a, { t: 'challenge', to: b.id })
    await sleep(20)
  }

  const end = Date.now() + SECONDS * 1000
  const probeTimer = setInterval(() => void probe(), 1000)
  const rttTimer = setInterval(() => {
    for (const c of clients) {
      if (c.open) {
        c.pingAt = performance.now()
        send(c, { t: 'ping' })
      }
    }
  }, 5000)
  await sleep(Math.max(0, end - Date.now()))
  const admin = await adminMetrics()
  clearInterval(probeTimer)
  clearInterval(rttTimer)

  const open = clients.filter(c => c.open).length
  for (const c of clients) {
    clearInterval(c.timer)
    c.ws.close()
  }
  const ms = (xs: number[]): string =>
    `p50 ${pct(xs, 50).toFixed(1)} / p95 ${pct(xs, 95).toFixed(1)} / max ${Math.max(0, ...xs).toFixed(1)} ms`
  console.log(
    JSON.stringify(
      {
        sockets: {
          wanted: SOCKETS,
          opened: stats.opened,
          failed: stats.failed,
          stillOpenAtEnd: open,
          closedEarly: stats.closedEarly
        },
        errors: Object.fromEntries(stats.errors),
        kicks: Object.fromEntries(stats.kicks),
        races: { wanted: RACES, started: stats.started / 2, results: Object.fromEntries(stats.results) },
        messages: {
          sent: stats.sent,
          received: stats.received,
          sentPerSecond: Math.round(stats.sent / SECONDS),
          oppStates: stats.oppStates,
          oppHits: stats.oppHits
        },
        pingRoundTrip: ms(stats.rtt),
        healthzBefore: baseline.map(x => `${x.toFixed(1)} ms`),
        healthzDuring: ms(stats.health),
        apiRssMb: values.pid
          ? { max: Math.round(Math.max(0, ...stats.rssMb)), samples: stats.rssMb.length }
          : 'pass --pid <api pid>',
        adminRace: admin
      },
      null,
      2
    )
  )
  process.exit(0)
}

await main()
