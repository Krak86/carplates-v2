// Try the car-model guess on any photo: node services/alpr/scripts/guess-photo.mjs <photo> [siglip2|clip]  (needs pnpm alpr:up)
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

const [file, model = 'siglip2'] = process.argv.slice(2)
const labels = new Map(
  JSON.parse(await readFile(new URL('../models/car_labels.json', import.meta.url), 'utf8')).labels.map(l => [
    l.key,
    `${l.makeName} ${l.modelName}`
  ])
)
const form = new FormData()
form.append('image', new Blob([await readFile(file)]), basename(file))
const res = await fetch(`${process.env.ALPR_LOCAL_URL ?? 'http://localhost:8088'}/recognize/model?model=${model}`, {
  method: 'POST',
  body: form
})
const { results } = await res.json()
if (!results.length) console.log('no vehicle found')
for (const r of results)
  console.log(
    `${r.kind} (${r.ms} ms):`,
    r.guesses.map(g => `${labels.get(g.key) ?? g.key} ${(g.score * 100).toFixed(0)}%`).join(' | ')
  )
