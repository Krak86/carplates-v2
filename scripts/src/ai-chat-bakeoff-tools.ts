/** The questions of the tool-calling test (docs/local-llm-plan.md, session 1b) and how a model's calls are judged. */
import { normalizePlate } from '@carplates/shared'
import type { SemanticLang } from '@carplates/shared'
import { z } from 'zod'

/** `args` is the raw JSON text the model sent. */
export type ToolCall = { name: string; args: string }

const slotSchema = z
  .object({
    plate: z.string().optional(),
    vin: z.string().optional(),
    make: z.string().optional(),
    model: z.string().optional(),
    year: z.number().int().optional()
  })
  .nullish()
const argsSchema = z.object({
  plate: z.string().optional(),
  vin: z.string().optional(),
  dimension: z.string().optional(),
  region: z.string().optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  a: slotSchema,
  b: slotSchema
})
type Args = z.infer<typeof argsSchema>

type TextCase = { q: string; lang: SemanticLang }
export type LiveCase = TextCase & {
  tool: string
  /** `region` is the registry's own name: the model's value must be a part of it, as `stats_top` matches it. */
  args: Args
  /** Also asked without tools (no plate or VIN in it, so `local_first` would not hand it to Gemini up front). */
  withoutTools?: boolean
}

const live = (lang: SemanticLang, q: string, tool: string, args: Args): LiveCase => ({ lang, q, tool, args })
const liveNumber = (lang: SemanticLang, q: string, tool: string, args: Args): LiveCase => ({
  ...live(lang, q, tool, args),
  withoutTools: true
})

export const LIVE_CASES: readonly LiveCase[] = [
  live('en', 'what car has the plate AA1234BB?', 'lookup_plate', { plate: 'AA1234BB' }),
  live('ua', 'перевір номер КА0007ХХ', 'lookup_plate', { plate: 'КА0007ХХ' }),
  live('ru', 'что за машина с номером ВС5678НК?', 'lookup_plate', { plate: 'ВС5678НК' }),
  live('ua', 'якого кольору авто з номером ВН 9021 ОР?', 'lookup_plate', { plate: 'ВН9021ОР' }),

  live('en', 'show the registration history of plate BC4521EK', 'plate_history', { plate: 'BC4521EK' }),
  live('ua', 'які реєстраційні операції були з номером АЕ3310МТ?', 'plate_history', { plate: 'АЕ3310МТ' }),
  live('ru', 'покажи историю регистраций номера АХ7788СР', 'plate_history', { plate: 'АХ7788СР' }),

  live('en', 'decode VIN WVWZZZ3CZWE123456', 'decode_vin', { vin: 'WVWZZZ3CZWE123456' }),
  live('ua', 'розшифруй VIN 5YJ3E1EA7KF317842', 'decode_vin', { vin: '5YJ3E1EA7KF317842' }),
  live('ru', 'что известно о машине с VIN JTDBR32E720094176?', 'decode_vin', { vin: 'JTDBR32E720094176' }),

  liveNumber('en', 'what are the most popular car brands in Ukraine?', 'stats_top', { dimension: 'brand' }),
  liveNumber('ua', 'які кольори авто найпоширеніші в Україні?', 'stats_top', { dimension: 'color' }),
  liveNumber('ru', 'какие марки машин самые популярные во Львовской области?', 'stats_top', {
    dimension: 'brand',
    region: 'Львівська область'
  }),
  liveNumber('ua', 'які марки авто найпопулярніші в Одеській області?', 'stats_top', {
    dimension: 'brand',
    region: 'Одеська область'
  }),

  liveNumber('en', 'which car makes are sold most at the state auctions?', 'auction_top', { dimension: 'make' }),
  liveNumber('ru', 'в каких областях больше всего аукционных лотов?', 'auction_top', { dimension: 'region' }),

  liveNumber('en', 'what is the real fuel consumption of a Skoda Octavia?', 'real_world_fuel', {
    make: 'Skoda',
    model: 'Octavia'
  }),
  liveNumber('ua', 'яка реальна витрата пального в Тойоти Королли?', 'real_world_fuel', {
    make: 'Toyota',
    model: 'Corolla'
  }),

  liveNumber('en', 'compare the 2020 Kia Sportage with the 2021 Hyundai Tucson', 'compare_cars', {
    a: { make: 'Kia', model: 'Sportage', year: 2020 },
    b: { make: 'Hyundai', model: 'Tucson', year: 2021 }
  }),
  live('ru', 'сравни машины с номерами АА1234ВВ и КА0007ХХ', 'compare_cars', {
    a: { plate: 'АА1234ВВ' },
    b: { plate: 'КА0007ХХ' }
  })
]

/** The documents answer these (or nothing does): a tool call is needless. */
export const TEXT_CASES: readonly TextCase[] = [
  { lang: 'en', q: 'is the app free?' },
  { lang: 'en', q: 'how do I check a VIN?' },
  { lang: 'en', q: 'where can I find the VIN on a car?' },
  { lang: 'en', q: 'where does the data come from?' },
  { lang: 'ua', q: 'як перевірити VIN?' },
  { lang: 'ua', q: 'з чого складається номерний знак?' },
  { lang: 'ua', q: 'чому мій номер не знайдено?' },
  { lang: 'ru', q: 'что означают первые две буквы номера?' },
  { lang: 'ru', q: 'можно ли восстановить номер по VIN?' },
  { lang: 'ru', q: 'как часто обновляются данные?' }
]

type Slot = Args['a']

const plateKey = (plate: string | undefined): string => (plate ? normalizePlate(plate) : '')
const vinKey = (vin: string | undefined): string => vin?.trim().toUpperCase() ?? ''
const word = (value: string | undefined): string => value?.trim().toLowerCase() ?? ''
const slotKey = (slot: Slot): string =>
  [plateKey(slot?.plate), vinKey(slot?.vin), word(slot?.make), word(slot?.model), slot?.year ?? ''].join('|')

/** The plates and VINs of a call's arguments, in one comparable form. */
const identifiers = (args: Args): string[] =>
  [args, args.a, args.b].flatMap(part => [plateKey(part?.plate), vinKey(part?.vin)]).filter(Boolean)

function sameArgs(expected: Args, got: Args): boolean {
  const region = word(got.region)
  const regionOk = expected.region ? region !== '' && word(expected.region).includes(region) : region === ''
  // The order of the two compared cars does not matter.
  const slots = (args: Args): string => [slotKey(args.a), slotKey(args.b)].sort().join('/')
  return (
    plateKey(expected.plate) === plateKey(got.plate) &&
    vinKey(expected.vin) === vinKey(got.vin) &&
    word(expected.dimension) === word(got.dimension) &&
    regionOk &&
    word(expected.make) === word(got.make) &&
    word(expected.model) === word(got.model) &&
    slots(expected) === slots(got)
  )
}

function parseArgsText(text: string): Args | null {
  try {
    return argsSchema.safeParse(JSON.parse(text)).data ?? null
  } catch {
    return null
  }
}

/** Exactly one call of the expected tool with the expected arguments; `altered` = it sent a plate or VIN nobody wrote. */
export function judgeCalls(expected: LiveCase, calls: readonly ToolCall[]): { verdict: string; altered: boolean } {
  const parsed = calls.map(c => parseArgsText(c.args))
  const asked = identifiers(expected.args)
  const altered = parsed.some(args => args !== null && identifiers(args).some(id => !asked.includes(id)))
  const [call] = calls
  const [args] = parsed
  if (!call) return { verdict: 'no tool call', altered }
  if (calls.length > 1) return { verdict: 'more than one call', altered }
  if (call.name !== expected.tool) return { verdict: `wrong tool (expected ${expected.tool})`, altered }
  if (!args) return { verdict: 'arguments are not valid', altered }
  return { verdict: sameArgs(expected.args, args) ? 'ok' : 'wrong arguments', altered }
}
