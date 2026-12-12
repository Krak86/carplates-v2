// Training photos for the car-model probe (docs/photo-model-guess-plan.md, S3): Wikimedia Commons files for the most registered UA
// models plus the models of the eval photos. Only CC0 / CC BY / CC BY-SA / public domain files are kept; URL, licence and author go
// to wikimedia-manifest.json (committed, credited on About). The images land in eval/wikimedia (gitignored) and are never shipped.
// node services/alpr/fetch-wikimedia.mjs [--top 150] [--per 15]
import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import { join } from 'node:path'

const here = decodeURIComponent(new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const arg = (n, d) => {
  const i = process.argv.indexOf(n)
  return i > 0 ? Number(process.argv[i + 1]) : d
}
const TOP = arg('--top', 150)
const PER = arg('--per', 15)
const API = 'https://commons.wikimedia.org/w/api.php'
const UA = 'carsua-eval/1.0 (training-photo fetch for a vehicle lookup site)'
const OK_LICENCE = /^(cc0|cc[- ]by(-sa)?[- ]\d|public domain|pd)/i
const BAD_TITLE =
  /interior|engine|dashboard|wheel|logo|badge|emblem|seat|cockpit|trunk|detail|rear light|headlight|diagram|drawing|poster|model car|toy|scale|brochure|advert|crash|wreck|burn|junk|museum/i
const flat = s => s.toLowerCase().replace(/[^a-z0-9а-яіїєґ]/g, '')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const labels = JSON.parse(await readFile(join(here, 'models/car_labels.json'), 'utf8')).labels
const truth = JSON.parse(await readFile(join(here, 'eval/model-truth.json'), 'utf8'))
const wanted = new Set(
  labels
    .toSorted((a, b) => b.n - a.n)
    .slice(0, TOP)
    .map(l => l.key)
)
for (const t of truth) wanted.add(t.key)
const classes = labels.filter(l => wanted.has(l.key))

const manifestPath = join(here, 'wikimedia-manifest.json')
let manifest = {
  note: 'Commons files used only as training data for the car-model probe; images are never shipped.',
  items: []
}
try {
  manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
} catch {}
const done = new Set(manifest.items.map(i => i.key))

const get = async (url, binary = false) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * (attempt + 1))
      continue
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    return binary ? Buffer.from(await res.arrayBuffer()) : res.json()
  }
  throw new Error(`gave up ${url}`)
}
const strip = s => {
  // Repeat until stable: one pass over "<scr<b>ipt>" would leave a tag behind.
  let t = s ?? ''
  for (let prev = null; prev !== t; ) {
    prev = t
    t = t.replace(/<[^>]*>/g, '')
  }
  return t
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const fetchClass = async (c, i) => {
  if (done.has(c.key)) return
  const q = `${c.makeName} ${c.modelName}`
  const url =
    `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=640`
  let pages = []
  try {
    pages = Object.values((await get(url)).query?.pages ?? {})
  } catch (e) {
    console.log(c.key, String(e))
    return
  }
  const model = flat(c.modelName)
  const picked = []
  for (const p of pages.sort((a, b) => a.index - b.index)) {
    const info = p.imageinfo?.[0]
    const meta = info?.extmetadata
    if (!info || !meta || !/jpe?g/.test(info.mime)) continue
    if (info.width < 640 || info.width < info.height * 0.9) continue
    const title = flat(p.title)
    if (BAD_TITLE.test(p.title) || !title.includes(model) || (model.length <= 2 && !title.includes(flat(c.makeName))))
      continue
    const licence = strip(meta.LicenseShortName?.value)
    if (!OK_LICENCE.test(licence) || /nc|nd/i.test(licence.replace(/cc[- ]by/i, ''))) continue
    picked.push({ p, info, licence, author: strip(meta.Artist?.value) || 'unknown' })
    if (picked.length >= PER) break
  }
  const dir = join(here, 'eval/wikimedia', c.key.replace('/', '__'))
  await mkdir(dir, { recursive: true })
  let n = 0
  for (const { p, info, licence, author } of picked) {
    const file = `${c.key.replace('/', '__')}/${String(++n).padStart(2, '0')}.jpg`
    try {
      await writeFile(join(here, 'eval/wikimedia', file), await get(info.thumburl, true))
    } catch (e) {
      console.log(' ', String(e))
      continue
    }
    manifest.items.push({ key: c.key, file, title: p.title, url: info.descriptionurl, licence, author })
    await sleep(250)
  }
  console.log(`${i + 1}/${classes.length} ${c.key}: ${picked.length} of ${pages.length}`)
  done.add(c.key)
  await writeFile(manifestPath, JSON.stringify(manifest, null, 1))
  await sleep(300)
}
// 3 classes at a time: the Commons search is slow, the limit is polite
let next = 0
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (next < classes.length) {
      const i = next++
      await fetchClass(classes[i], i)
    }
  })
)
console.log(`${manifest.items.length} files, ${new Set(manifest.items.map(i => i.key)).size} models`)
