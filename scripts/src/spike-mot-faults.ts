/**
 * A5a spike (dev only, read-only, writes nothing to the DB): prototypes the `mot` provider in memory for the top car models,
 * embeds two chunk grains (A = one chunk per model, B = one per model x band) in ua / ru / en and measures 30 queries.
 *   pnpm --filter @carplates/scripts exec tsx src/spike-mot-faults.ts
 */
import { createDb } from '@carplates/db'
import { embed, dot } from '@carplates/ai'
import { MOT_BAND_EDGES_KM } from '@carplates/shared'
import { sql } from 'drizzle-orm'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { reasonLabel } from '../../apps/web/src/components/MotReasons.ts'

const MODEL_CACHE = fileURLToPath(new URL('../.cache/models', import.meta.url))
const TOP_MODELS = 300
const LANGS = ['ua', 'ru', 'en'] as const
type Lang = (typeof LANGS)[number]
const OUT = process.argv[2] ?? 'spike-mot-result.json'

const i18n: Record<Lang, Record<string, string>> = {
  ua: JSON.parse(readFileSync(new URL('../../apps/web/src/i18n/ua.json', import.meta.url), 'utf8')),
  ru: JSON.parse(readFileSync(new URL('../../apps/web/src/i18n/ru.json', import.meta.url), 'utf8')),
  en: JSON.parse(readFileSync(new URL('../../apps/web/src/i18n/en.json', import.meta.url), 'utf8'))
}
const groupName = (lang: Lang, g: string): string => i18n[lang][`mot.group.${g}`] ?? g

type Row = {
  make: string
  model: string
  band: number
  tests: number
  dangerous: number
  groups: Record<string, [number, number]>
  reasons: Record<string, [number, number]>
}
type Doc = { key: string; band: number | null; lang: Lang; text: string; groups: string[] }

const pct = (n: number, d: number): string => (d > 0 ? `${((100 * n) / d).toFixed(1)}%` : '-')
const bandLabel = (lang: Lang, b: number): string => {
  const e = MOT_BAND_EDGES_KM.car
  const lo = e[b]! / 1000
  const hi = e[b + 1] === undefined ? undefined : e[b + 1]! / 1000
  const km = lang === 'en' ? 'km' : 'км'
  const k = lang === 'en' ? 'k' : ' тис.'
  return hi === undefined ? `${lo}${k}+ ${km}` : `${lo}-${hi}${k} ${km}`
}
const T = {
  ua: {
    head: (n: string) => `${n}: типові несправності за техоглядами MOT у Великій Британії (за пробігом).`,
    band: (l: string) => `Пробіг ${l}`,
    fail: 'не пройшли',
    avg: 'у середньому по країні',
    top: 'найчастіше',
    danger: 'небезпечних',
    watch: 'зауваження',
    sep: 'У британських техоглядах цієї моделі'
  },
  ru: {
    head: (n: string) => `${n}: типичные неисправности по техосмотрам MOT в Великобритании (по пробегу).`,
    band: (l: string) => `Пробег ${l}`,
    fail: 'не прошли',
    avg: 'в среднем по стране',
    top: 'чаще всего',
    danger: 'опасных',
    watch: 'замечания',
    sep: 'В британских техосмотрах этой модели'
  },
  en: {
    head: (n: string) => `${n}: common faults in UK MOT inspections, by mileage.`,
    band: (l: string) => `Mileage ${l}`,
    fail: 'failed',
    avg: 'UK average',
    top: 'most often',
    danger: 'dangerous',
    watch: 'advisories',
    sep: 'In UK inspections of this model'
  }
}

function bandLine(
  lang: Lang,
  r: Row,
  fails: number,
  base: number | undefined,
  reasonText: Map<string, string>
): { line: string; groups: string[] } {
  const t = T[lang]
  const topG = Object.entries(r.groups)
    .sort((a, b) => b[1][0] - a[1][0])
    .slice(0, 3)
  const topR = Object.entries(r.reasons)
    .sort((a, b) => b[1][0] - a[1][0])
    .map(([code, c]) => {
      const label = reasonLabel(code, lang) ?? (lang === 'en' ? (reasonText.get(code) ?? null) : null)
      return label ? `${label} ${pct(c[0], r.tests)}` : null
    })
    .filter((x): x is string => x !== null)
    .slice(0, 3)
  const parts = [
    `${t.band(bandLabel(lang, r.band))}: ${t.fail} ${pct(fails, r.tests)}${base === undefined ? '' : ` (${t.avg} ${(base * 100).toFixed(1)}%)`}`,
    `${t.danger} ${pct(r.dangerous, r.tests)}`,
    topG.length ? `${t.top}: ${topG.map(([g, c]) => `${groupName(lang, g)} ${pct(c[0], r.tests)}`).join(', ')}` : '',
    topR.length ? topR.join('; ') : ''
  ].filter(Boolean)
  return { line: parts.join('. ') + '.', groups: topG.map(([g]) => g) }
}

type Case = {
  make: string
  model: string
  display: string
  km: number
  band: number
  group: string
  sym: Record<Lang, string>
}
const CASES: Case[] = [
  { make: 'ford', model: 'fiesta', display: 'Ford Fiesta', km: 120000, band: 4, group: 'suspension', sym: { en: 'worn suspension bushes, knocking over bumps', ua: 'зношені сайлентблоки підвіски, стукіт на нерівностях', ru: 'изношены сайлентблоки подвески, стук на неровностях' } },
  { make: 'volkswagen', model: 'golf', display: 'Volkswagen Golf', km: 80000, band: 3, group: 'tyres', sym: { en: 'tyres worn, low tread', ua: 'зношені шини, малий протектор', ru: 'изношены шины, малый протектор' } },
  { make: 'vauxhall', model: 'corsa', display: 'Vauxhall Corsa', km: 200000, band: 6, group: 'brakes', sym: { en: 'brake discs worn, weak brakes', ua: 'зношені гальмівні диски, слабкі гальма', ru: 'изношены тормозные диски, слабые тормоза' } },
  { make: 'toyota', model: 'yaris', display: 'Toyota Yaris', km: 60000, band: 2, group: 'lamps', sym: { en: 'headlight bulb not working', ua: 'не світить лампа фари', ru: 'не светит лампа фары' } },
  { make: 'nissan', model: 'qashqai', display: 'Nissan Qashqai', km: 150000, band: 5, group: 'suspension', sym: { en: 'shock absorber leaking oil', ua: 'амортизатор тече', ru: 'амортизатор течёт' } },
  { make: 'bmw', model: '3series', display: 'BMW 3 Series', km: 180000, band: 5, group: 'exhaust', sym: { en: 'engine oil leak', ua: 'витік моторної оливи', ru: 'течь моторного масла' } },
  { make: 'honda', model: 'civic', display: 'Honda Civic', km: 100000, band: 4, group: 'body', sym: { en: 'rusty corroded body and underside', ua: 'іржавіє кузов і днище', ru: 'ржавеет кузов и днище' } },
  { make: 'audi', model: 'a3', display: 'Audi A3', km: 220000, band: 6, group: 'steering', sym: { en: 'loose steering, play in the wheel', ua: 'люфт керма', ru: 'люфт руля' } },
  { make: 'renault', model: 'clio', display: 'Renault Clio', km: 30000, band: 1, group: 'visibility', sym: { en: 'windscreen wipers do not clear the glass', ua: 'двірники погано чистять скло', ru: 'дворники плохо чистят стекло' } },
  { make: 'kia', model: 'sportage', display: 'Kia Sportage', km: 140000, band: 4, group: 'brakes', sym: { en: 'handbrake weak, parking brake does not hold', ua: 'слабкий ручник, не тримає стоянкове гальмо', ru: 'слабый ручник, не держит стояночный тормоз' } }
]
const kmText = (lang: Lang, km: number): string => (lang === 'en' ? `${km / 1000}k km` : `${km / 1000} тис. км`)
const fullQuery = (lang: Lang, c: Case): string => `${c.display} ${kmText(lang, c.km)} ${c.sym[lang]}`

const NEGATIVES: Record<Lang, string[]> = {
  en: ['zzzz qqqq', 'how to cook borscht', 'price of a used BMW X5 in Kyiv', 'how to renew car insurance', 'best pizza near me'],
  ua: ['zzzz qqqq', 'як приготувати борщ', 'ціна вживаного BMW X5 у Києві', 'як продовжити страховку', 'найкраща піца поруч'],
  ru: ['zzzz qqqq', 'как приготовить борщ', 'цена подержанного BMW X5 в Киеве', 'как продлить страховку', 'лучшая пицца рядом']
}

async function embedAll(texts: string[], label: string): Promise<number[][]> {
  const out: number[][] = []
  const t0 = Date.now()
  for (let i = 0; i < texts.length; i += 16) {
    out.push(...(await embed(texts.slice(i, i + 16), 'passage', { cacheDir: MODEL_CACHE })))
    if ((i / 16) % 50 === 0) console.error(`${label} ${i}/${texts.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  }
  return out
}

const { db, close } = createDb()
try {
  const regs = await db.execute(sql`select count(*)::int c from registry.registrations`)
  console.error('registrations (read-only check):', JSON.stringify(regs.rows))
  const top = (
    await db.execute(sql`select make_key m, model_key k, sum(tests)::int t from registry.mot_issues where kind='car' group by 1,2 order by t desc limit ${TOP_MODELS}`)
  ).rows as { m: string; k: string }[]
  const keys = new Set(top.map(x => `${x.m}/${x.k}`))
  for (const c of CASES) if (!keys.has(`${c.make}/${c.model}`)) throw new Error(`case model not in top set: ${c.make}/${c.model}`)
  const issues = (await db.execute(sql`select make_key, model_key, band, tests, dangerous, groups, reasons from registry.mot_issues where kind='car'`)).rows as any[]
  const stats = (await db.execute(sql`select make_key, model_key, band, sum(fails)::int f from registry.mot_stats where kind='car' group by 1,2,3`)).rows as any[]
  const failsOf = new Map(stats.map(s => [`${s.make_key}/${s.model_key}/${s.band}`, Number(s.f)]))
  const base = new Map(
    ((await db.execute(sql`select band, fails::float/nullif(tests,0) r from registry.mot_baseline where kind='car'`)).rows as any[]).map(b => [Number(b.band), Number(b.r)])
  )
  const reasonText = new Map(
    ((await db.execute(sql`select code, fail_text from registry.mot_reasons`)).rows as any[]).map(r => [r.code as string, r.fail_text as string])
  )
  const rows = new Map<string, Row[]>()
  for (const i of issues) {
    const key = `${i.make_key}/${i.model_key}`
    if (!keys.has(key)) continue
    const r: Row = { make: i.make_key, model: i.model_key, band: Number(i.band), tests: Number(i.tests), dangerous: Number(i.dangerous), groups: i.groups, reasons: i.reasons }
    if (r.tests < 200) continue
    rows.set(key, [...(rows.get(key) ?? []), r])
  }
  const nameOf = (key: string): string => CASES.find(c => `${c.make}/${c.model}` === key)?.display ?? key.replace('/', ' ')

  const docs: Doc[] = []
  for (const [key, list] of rows) {
    list.sort((a, b) => a.band - b.band)
    for (const lang of LANGS) {
      const lines = list.map(r => ({ r, ...bandLine(lang, r, failsOf.get(`${key}/${r.band}`) ?? 0, base.get(r.band), reasonText) }))
      docs.push({ key, band: null, lang, text: `${T[lang].head(nameOf(key))} ${T[lang].sep}. ` + lines.map(l => l.line).join(' '), groups: [...new Set(lines.flatMap(l => l.groups))] })
      for (const l of lines)
        docs.push({ key, band: l.r.band, lang, text: `${T[lang].head(nameOf(key))} ${l.line}`, groups: l.groups })
    }
  }
  console.error('docs', docs.length, 'A', docs.filter(d => d.band === null).length)
  console.error('sample B ua:', docs.find(d => d.band === 4 && d.lang === 'ua')!.text)
  console.error('sample A en:', docs.find(d => d.band === null && d.lang === 'en')!.text)
  const vecs = await embedAll(docs.map(d => d.text), 'docs')

  const qv = async (t: string): Promise<number[]> => (await embed([t], 'query', { cacheDir: MODEL_CACHE }))[0]!
  const dist = (v: number[], i: number): number => 1 - dot(v, vecs[i]!)
  const pool = (lang: Lang, grain: 'A' | 'B', model?: string): number[] =>
    docs.flatMap((d, i) => (d.lang === lang && (grain === 'A' ? d.band === null : d.band !== null) && (!model || d.key === model) ? [i] : []))

  const results: any[] = []
  for (const lang of LANGS) {
    for (const c of CASES) {
      const key = `${c.make}/${c.model}`
      const rec: any = { lang, q: fullQuery(lang, c), key, band: c.band, group: c.group }
      const vFull = await qv(fullQuery(lang, c))
      const vSym = await qv(c.sym[lang])
      for (const grain of ['A', 'B'] as const) {
        const all = pool(lang, grain)
          .map(i => ({ i, d: dist(vFull, i) }))
          .sort((a, b) => a.d - b.d)
        const rank = all.findIndex(x => docs[x.i]!.key === key) + 1
        const top1 = all[0]!
        rec[grain] = {
          fullBest: +top1.d.toFixed(4),
          fullTopModel: docs[top1.i]!.key,
          fullModelRank: rank,
          fullBandHit: grain === 'B' ? docs[top1.i]!.band === c.band : null,
          fullBandHitInModel: grain === 'B' ? docs[all.find(x => docs[x.i]!.key === key)!.i]!.band === c.band : null
        }
        const inModel = pool(lang, grain, key)
          .map(i => ({ i, d: dist(vSym, i) }))
          .sort((a, b) => a.d - b.d)
        const t = inModel[0]!
        rec[grain].filtBest = +t.d.toFixed(4)
        rec[grain].filtBand = docs[t.i]!.band
        rec[grain].filtBandOk = grain === 'B' ? docs[t.i]!.band === c.band : null
        rec[grain].filtGroupInTop3 = docs[t.i]!.groups.includes(c.group)
      }
      results.push(rec)
    }
  }
  const neg: any[] = []
  for (const lang of LANGS)
    for (const q of NEGATIVES[lang]) {
      const v = await qv(q)
      const o: any = { lang, q }
      for (const grain of ['A', 'B'] as const) o[grain] = +Math.min(...pool(lang, grain).map(i => dist(v, i))).toFixed(4)
      neg.push(o)
    }
  writeFileSync(OUT, JSON.stringify({ docs: docs.length, results, neg }, null, 1))
  console.error('written', OUT)
} finally {
  await close()
}
