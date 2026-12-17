// Zero-shot car make/model eval for the running ALPR container + dev API (pnpm alpr:up, pnpm dev). Read-only.
// node services/alpr/scripts/eval-model.mjs [--models siglip2,clip] [--refresh]
// Truth: for every eval/images/* photo, ALPR /recognize gives the plate and its vehicle box; the dev API gives that plate's
// registry brand/model, /api/catalog/lookup maps it to a catalog `make/model` key. Guess: ALPR /recognize/model?model=<name>,
// the guess whose box overlaps the plate's vehicle (IoU >= 0.5) is scored. Reports make top-1, model top-1 / top-3 and
// ms per crop for each model (gate numbers of docs/photo-model-guess-plan.md: make top-1 >= 70 %, model top-3 >= 50 %).
// The photo -> truth table is cached in eval/model-truth.json (gitignored with eval/); --refresh rebuilds it.
import { readdir, readFile, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'

const ALPR = process.env.ALPR_LOCAL_URL ?? 'http://localhost:8088'
const API = process.env.API_URL ?? 'http://localhost:3000'
const dir = decodeURIComponent(new URL('../eval/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const arg = n => {
  const i = process.argv.indexOf(n)
  return i > 0 ? process.argv[i + 1] : null
}
const models = (arg('--models') ?? 'siglip2,clip').split(',')
const KINDS = new Set(['car', 'truck', 'bus'])

const json = async url => {
  try {
    const res = await fetch(url)
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}
const post = async (path, buf, name) => {
  const form = new FormData()
  form.append('image', new Blob([buf]), name)
  const res = await fetch(`${ALPR}${path}`, { method: 'POST', body: form })
  if (!res.ok) throw new Error(`${path} ${res.status}`)
  return (await res.json()).results ?? []
}
const iou = (a, b) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const i = x * y
  return i / (a.w * a.h + b.w * b.h - i)
}

const files = (await readdir(join(dir, 'images'))).sort()
const truthPath = join(dir, 'model-truth.json')
let truth = null
if (!process.argv.includes('--refresh')) {
  try {
    await access(truthPath)
    truth = JSON.parse(await readFile(truthPath, 'utf8'))
  } catch {}
}
if (!truth) {
  truth = []
  const seen = new Map()
  for (const f of files) {
    let results = []
    try {
      results = await post('/recognize', await readFile(join(dir, 'images', f)), f)
    } catch (e) {
      console.log(f, String(e))
    }
    for (const r of results.filter(x => x.vehicle && KINDS.has(x.vehicle.cls))) {
      if (!seen.has(r.plate)) {
        const rec = (await json(`${API}/api/plate/${encodeURIComponent(r.plate)}`))?.current
        const page = rec?.brand
          ? (
              await json(
                `${API}/api/catalog/lookup?brand=${encodeURIComponent(rec.brand)}&model=${encodeURIComponent(rec.model ?? '')}`
              )
            )?.page
          : null
        seen.set(r.plate, page ? `${page.make}/${page.model}` : null)
      }
      const key = seen.get(r.plate)
      if (key) truth.push({ file: f, plate: r.plate, key, box: r.vehicle.box })
    }
    console.log(
      f,
      truth
        .filter(t => t.file === f)
        .map(t => `${t.plate}=${t.key}`)
        .join(' ') || '-'
    )
  }
  await writeFile(truthPath, JSON.stringify(truth, null, 1))
}
const byFile = Map.groupBy(truth, t => t.file)
console.log(
  `\n${truth.length} labelled vehicles in ${byFile.size} photos, ${new Set(truth.map(t => t.key)).size} distinct models`
)

const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) : '0.0') + '%'
const report = {}
for (const name of models) {
  const rows = []
  for (const [f, items] of byFile) {
    let results = []
    try {
      results = await post(`/recognize/model?model=${name}`, await readFile(join(dir, 'images', f)), f)
    } catch (e) {
      console.log(name, f, String(e))
    }
    for (const t of items) {
      const best = results.map(r => ({ r, o: iou(r.box, t.box) })).sort((a, b) => b.o - a.o)[0]
      const g = best && best.o >= 0.5 ? best.r : null
      rows.push({ ...t, found: !!g, guesses: g?.guesses.map(x => x.key) ?? [], ms: g?.ms ?? null })
    }
  }
  const makeOf = k => k.split('/')[0]
  const scored = rows.filter(r => r.found)
  const make1 = scored.filter(r => makeOf(r.guesses[0]) === makeOf(r.key)).length
  const model1 = scored.filter(r => r.guesses[0] === r.key).length
  const model3 = scored.filter(r => r.guesses.includes(r.key)).length
  const ms = scored.map(r => r.ms).sort((a, b) => a - b)
  console.log(
    `\n== ${name}: ${rows.length} vehicles, ${scored.length} guessed (${pct(scored.length, rows.length)} covered)`
  )
  console.log(`make top-1 ${make1}/${scored.length} (${pct(make1, scored.length)})`)
  console.log(
    `model top-1 ${model1}/${scored.length} (${pct(model1, scored.length)}), top-3 ${model3}/${scored.length} (${pct(model3, scored.length)})`
  )
  console.log(
    `  over all labelled vehicles: make top-1 ${pct(make1, rows.length)}, model top-3 ${pct(model3, rows.length)}`
  )
  if (ms.length)
    console.log(
      `ms per crop: median ${ms[ms.length >> 1]}, p90 ${ms[Math.floor(ms.length * 0.9)]}, max ${ms[ms.length - 1]}`
    )
  const perMake = Map.groupBy(scored, r => makeOf(r.key))
  const top = [...perMake].sort((a, b) => b[1].length - a[1].length).slice(0, 10)
  for (const [m, rs] of top)
    console.log(
      `  ${m.padEnd(14)} n=${String(rs.length).padStart(3)} make1 ${pct(rs.filter(r => makeOf(r.guesses[0]) === m).length, rs.length).padStart(6)} model3 ${pct(rs.filter(r => r.guesses.includes(r.key)).length, rs.length).padStart(6)}`
    )
  report[name] = rows
}
await writeFile(join(dir, 'model-results.json'), JSON.stringify(report, null, 1))
