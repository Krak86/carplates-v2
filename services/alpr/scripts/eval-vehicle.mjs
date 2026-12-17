// Photo vs registry eval for the running ALPR container + dev API (pnpm alpr:up, pnpm dev).
// node services/alpr/scripts/eval-vehicle.mjs
// For every eval/images/* photo: ALPR /recognize -> each plate's `vehicle` (class, body RGB) -> dev API registry record
// of that plate -> comparePhotoToRegistry (packages/shared, must be built). Genuine pairs (photo + its own plate's record)
// measure the false-mismatch rate (gate < 2 %); swapped pairs (photo vs another photo's record whose colour / kind
// differs) measure recall. Read-only: the DB is only read through GET /api/plate/<plate>.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const sharp = createRequire(new URL('../../../scripts/package.json', import.meta.url))('sharp')

const shared = await import(
  pathToFileURL(
    new URL('../../../packages/shared/dist/index.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  ).href
)
const { comparePhotoToRegistry, paintBucketOf, labOf, resolveVehicleColor, resolveVehicleKind } = shared

const ALPR = process.env.ALPR_LOCAL_URL ?? 'http://localhost:8088'
const API = process.env.API_URL ?? 'http://localhost:3000'
const dir = decodeURIComponent(new URL('../eval/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const GATE = 2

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
    /* API down: counted as no registry match */
  }
  registryCache.set(plate, rec)
  return rec
}

const files = (await readdir(join(dir, 'images'))).sort()
const rows = {}
for (const f of files) {
  const form = new FormData()
  form.append('image', new Blob([await readFile(join(dir, 'images', f))]), f)
  const t = Date.now()
  let imgW = null
  try {
    imgW = (await sharp(join(dir, 'images', f)).metadata()).width
  } catch {}
  try {
    const res = await fetch(`${ALPR}/recognize`, { method: 'POST', body: form })
    const results = (await res.json()).results ?? []
    const ms = Date.now() - t
    // Primary reads only: an alternative shares the primary's box and carries no vehicle.
    for (const r of results.filter(x => x.vehicle)) {
      const reg = await registryOf(r.plate)
      const v = r.vehicle
      rows[`${f}#${r.plate}`] = {
        file: f,
        ms,
        plate: r.plate,
        vehiclePx: imgW && v.box ? Math.round(v.box.w * imgW) : null,
        cls: v.cls ?? null,
        clsScore: v.clsScore ?? null,
        rgb: v.rgb ?? null,
        colorScore: v.colorScore ?? null,
        photoColor: v.rgb ? paintBucketOf(labOf(v.rgb)) : null,
        registry: reg,
        registryColor: reg ? resolveVehicleColor(reg.color) : null,
        registryKind: reg ? resolveVehicleKind(reg.kind) : null,
        mismatch: reg ? comparePhotoToRegistry(v, reg) : null
      }
    }
    if (!results.some(x => x.vehicle))
      rows[`${f}#`] = { file: f, ms, plate: results[0]?.plate ?? null, noVehicle: true }
  } catch (e) {
    rows[`${f}#`] = { file: f, error: String(e) }
  }
  const last = Object.values(rows).filter(r => r.file === f)
  console.log(
    f,
    last.map(r => `${r.plate ?? '-'}:${r.cls ?? '-'}/${r.photoColor ?? '-'}${r.mismatch ? ' MISMATCH' : ''}`).join(' ')
  )
}
await writeFile(join(dir, 'vehicle-results.json'), JSON.stringify(rows, null, 1))

const all = Object.values(rows)
const withVehicle = all.filter(r => r.cls)
const genuine = withVehicle.filter(r => r.registry)
const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) : '0.0') + '%'
const colorFlag = genuine.filter(r => r.mismatch?.color)
const clsFlag = genuine.filter(r => r.mismatch?.cls)
const anyFlag = genuine.filter(r => r.mismatch)
console.log(
  `\nphotos ${files.length}, plate reads with a vehicle ${withVehicle.length}, with a registry record ${genuine.length}`
)
console.log(
  `genuine pairs ${genuine.length}: colour flagged ${colorFlag.length} (${pct(colorFlag.length, genuine.length)}), class flagged ${clsFlag.length} (${pct(clsFlag.length, genuine.length)}), any ${anyFlag.length} (${pct(anyFlag.length, genuine.length)})`
)
for (const r of anyFlag)
  console.log(
    `  FALSE ${r.file} ${r.plate}: ${JSON.stringify(r.mismatch)} rgb=${JSON.stringify(r.rgb)} score=${r.colorScore} cls=${r.cls}/${r.clsScore}`
  )

// Swap recall: photo vehicle vs a different car's record (colour / kind must differ from the photo's own record).
let swapColor = 0,
  swapColorHit = 0,
  swapKind = 0,
  swapKindHit = 0
for (const a of genuine) {
  for (const b of genuine) {
    if (a === b) continue
    const m = comparePhotoToRegistry(
      { cls: a.cls, clsScore: a.clsScore, rgb: a.rgb, colorScore: a.colorScore },
      b.registry
    )
    if (b.registryColor && b.registryColor !== a.registryColor && a.rgb) {
      swapColor++
      if (m?.color) swapColorHit++
    }
    if (b.registryKind && b.registryKind !== a.registryKind && a.cls) {
      swapKind++
      if (m?.cls) swapKindHit++
    }
  }
}
console.log(
  `swap recall: colour ${swapColorHit}/${swapColor} (${pct(swapColorHit, swapColor)}), class ${swapKindHit}/${swapKind} (${pct(swapKindHit, swapKind)})`
)
const rate = genuine.length ? (anyFlag.length / genuine.length) * 100 : 0
console.log(
  `false mismatch ${rate.toFixed(1)}% (gate < ${GATE}%) ${rate < GATE ? 'PASS' : 'FAIL'}${genuine.length < 30 ? ` - only ${genuine.length} genuine pairs, too few to trust` : ''}`
)
const ms = withVehicle.map(r => r.ms).sort((x, y) => x - y)
if (ms.length) console.log(`latency median ${ms[ms.length >> 1]} ms, max ${ms[ms.length - 1]} ms`)
