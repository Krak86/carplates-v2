// Ranked shortlist of photos whose car looks different from the registry record of its plate (to verify by hand in the UI).
//   node services/alpr/scripts/scan-clashes.mjs "<folder>" [--top 20]
// Needs the running ALPR container (:8088, pnpm alpr:up), the dev API (:3000, pnpm dev) and a built packages/shared.
// Read-only (GET /api/plate/<plate>). Same comparison as the app (comparePhotoToRegistry), but it does NOT apply the
// "photo older than the record's last operation" rule (no EXIF here), so an old photo of a since-repainted car can show up:
// the UI is the judge. Output: rank, file, plate, what differs; full list also written to eval/scan-clashes.json (gitignored).
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const topAt = args.indexOf('--top')
const top = topAt >= 0 ? Number(args[topAt + 1]) || 20 : 20
const dir = args.find((a, i) => !a.startsWith('--') && i !== topAt + 1)
if (!dir) {
  console.error('usage: node services/alpr/scripts/scan-clashes.mjs "<folder>" [--top 20]')
  process.exit(1)
}

const shared = await import(
  pathToFileURL(
    new URL('../../../packages/shared/dist/index.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  ).href
)
const { comparePhotoToRegistry, paintBucketOf, labOf } = shared

const ALPR = process.env.ALPR_LOCAL_URL ?? 'http://localhost:8088'
const API = process.env.API_URL ?? 'http://localhost:3000'
const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp'])
const MAX_BYTES = 8 * 1024 * 1024

const registryCache = new Map()
async function registryOf(plate) {
  if (registryCache.has(plate)) return registryCache.get(plate)
  let rec = null
  try {
    const res = await fetch(`${API}/api/plate/${encodeURIComponent(plate)}`)
    if (res.ok) {
      const c = (await res.json()).current
      if (c) rec = { color: c.color ?? null, kind: c.kind ?? null, dReg: c.dReg ?? null }
    }
  } catch {
    /* API down: no registry match */
  }
  registryCache.set(plate, rec)
  return rec
}

const files = (await readdir(dir)).filter(f => IMAGE.has(extname(f).toLowerCase())).sort()
const hits = []
let scanned = 0
let skipped = 0
for (const f of files) {
  const buf = await readFile(join(dir, f))
  if (buf.length > MAX_BYTES) {
    skipped++
    continue
  }
  const form = new FormData()
  form.append('image', new Blob([buf]), f)
  try {
    const res = await fetch(`${ALPR}/recognize`, { method: 'POST', body: form })
    const results = (await res.json()).results ?? []
    scanned++
    for (const r of results.filter(x => x.vehicle)) {
      const reg = await registryOf(r.plate)
      if (!reg) continue
      const m = comparePhotoToRegistry(r.vehicle, reg)
      if (!m) continue
      const v = r.vehicle
      hits.push({
        file: f,
        plate: r.plate,
        kinds: [m.cls && 'class', m.color && 'colour'].filter(Boolean),
        what: [
          m.cls && `photo ${m.cls.photo}, registry ${m.cls.registry}`,
          m.color && `photo ${m.color.photo}, registry ${m.color.registry}`
        ]
          .filter(Boolean)
          .join('; '),
        // Class clashes are the most telling; then both; then by how sure the detector and the paint read were.
        score: (m.cls ? 2 : 0) + (m.color ? 1 : 0) + (v.clsScore ?? 0) * 0.5 + (v.colorScore ?? 0) * 0.25
      })
    }
  } catch (e) {
    skipped++
    console.error(`skip ${f}: ${e}`)
  }
}

hits.sort((a, b) => b.score - a.score)
console.log(
  `scanned ${scanned} photos (${skipped} skipped), ${hits.length} clash(es); top ${Math.min(top, hits.length)}:\n`
)
hits
  .slice(0, top)
  .forEach((h, i) =>
    console.log(
      `${String(i + 1).padStart(2)}. ${h.plate.padEnd(9)} ${h.kinds.join('+').padEnd(12)} ${h.what}  <- ${h.file}`
    )
  )
await writeFile(new URL('../eval/scan-clashes.json', import.meta.url), JSON.stringify(hits, null, 2))
