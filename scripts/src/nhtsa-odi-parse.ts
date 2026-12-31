/**
 * Pure parsing and folding of NHTSA's ODI flat files (tab-separated, no header row, dates `YYYYMMDD`). The column names and order
 * are the published layouts `rcl/RCL.txt` and `cmpl/CMPL.txt` on static.nhtsa.gov; fields are read by name from these lists,
 * and a line with another field count is rejected (the caller aborts when too many are: the layout changed).
 */
import { makeKey, modelKey } from '@carplates/shared'
import type { NhtsaComplaintStatInsert, NhtsaRecallInsert, NhtsaRecallModelInsert } from '@carplates/db'
import { z } from 'zod'

export const RECALL_COLUMNS = [
  'RECORD_ID',
  'CAMPNO',
  'MAKETXT',
  'MODELTXT',
  'YEARTXT',
  'MFGCAMPNO',
  'COMPNAME',
  'MFGNAME',
  'BGMAN',
  'ENDMAN',
  'RCLTYPECD',
  'POTAFF',
  'ODATE',
  'INFLUENCED_BY',
  'MFGTXT',
  'RCDATE',
  'DATEA',
  'RPNO',
  'FMVSS',
  'DESC_DEFECT',
  'CONEQUENCE_DEFECT',
  'CORRECTIVE_ACTION',
  'NOTES',
  'RCL_CMPT_ID',
  'MFR_COMP_NAME',
  'MFR_COMP_DESC',
  'MFR_COMP_PTNO',
  'DO_NOT_DRIVE',
  'PARK_OUTSIDE'
] as const

export const COMPLAINT_COLUMNS = [
  'CMPLID',
  'ODINO',
  'MFR_NAME',
  'MAKETXT',
  'MODELTXT',
  'YEARTXT',
  'CRASH',
  'FAILDATE',
  'FIRE',
  'INJURED',
  'DEATHS',
  'COMPDESC',
  'CITY',
  'STATE',
  'VIN',
  'DATEA',
  'LDATE',
  'MILES',
  'OCCURENCES',
  'CDESCR',
  'CMPL_TYPE',
  'POLICE_RPT_YN',
  'PURCH_DT',
  'ORIG_OWNER_YN',
  'ANTI_BRAKES_YN',
  'CRUISE_CONT_YN',
  'NUM_CYLS',
  'DRIVE_TRAIN',
  'FUEL_SYS',
  'FUEL_TYPE',
  'TRANS_TYPE',
  'VEH_SPEED',
  'DOT',
  'TIRE_SIZE',
  'LOC_OF_TIRE',
  'TIRE_FAIL_TYPE',
  'ORIG_EQUIP_YN',
  'MANUF_DT',
  'SEAT_TYPE',
  'RESTRAINT_TYPE',
  'DEALER_NAME',
  'DEALER_TEL',
  'DEALER_CITY',
  'DEALER_STATE',
  'DEALER_ZIP',
  'PROD_TYPE',
  'REPAIRED_YN',
  'MEDICAL_ATTN',
  'VEHICLES_TOWED_YN',
  'STATE_OF_INCIDENT',
  'VEHICLE_OPERATOR'
] as const

const text = z.string().transform(v => v.replace(/\s+/g, ' ').trim() || null)
/** `YYYYMMDD` -> ISO `yyyy-mm-dd`, null when empty or not a real calendar day. */
export function parseFlatDate(raw: string): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(raw.trim())
  if (!match) return null
  const iso = `${match[1]}-${match[2]}-${match[3]}`
  const time = Date.parse(`${iso}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : null
}
const date = z.string().transform(parseFlatDate)
const count = z.string().transform(v => Number.parseInt(v, 10) || 0)
/** NHTSA writes 9999 for an unknown model year: such rows cannot be looked up and are dropped. */
const year = z.coerce.number().int().min(1900).max(2100)

const recallRowSchema = z.object({
  CAMPNO: z.string().trim().min(1),
  MAKETXT: z.string(),
  MODELTXT: z.string(),
  YEARTXT: year,
  COMPNAME: text,
  MFGNAME: text,
  RCLTYPECD: z.literal('V'),
  RCDATE: date,
  DESC_DEFECT: text,
  CONEQUENCE_DEFECT: text,
  CORRECTIVE_ACTION: text,
  DO_NOT_DRIVE: z.string(),
  PARK_OUTSIDE: z.string()
})

const complaintRowSchema = z.object({
  ODINO: z.string().trim().min(1),
  MAKETXT: z.string(),
  MODELTXT: z.string(),
  YEARTXT: year,
  CRASH: z.string(),
  FIRE: z.string(),
  INJURED: count,
  DEATHS: count,
  COMPDESC: z.string(),
  LDATE: z.string(),
  PROD_TYPE: z.literal('V')
})

/** The named fields of one line, or null when the line does not have the layout's field count. */
export function toRecord<const C extends readonly string[]>(
  columns: C,
  line: string
): Record<C[number], string> | null {
  const fields = line.split('\t')
  if (fields.length !== columns.length) return null
  return Object.fromEntries(columns.map((name, i) => [name, fields[i]!])) as Record<C[number], string>
}

export type RecallFold = {
  campaigns: Map<string, NhtsaRecallInsert>
  links: Map<string, NhtsaRecallModelInsert>
  lines: number
  malformed: number
}

export const newRecallFold = (): RecallFold => ({ campaigns: new Map(), links: new Map(), lines: 0, malformed: 0 })

const OVER_THE_AIR = /over[- ]the[- ]air|\bOTA\b/i

export function addRecallLine(fold: RecallFold, line: string): void {
  if (!line) return
  fold.lines += 1
  const record = toRecord(RECALL_COLUMNS, line)
  if (!record) {
    fold.malformed += 1
    return
  }
  // Equipment, tyre and child-seat campaigns (and unknown years) are not vehicle recalls.
  const parsed = recallRowSchema.safeParse(record)
  if (!parsed.success) return
  const row = parsed.data
  const make = makeKey(row.MAKETXT)
  const model = modelKey(row.MODELTXT)
  if (!make || !model) return

  if (!fold.campaigns.has(row.CAMPNO)) {
    fold.campaigns.set(row.CAMPNO, {
      campaignNo: row.CAMPNO,
      reportedAt: row.RCDATE,
      summary: row.DESC_DEFECT,
      consequence: row.CONEQUENCE_DEFECT,
      remedy: row.CORRECTIVE_ACTION,
      parkIt: /^y/i.test(row.DO_NOT_DRIVE),
      parkOutside: /^y/i.test(row.PARK_OUTSIDE),
      // The flat file has no over-the-air flag (the API does): read it from the remedy text.
      ota: OVER_THE_AIR.test(row.CORRECTIVE_ACTION ?? '')
    })
  }
  const key = `${make}|${model}|${row.YEARTXT}|${row.CAMPNO}`
  if (!fold.links.has(key)) {
    fold.links.set(key, {
      makeKey: make,
      modelKey: model,
      modelYear: row.YEARTXT,
      campaignNo: row.CAMPNO,
      component: row.COMPNAME,
      producer: row.MFGNAME
    })
  }
}

/** One complaint (ODI number) about one vehicle; the file repeats it once per component. */
type Complaint = {
  crash: boolean
  fire: boolean
  injuries: number
  deaths: number
  /** `YYYYMMDD` as written in the file ('' when unknown): a short flat string, cheap to keep 1.6 M of. */
  filed: string
  components: string[]
}

export type ComplaintFold = {
  /** `make|model|year` -> ODI number -> complaint. */
  vehicles: Map<string, Map<string, Complaint>>
  lines: number
  malformed: number
  /** One shared string per component name. */
  names: Map<string, string>
}

export const newComplaintFold = (): ComplaintFold => ({ vehicles: new Map(), lines: 0, malformed: 0, names: new Map() })

/** Model years folded in one read of the file: keeping all 1.6 M complaints at once needs over 2 GB. */
export type YearPart = { index: number; of: number }

export function addComplaintLine(fold: ComplaintFold, line: string, part?: YearPart): void {
  if (!line) return
  fold.lines += 1
  const record = toRecord(COMPLAINT_COLUMNS, line)
  if (!record) {
    fold.malformed += 1
    return
  }
  if (part && (Number(record.YEARTXT) || 0) % part.of !== part.index) return
  const parsed = complaintRowSchema.safeParse(record)
  if (!parsed.success) return
  const row = parsed.data
  const make = makeKey(row.MAKETXT)
  const model = modelKey(row.MODELTXT)
  if (!make || !model) return

  const vehicleKey = `${make}|${model}|${row.YEARTXT}`
  let vehicle = fold.vehicles.get(vehicleKey)
  if (!vehicle) fold.vehicles.set(vehicleKey, (vehicle = new Map()))
  let complaint = vehicle.get(row.ODINO)
  if (!complaint) {
    complaint = { crash: false, fire: false, injuries: 0, deaths: 0, filed: '', components: [] }
    vehicle.set(row.ODINO, complaint)
  }
  complaint.crash ||= row.CRASH === 'Y'
  complaint.fire ||= row.FIRE === 'Y'
  complaint.injuries = Math.max(complaint.injuries, row.INJURED)
  complaint.deaths = Math.max(complaint.deaths, row.DEATHS)
  if (row.LDATE > complaint.filed) complaint.filed = row.LDATE

  // "STEERING:ELECTRIC POWER ASSIST" -> "STEERING", the top level the API reports and the web translates.
  const top = row.COMPDESC.split(':')[0]!.trim()
  if (!top) return
  let name = fold.names.get(top)
  if (name === undefined) fold.names.set(top, (name = top))
  if (!complaint.components.includes(name)) complaint.components.push(name)
}

export function toComplaintStats(fold: ComplaintFold, topComponents: number): NhtsaComplaintStatInsert[] {
  return [...fold.vehicles].map(([key, complaints]) => {
    const [make, model, modelYear] = key.split('|') as [string, string, string]
    const components = new Map<string, number>()
    const stat = { crashes: 0, fires: 0, injuries: 0, deaths: 0, latestFiled: '' }
    for (const c of complaints.values()) {
      if (c.crash) stat.crashes += 1
      if (c.fire) stat.fires += 1
      stat.injuries += c.injuries
      stat.deaths += c.deaths
      if (c.filed > stat.latestFiled) stat.latestFiled = c.filed
      for (const name of c.components) components.set(name, (components.get(name) ?? 0) + 1)
    }
    return {
      makeKey: make,
      modelKey: model,
      modelYear: Number(modelYear),
      total: complaints.size,
      ...stat,
      latestFiled: parseFlatDate(stat.latestFiled),
      components: [...components]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, topComponents)
        .map(([name, n]) => ({ name, count: n }))
    }
  })
}
