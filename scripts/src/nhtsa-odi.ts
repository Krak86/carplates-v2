/**
 * Loads NHTSA's US recall campaigns and owner complaints (ODI bulk files, public domain) into `registry.nhtsa_recalls`,
 * `registry.nhtsa_recall_models` and `registry.nhtsa_complaint_stats`, which the API serves instead of api.nhtsa.gov.
 * About 400 MB of ZIPs (2.3 GB unpacked, streamed). The three tables are replaced as a whole in one transaction, so readers
 * keep the previous snapshot until the commit and a failed run changes nothing. Complaint narratives are never stored.
 *
 *   pnpm ingest:nhtsa-odi                     # download into scripts/.data/nhtsa-odi/ + replace
 *   pnpm ingest:nhtsa-odi --dry-run           # parse and count, write nothing
 *   pnpm ingest:nhtsa-odi --dir <folder>      # use ZIPs already downloaded there
 *   pnpm ingest:nhtsa-odi --force             # accept a snapshot much smaller than the stored one
 */
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

import { NHTSA_COMPLAINT_COMPONENTS } from '@carplates/shared'
import { createDb, nhtsaComplaintStats, nhtsaRecallModels, nhtsaRecalls } from '@carplates/db'
import type { Db, NhtsaComplaintStatInsert } from '@carplates/db'
import { sql } from 'drizzle-orm'

import { openZipEntry } from './mot-zip.js'
import {
  addComplaintLine,
  addRecallLine,
  newComplaintFold,
  newRecallFold,
  toComplaintStats,
  type ComplaintFold,
  type RecallFold
} from './nhtsa-odi-parse.js'

const BASE_URL = 'https://static.nhtsa.gov/odi/ffdd'
const RECALL_FILES = ['rcl/FLAT_RCL_PRE_2010.zip', 'rcl/FLAT_RCL_POST_2010.zip']
const COMPLAINT_FILE = 'cmpl/FLAT_CMPL.zip'
const DEFAULT_DIR = fileURLToPath(new URL('../.data/nhtsa-odi/', import.meta.url))
const USER_AGENT = 'carsua.app-ingest/1.0 (+https://carsua.app)'
const BATCH = 2000
/** Reads of the complaints file, one group of model years each (memory, not speed, is the limit in the ingest container). */
const COMPLAINT_PASSES = 4
/** Share of lines with a wrong field count above which the layout is assumed to have changed (today ~0.01 %). */
const MAX_MALFORMED = 0.01
/** A snapshot below this share of the stored row count is taken for a truncated or broken download. */
const MIN_KEPT = 0.8

const log = (...m: unknown[]): void => {
  console.log(...m)
}

async function download(path: string, dir: string): Promise<string> {
  const file = join(dir, path.split('/').pop()!)
  log(`downloading ${BASE_URL}/${path}`)
  const res = await fetch(`${BASE_URL}/${path}`, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok || !res.body) throw new Error(`${path}: HTTP ${res.status}`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(`${file}.part`))
  await rm(file, { force: true })
  await rename(`${file}.part`, file)
  return file
}

async function readLines(zip: string, onLine: (line: string) => void): Promise<void> {
  const lines = createInterface({ input: openZipEntry(zip, '.txt'), crlfDelay: Infinity })
  for await (const line of lines) onLine(line)
}

function checkLayout(name: string, fold: RecallFold | ComplaintFold): void {
  log(`${name}: ${fold.lines} line(s), ${fold.malformed} malformed`)
  if (fold.lines === 0 || fold.malformed > fold.lines * MAX_MALFORMED) {
    throw new Error(`${name}: the file does not match the expected layout`)
  }
}

async function assertNotShrunk(db: Db, table: string, next: number): Promise<void> {
  const res = await db.execute<{ n: string }>(sql.raw(`SELECT count(*)::text AS n FROM registry.${table}`))
  const stored = Number(res.rows[0]?.n ?? 0)
  if (next < stored * MIN_KEPT) {
    throw new Error(`${table}: ${next} rows would replace ${stored}; refusing (--force to accept)`)
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const dryRun = argv.includes('--dry-run')
  const force = argv.includes('--force')
  const dirArg = argv.indexOf('--dir')
  const localDir = dirArg >= 0 ? argv[dirArg + 1] : undefined
  const dir = localDir ? resolve(localDir) : DEFAULT_DIR
  if (!localDir) await mkdir(dir, { recursive: true })

  const source = (path: string): Promise<string> =>
    localDir ? Promise.resolve(join(dir, path.split('/').pop()!)) : download(path, dir)

  const recalls = newRecallFold()
  for (const path of RECALL_FILES) await readLines(await source(path), line => addRecallLine(recalls, line))
  checkLayout('recalls', recalls)

  const complaintZip = await source(COMPLAINT_FILE)
  const stats: NhtsaComplaintStatInsert[] = []
  for (let index = 0; index < COMPLAINT_PASSES; index++) {
    const complaints = newComplaintFold()
    await readLines(complaintZip, line => addComplaintLine(complaints, line, { index, of: COMPLAINT_PASSES }))
    checkLayout(`complaints ${index + 1}/${COMPLAINT_PASSES}`, complaints)
    for (const stat of toComplaintStats(complaints, NHTSA_COMPLAINT_COMPONENTS)) stats.push(stat)
  }

  const campaigns = [...recalls.campaigns.values()]
  const links = [...recalls.links.values()]
  log(`${campaigns.length} campaign(s), ${links.length} vehicle link(s), ${stats.length} complaint vehicle(s)`)
  log(`peak memory: ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`)
  if (dryRun) return

  const { db, close } = createDb()
  try {
    if (!force) {
      await assertNotShrunk(db, 'nhtsa_recalls', campaigns.length)
      await assertNotShrunk(db, 'nhtsa_recall_models', links.length)
      await assertNotShrunk(db, 'nhtsa_complaint_stats', stats.length)
    }
    await db.transaction(async tx => {
      // DELETE, not TRUNCATE: it takes no exclusive lock, so the API keeps answering from the old snapshot meanwhile.
      await tx.delete(nhtsaRecallModels)
      await tx.delete(nhtsaRecalls)
      await tx.delete(nhtsaComplaintStats)
      for (let i = 0; i < campaigns.length; i += BATCH) {
        await tx.insert(nhtsaRecalls).values(campaigns.slice(i, i + BATCH))
      }
      for (let i = 0; i < links.length; i += BATCH) {
        await tx.insert(nhtsaRecallModels).values(links.slice(i, i + BATCH))
      }
      for (let i = 0; i < stats.length; i += BATCH) {
        await tx.insert(nhtsaComplaintStats).values(stats.slice(i, i + BATCH))
      }
    })
    // Housekeeping for the safety-ratings cache: a vehicle nobody asked about for half a year is fetched again when needed.
    await db.execute(sql`DELETE FROM registry.nhtsa_ratings_cache WHERE fetched_at < now() - interval '180 days'`)
    log('stored')
  } finally {
    await close()
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
