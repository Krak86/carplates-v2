/**
 * Translates the UK MOT reasons that have no hand-written ua / ru label (`packages/shared/src/motReasonLabels.ts`) with a
 * LOCAL model, ahead of time: NLLB-200-distilled-600M through @huggingface/transformers (ONNX, GPU via DirectML fp16 on
 * Windows; downloads into `scripts/.cache/models` on first run, git-ignored). Same model / device flags / retry as
 * `rdw-recalls-translate.ts`. English -> uk and English -> ru directly (the source is already English).
 *
 * The English label is "<item>: <fail text>" from `registry.mot_reasons` (the way the UI already shows an untranslated
 * reason), trailing period trimmed. Output = the reviewable file `packages/shared/src/motReasonLabels.generated.ts`
 * ([en, ua, ru] per code); read-only on the database. Codes already in that file are skipped, so a rerun continues.
 *
 *   pnpm ingest:mot-reasons:translate --dump ./pilot.md --limit 30   # skim first: no writes
 *   pnpm ingest:mot-reasons:translate --export-en ./mot-reasons-en.tsv  # the English labels for an external translator
 *   pnpm ingest:mot-reasons:translate --import .                     # build the generated file from mot-reasons-en / -ru / -uk .tsv
 *   pnpm ingest:mot-reasons:translate                                # translate all missing with NLLB, rewrite the generated file
 *   flags: --limit N · --offset N · --device dml|cpu (cpu = q8) · --uk-from ru|en (default ru: Ukrainian is translated from the Russian result, which measured cleaner) · --gloss off to skip the MOT glossary
 *
 * A label whose output looks degenerate (empty, runaway length, repeated phrases) is retried once with a harsher repetition
 * penalty; if it still fails, the code gets NO entry and keeps showing DVSA's English wording.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDb, motReasons } from '@carplates/db'
import { GENERATED_MOT_REASON_LABELS, hasHandWrittenMotReasonLabel } from '@carplates/shared'
import { env, pipeline } from '@huggingface/transformers'
import { asc } from 'drizzle-orm'

import { applyMotGlossary } from './mot-reasons-glossary.js'

const MODEL = 'Xenova/nllb-200-distilled-600M'
const TARGETS = [
  ['ua', 'ukr_Cyrl'],
  ['ru', 'rus_Cyrl']
] as const
const GENERATED_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'packages',
  'shared',
  'src',
  'motReasonLabels.generated.ts'
)

type Args = {
  exportEn?: string
  importDir?: string
  ukFrom: 'en' | 'ru'
  limit?: number
  offset?: number
  dump?: string
  device: 'dml' | 'cpu'
  gloss: boolean
}

function parseArgs(argv: string[]): Args {
  const a: Args = { ukFrom: 'ru', device: 'dml', gloss: true }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--limit') a.limit = Number(argv[++i])
    else if (arg === '--offset') a.offset = Number(argv[++i])
    else if (arg === '--dump') a.dump = argv[++i]
    else if (arg === '--device') a.device = argv[++i] === 'cpu' ? 'cpu' : 'dml'
    else if (arg === '--import') a.importDir = argv[++i]
    else if (arg === '--export-en') a.exportEn = argv[++i]
    else if (arg === '--uk-from') a.ukFrom = argv[++i] === 'en' ? 'en' : 'ru'
    else if (arg === '--gloss') a.gloss = argv[++i] !== 'off'
  }
  return a
}

/** "<item>: <fail text>" without the trailing period and doubled spaces. */
function englishLabel(item: string, failText: string): string {
  const clean = (s: string): string =>
    s
      .replace(/\s+/g, ' ')
      .replace(/[.;]+$/, '')
      .trim()
  const fail = clean(failText)
  return fail ? `${clean(item)}: ${fail}` : clean(item)
}

/** True when a translation looks broken: empty, runaway length, or the same word run repeated. */
function isDegenerate(source: string, out: string): boolean {
  if (!out.trim()) return true
  if (out.length > source.length * 3 + 40) return true
  if (source.length > 30 && out.length < source.length * 0.25) return true
  const words = out.toLowerCase().split(/\s+/)
  const seen = new Map<string, number>()
  for (let i = 0; i + 3 <= words.length; i++) {
    const gram = words.slice(i, i + 3).join(' ')
    const n = (seen.get(gram) ?? 0) + 1
    if (n >= 3) return true
    seen.set(gram, n)
  }
  return false
}

type Translator = (text: string, target: string, source?: string) => Promise<string | null>

async function loadTranslator(device: Args['device']): Promise<Translator> {
  env.cacheDir = join(dirname(fileURLToPath(import.meta.url)), '..', '.cache', 'models')
  const tr = await pipeline('translation', MODEL, device === 'dml' ? { device: 'dml', dtype: 'fp16' } : { dtype: 'q8' })
  const run = async (text: string, target: string, source: string, penalty: number): Promise<string> => {
    const res = (await tr(text, {
      src_lang: source,
      tgt_lang: target,
      max_length: 200,
      no_repeat_ngram_size: 4,
      repetition_penalty: penalty
    })) as { translation_text: string }[]
    const out = (res[0]?.translation_text ?? '').replace(/[.;]+$/, '').trim()
    return out.charAt(0).toUpperCase() + out.slice(1) // the glossary rewrites can lower-case the first word
  }
  return async (text, target, source = 'eng_Latn') => {
    let out = await run(text, target, source, 1.15)
    if (isDegenerate(text, out)) out = await run(text, target, source, 1.6)
    return isDegenerate(text, out) ? null : out
  }
}

type Entry = readonly [string, string, string]

/** The generated file's source: sorted by code, JSON-quoted strings (`pnpm format` restyles them). */
function renderFile(entries: ReadonlyMap<string, Entry>): string {
  const body = [...entries]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([code, e]) => `  ${JSON.stringify(code)}: [${e.map(s => JSON.stringify(s)).join(', ')}]`)
    .join(',\n')
  return `/**
 * GENERATED by \`pnpm ingest:mot-reasons:translate --import\` from the owner-reviewed \`scripts/mot-reasons-{en,ru,uk}.tsv\`:
 * [English, Ukrainian, Russian] per MOT reason code, for the reasons that have no hand-written label in
 * \`motReasonLabels.ts\` (which wins). Do not edit by hand; edit the TSVs and re-run the import.
 */
export const GENERATED_LABELS: Readonly<Record<string, readonly [string, string, string]>> = {
${body}
}
`
}

/** "code<TAB>text" lines of one translated file. */
async function readTsv(path: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const line of (await readFile(path, 'utf8')).split(/\r?\n/)) {
    const [code, text] = line.split('\t')
    if (code && text?.trim()) out.set(code, text.trim())
  }
  return out
}

/** Builds the generated file from externally translated files (mot-reasons-en / -ru / -uk .tsv in `dir`); no model, no database. */
async function importTranslated(dir: string): Promise<void> {
  const [en, ru, uk] = await Promise.all(['en', 'ru', 'uk'].map(l => readTsv(join(dir, `mot-reasons-${l}.tsv`))))
  const entries = new Map<string, Entry>()
  for (const [code, e] of en!) {
    const ru1 = ru!.get(code)
    const uk1 = uk!.get(code)
    if (!ru1 || !uk1) throw new Error(`${code}: missing ru or uk`)
    if (!hasHandWrittenMotReasonLabel(code)) entries.set(code, [e, uk1, ru1])
  }
  await writeFile(GENERATED_FILE, renderFile(entries))
  console.log(`wrote ${GENERATED_FILE}: ${entries.size} entries; run pnpm format`)
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.importDir) return importTranslated(args.importDir)
  const { db, close } = createDb()
  try {
    const rows = await db.select().from(motReasons).orderBy(asc(motReasons.code))
    const have = new Map<string, Entry>(Object.entries(GENERATED_MOT_REASON_LABELS))
    let todo = rows.filter(r => !hasHandWrittenMotReasonLabel(r.code) && (args.dump || !have.has(r.code)))
    console.log(`${rows.length} reason(s), ${todo.length} to translate, ${have.size} already generated`)
    if (args.exportEn) {
      // For an external translator: one line per code, "code<TAB>English label", no model run.
      const lines = todo.map(r => `${r.code}\t${englishLabel(r.item, r.failText)}`)
      await writeFile(args.exportEn, `${lines.join('\n')}\n`)
      console.log(`wrote ${todo.length} English label(s) to ${args.exportEn}`)
      return
    }
    if (args.offset || args.limit)
      todo = todo.slice(args.offset ?? 0, args.limit ? (args.offset ?? 0) + args.limit : undefined)
    if (todo.length === 0) return

    const translate = await loadTranslator(args.device)
    const dump: string[] = []
    let failed = 0
    const t0 = Date.now()
    for (const [i, r] of todo.entries()) {
      const en = englishLabel(r.item, r.failText)
      const input = args.gloss ? applyMotGlossary(en) : en
      // One at a time: fp16 NLLB misbehaves on concurrent / padded input. Ukrainian pivots through the Russian result by default.
      const ru = await translate(input, TARGETS[1][1])
      const ua =
        args.ukFrom === 'ru' && ru
          ? await translate(ru, TARGETS[0][1], 'rus_Cyrl')
          : await translate(input, TARGETS[0][1])
      if (!ua || !ru) {
        failed++
        console.log(`  no usable translation, keeping DVSA English: ${en}`)
        continue
      }
      have.set(r.code, [en, ua, ru])
      dump.push(`- \`${r.code}\`\n  - EN: ${en}\n  - UA: ${ua}\n  - RU: ${ru}\n`)
      if ((i + 1) % 20 === 0 || i + 1 === todo.length) {
        const left = (((todo.length - i - 1) * (Date.now() - t0)) / (i + 1) / 60000).toFixed(1)
        console.log(`${i + 1}/${todo.length}, ${failed} failed, ~${left} min left`)
      }
    }
    if (args.dump) {
      await writeFile(args.dump, dump.join('\n'))
      console.log(`wrote ${args.dump} (no database or source changes)`)
    } else {
      await writeFile(GENERATED_FILE, renderFile(have))
      console.log(`wrote ${GENERATED_FILE}: ${have.size} entries; run pnpm format, then review`)
    }
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
