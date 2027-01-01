/**
 * Registry model → searchable name for the Wikimedia photo pre-warm. The registry stores factory indexes (`21104`,
 * `110307-42`, `T13110`) and engine-code names (`E 270 CDI`, `116 i`) that Commons / Wikipedia know under a marketing
 * name (VAZ-2110, ZAZ Slavuta, Mercedes-Benz E-Class). Rows stay keyed by the registry brand/model; only the search
 * and the title matching use the alias.
 */

import { engineSizeStart } from './engineSize.js'
import { ZAZ_FAMILY_SEARCH, zazFactoryFamily } from './modelFamily.js'

export type WikiSearchName = {
  /** Commons file-title search brand, e.g. `VAZ`. */
  brand: string
  /** Commons search + title-match model, e.g. `2110`, `Niva`. */
  model: string
  /** Wikipedia (en/ru/uk) search text for the lead image; Cyrillic where the article is Russian/Ukrainian-named. */
  leadQuery: string
}

const VAZ_BRANDS = new Set(['ваз', 'lada', 'богдан', 'bogdan', 'vaz'])
const KRAZ_BRANDS = new Set(['краз', 'kraz'])
const ZAZ_BRANDS = new Set(['заз', 'заз-daewoo', 'zaz'])

const vaz = (number: string): WikiSearchName => ({ brand: 'VAZ', model: number, leadQuery: `ВАЗ-${number}` })
const named = (brand: string, model: string, leadQuery = `${brand} ${model}`): WikiSearchName => ({
  brand,
  model,
  leadQuery
})

function vazAlias(model: string): WikiSearchName | null {
  const digits = /^(\d{4,6})(?:\D.*)?$/.exec(model)?.[1]
  if (!digits) return null
  const four = digits.slice(0, 4)
  if (four === '2121' || four === '2131') return named('Lada', 'Niva', 'Lada Niva')
  if (four === '2170' || four === '2171' || four === '2172') return named('Lada', 'Priora', 'Lada Priora')
  if (four === '1117' || four === '1118' || four === '1119') return named('Lada', 'Kalina', 'Lada Kalina')
  if (four === '2101' || four === '2102' || four === '2103' || four === '2104') return vaz(four)
  if (four === '2105' || four === '2106' || four === '2107') return vaz(four)
  if (four === '2108' || four === '2109') return vaz(four)
  if (four === '2110' || four === '2111' || four === '2112' || four === '2113') return vaz(four)
  if (four === '2114' || four === '2115') return vaz(four)
  if (four === '2190' || four === '2191') return named('Lada', 'Granta', 'Lada Granta')
  return null
}

function zazAlias(model: string): WikiSearchName | null {
  const m = model.toLowerCase()
  // A bare `lanos` stays searchable as is; only "lanos <trim>" is renamed. Families without a search name map to null.
  const family = /^lanos\s\S/.test(m) ? 'Lanos' : m === 'nubira' ? 'Nubira' : zazFactoryFamily(m, true)
  return (family && ZAZ_FAMILY_SEARCH[family]) || null
}

const MERCEDES_CLASS = /^([abces])\s?\d{2,3}[a-z]{0,3}(?:\s|$)/
const BMW_SERIES = /^([1-8])\d{2}\s?[a-z]{0,3}$/

/** The searchable name for a registry brand/model (both already lower-cased), or null when the model is searchable as is. */
export function wikiSearchName(registryBrandRaw: string, modelRaw: string): WikiSearchName | null {
  // The API receives the registry's upper-case text; the rules below are written in lower case.
  const registryBrand = registryBrandRaw.toLowerCase()
  const model = modelRaw.toLowerCase()
  // Many registry rows carry the model inside `brand` too ("ваз 21063", "заз-daewoo t13110", "mercedes-benz e 200").
  const brand = registryBrand.split(' ')[0] ?? registryBrand
  const alias = brandAlias(brand, model)
  if (alias) return alias
  // "corolla 1.33l", "a4 1.8", "mazda 6 2.5": the engine size is not part of the model name.
  // `engineSizeStart` is a linear scan: the old lazy `^(.*?[a-z0-9])\s+\d\.\d.*$` was a ReDoS (see engineSize.ts).
  const sizeAt = engineSizeStart(model, /[a-zа-я0-9]/)
  const base = sizeAt === -1 ? '' : model.slice(0, sizeAt)
  if (base) return named(brand, base.replace(/^nuovo /, ''))
  // "seat leon" + "leon": the model is repeated in the brand, and a search for "seat leon leon" finds nothing.
  const rest = registryBrand.slice(brand.length).trim()
  if (rest && (model === rest || model.startsWith(`${rest} `))) return named(brand, model)
  return null
}

/**
 * Богдан / Ataman bus indexes (Cherkasy, Isuzu chassis). "а-09202", "a-092h6" → "a09202", "a092h6": the registry mixes
 * Cyrillic and Latin look-alikes. Ataman D-093 has no article, and Богдан cars are VAZ indexes, so both fall through.
 */
function cherkasyBusAlias(brand: string, model: string): WikiSearchName | null {
  const code = model.replace(/а/g, 'a').replace(/н/g, 'h').replace(/-/g, '')
  if (brand === 'богдан' || brand === 'bogdan') {
    const index = /^a(09[123])/.exec(code)?.[1]
    return index ? named('Bogdan', `A${index}`, `Богдан А${index}`) : null
  }
  // The A092H6 article also lists the 09216 suburban (A) and special-purpose (D) buses.
  if (/^(a092h6|[ad]09216)/.test(code)) return named('Ataman', 'A092H6')
  if (code.startsWith('a092')) return named('Ataman', 'A092', 'Ataman А092')
  if (code.startsWith('a093')) return named('Ataman', 'A093', 'Ataman А093')
  return null
}

function brandAlias(brand: string, model: string): WikiSearchName | null {
  if (brand === 'geely') {
    if (/^mr-?7151/.test(model.replace(/\s/g, '-'))) return named('Geely', 'MK')
    if (model === 'mk cross') return named('Geely', 'MK Cross')
    if (/^(mk )?jl71[56]2/.test(model)) return named('Geely', 'MK')
    if (/^ck-?2/.test(model)) return named('Geely', 'CK')
    if (/^fe-?1/.test(model) || /^lc-?1/.test(model)) return named('Geely', 'LC')
    if (/^(fc )?mr-?7180/.test(model)) return named('Geely', 'FC')
  }
  if (brand === 'fiat' && /^(nuovo )?doblo/.test(model)) return named('Fiat', 'Doblo')
  if (brand === 'kia' && model.startsWith('sorento')) return named('Kia', 'Sorento')
  if (brand === 'mitsubishi') {
    if (model === 'l 400') return named('Mitsubishi', 'L400')
    if (model === 'speace star') return named('Mitsubishi', 'Space Star')
    if (model === 'carizma') return named('Mitsubishi', 'Carisma')
    if (model.startsWith('pajero')) return named('Mitsubishi', 'Pajero')
  }
  if (brand === 'peugeot') {
    if (model.startsWith('expert')) return named('Peugeot', 'Expert')
    // Trim words after the number: "307 xs 2.0 e".
    const number = /^(\d{3})\s[a-z]{1,3}(\s|$)/.exec(model)?.[1]
    if (number) return named('Peugeot', number)
  }
  if (KRAZ_BRANDS.has(brand)) {
    // "63221", "6322-021" are trims of the KrAZ-6322; other indexes ("65055", "255б") have an article of their own.
    const digits = /^(\d{3,5})/.exec(model)?.[1]
    if (!digits) return null
    const number = digits.startsWith('6322') ? '6322' : digits
    return named('KrAZ', number, `KrAZ-${number}`)
  }
  if (brand === 'man') {
    // "tgx 18.440", "tgs 28.320", "tgl 8.180 bls": the number is the weight/power code, the family is the article.
    const tg = /^(tgx|tgs|tga|tgl|tgm)(?:\s|$)/.exec(model)?.[1]
    if (tg) return named('MAN', tg.toUpperCase(), `MAN ${tg.toUpperCase()}`)
    // Pre-TG ranges: "l 2000" / "8.163" (light, 6–10 t) and "f 2000" / "19.403" (heavy, 19–35 t).
    if (/^l\s?2000/.test(model) || /^(6|8|9|10)\.\d{3}$/.test(model)) return named('MAN', 'L2000', 'MAN L2000')
    if (/^f\s?2000/.test(model) || /^(19|26|32|33|35)\.\d{3}$/.test(model)) return named('MAN', 'F2000', 'MAN F2000')
  }
  if (brand === 'газ') {
    if (model.startsWith('2410')) return named('GAZ', '24', 'ГАЗ-24 Волга')
    // Gazelle: 2705 / 3221 vans and the 3302 family (33021, 330202, 3302-14, 330232-414 …).
    if (/^(2705|3221|3302)/.test(model)) return named('GAZ', 'Gazelle', 'ГАЗель')
    if (model.startsWith('2752') || model.startsWith('2217')) return named('GAZ', 'Sobol', 'ГАЗ Соболь')
    if (model.startsWith('31105')) return named('GAZ', '31105', 'ГАЗ-31105 Волга')
    if (/^(3110|31029|3102)/.test(model)) return named('GAZ', '3110', 'ГАЗ-3110 Волга')
    // Soviet-era models carry the bare article number plus a variant suffix: 5203 (GAZ-52), 5312 (GAZ-53), 6611 (GAZ-66).
    const soviet = /^(51|52|53|66|69|21|24|3307)(?:\D|\d{2}|$)/.exec(model)?.[1]
    if (soviet) return named('GAZ', soviet, `ГАЗ-${soviet}`)
  }
  if (brand === 'зил' || brand === 'зіл') {
    const zil = /^(130|131|157|4331|4334)/.exec(model)?.[1]
    if (zil) return named('ZIL', zil, `ЗИЛ-${zil}`)
    if (/^4333/.test(model)) return named('ZIL', '4331', 'ЗИЛ-4331')
  }
  // PAZ-3205 and its 32053 / 32054 / 3206 variants; the older PAZ-672 has an article of its own.
  if (brand === 'паз') {
    if (/^320[3-6]/.test(model)) return named('PAZ', '3205', 'ПАЗ-3205')
    if (model.startsWith('672')) return named('PAZ', '672', 'ПАЗ-672')
  }
  // All A079 variants (".14", ".23 эталон", "Ш") share one article; the registry types "а" in Cyrillic or Latin.
  if (brand === 'баз') {
    if (/^[аa]079/.test(model)) return named('BAZ', 'A079', 'БАЗ-А079')
    // 22154 and the LPG ("спг") rows are the same minibus.
    if (model.startsWith('2215')) return named('BAZ', '2215', 'БАЗ-2215')
  }
  // Must stay above the VAZ check: `богдан` is in VAZ_BRANDS for the passenger cars it assembled.
  if (brand === 'богдан' || brand === 'bogdan' || brand === 'ataman') {
    const bus = cherkasyBusAlias(brand, model)
    if (bus) return bus
  }
  // "25 пе", "25а нова", "25 d", "25 f" are modifications listed in the Рута 25 article.
  if (brand === 'рута' && /^25(?!\d)/.test(model)) return named('Ruta', '25', 'Рута 25')
  // 437040 / 437041 / 437043 are MAZ-4370 trucks; 4371xx (437141, 4371N2) is another article.
  if (brand === 'маз' && model.startsWith('4370')) return named('MAZ', '4370', 'МАЗ-4370')
  if (brand === 'уаз') {
    if (/^(3909|3962|2206|3741|3303|452)/.test(model)) return named('UAZ', '452', 'УАЗ-452')
    if (/^(3151|469)/.test(model)) return named('UAZ', '469', 'УАЗ-469')
    if (model.startsWith('3163')) return named('UAZ', 'Patriot', 'УАЗ Патріот')
  }
  // "220301", "2203-01", "2203802" are trims of the RAF-2203 (22031 / 22038 have articles of their own).
  if ((brand === 'раф' || brand === 'raf') && /^2203(-|\d{2}|$)/.test(model)) return named('RAF', '2203', 'РАФ-2203')
  if (brand === 'иж') {
    if (model.startsWith('2125')) return named('IZh', '2125', 'ИЖ-2125 Комби')
    if (model.startsWith('2717')) return named('IZh', '2717', 'ИЖ-2717')
  }
  if (brand === 'hyundai' && model === 'h200') return named('Hyundai', 'H-1')
  if (brand === 'mazda' && /^\d$/.test(model)) return named('Mazda', `Mazda${model}`)
  if (brand === 'citroen' && /^c \d$/.test(model)) return named('Citroen', model.replace(' ', ''))
  // "c1sx" is a typo for the C1 (the registry has no SX trim).
  if (brand === 'citroen' && model === 'c1sx') return named('Citroen', 'C1')
  if (brand === 'chrysler' && /^gr\.? ?voyager/.test(model)) return named('Chrysler', 'Grand Voyager')
  if (brand === 'skoda' && model.startsWith('octavia a8')) return named('Skoda', 'Octavia')
  if (brand === 'volvo' && /^v\d{2}cc$/.test(model)) return named('Volvo', model.slice(0, 3))
  if (brand === 'peugeot' && model === 'e2008') return named('Peugeot', '2008')
  if (brand === 'renault' && model === 'clio simbol') return named('Renault', 'Symbol')
  if (brand === 'volkswagen' && model.startsWith('cc ')) return named('Volkswagen', 'CC')
  if (brand === 'луаз' && model.startsWith('969')) return named('LuAZ', '969', 'ЛуАЗ-969')
  if (brand === 'иж' && model.startsWith('412')) return named('Moskvich', '412', 'Москвич-412')
  if (brand === 'smart' && model === 'mc 01') return named('Smart', 'Fortwo')
  if (brand === 'chevrolet' && model === 'evanda') return named('Daewoo', 'Evanda')
  if (brand === 'renault' && model === 'megane scenic') return named('Renault', 'Scenic')
  if (brand === 'byd' && model === 'f-3') return named('BYD', 'F3')
  if (brand === 'smart' && model === 'cabrio') return named('Smart', 'Fortwo')
  // The Taliant is the Turkish-market Logan III; its own Commons files are PNG only. The M-NV is filed as "Ciimo M-NV".
  if (brand === 'renault' && model === 'taliant') return named('Dacia', 'Logan III')
  if (brand === 'honda' && model === 'm-nv') return named('Honda', 'Ciimo M-NV')
  if (brand === 'infiniti') {
    const family = /^(fx|ex|qx|jx|g|m)\s?\d{2}$/.exec(model)?.[1]
    if (family) return named('Infiniti', family.toUpperCase())
  }
  if (brand === 'volkswagen' && /^lt\s?\d{2}$/.test(model)) return named('Volkswagen', 'LT')
  if (brand === 'daewoo' || brand === 'fso') {
    if (zazFactoryFamily(model, true) === 'Sens') return ZAZ_FAMILY_SEARCH.Sens ?? null
    if (model.includes('nubira')) return ZAZ_FAMILY_SEARCH.Nubira ?? null
    if (model.includes('lanos')) return ZAZ_FAMILY_SEARCH.Lanos ?? null
  }
  if (brand === 'lexus') {
    const lexus = /^(rx|es|is|gs|nx|ls|lx|gx|ux)\s?\d{3}/.exec(model)?.[1]
    return lexus ? named('Lexus', lexus.toUpperCase()) : null
  }
  if (brand === 'kia' && model === 'magentis') return named('Kia', 'Optima', 'Kia Magentis')
  if (brand === 'mitsubishi' && model === 'l 200') return named('Mitsubishi', 'L200')
  if (brand === 'suzuki' && model.startsWith('new sx4')) return named('Suzuki', 'SX4')
  if (VAZ_BRANDS.has(brand)) return vazAlias(model)
  if (ZAZ_BRANDS.has(brand)) return zazAlias(model)
  if (brand === 'азлк' || brand === 'москвич')
    return model.startsWith('2141') ? named('Moskvich', '2141', 'Москвич-2141') : null
  if (brand === 'mercedes-benz') {
    // The registry types the Cyrillic "е" in "230 е" / "200 е".
    const m = model.replace(/е/g, 'e')
    if (/^(ml|gl)\s?\d{2,3}/.test(m)) return named('Mercedes-Benz', m.startsWith('ml') ? 'M-Class' : 'GL-Class')
    if (/^g\s?\d{2,3}/.test(m)) return named('Mercedes-Benz', 'G-Class')
    if (/^3\d{2}\s?cdi/.test(m)) return named('Mercedes-Benz', 'Sprinter')
    if (/^(vito )?1\d{2}\s?(cdi|d)$/.test(m)) return named('Mercedes-Benz', 'Vito')
    if (/^[23](08|10|11|12|14)\s?d(-.*)?$/.test(m) || /^3(08|10|11|12|14)$/.test(m)) return named('Mercedes-Benz', 'T1')
    // Medium vans 4xx / 6xx / 8xx ("412 d", "416 cdi", "609 d", "614 d"): the T2 / Vario family.
    if (/^[468]\d{2}\s?(d|cdi)$/.test(m)) return named('Mercedes-Benz', 'Vario')
    if (/^190(\s?[de])?$/.test(m)) return named('Mercedes-Benz', '190')
    // Pre-1995 numeric names (200, 230 e, 250 d): the W123/W124 era, which Commons files under the E-Class.
    if (/^2[0-9]{2}(\s?[de])?$/.test(m) || m === '320') return named('Mercedes-Benz', 'E-Class')
    const letter = MERCEDES_CLASS.exec(m)?.[1]
    return letter ? named('Mercedes-Benz', `${letter.toUpperCase()}-Class`) : null
  }
  if (brand === 'bmw') {
    // Motorcycles: the registry types "R 1200GS" / "R 1200 GS"; Wikipedia and Commons spell it "R1200GS".
    const moto = /^([rfgks])\s?(\d{3,4})\s?([a-z]{0,3})$/.exec(model)
    // The F 700/800 twins share one article, "BMW F series parallel-twin" (no per-model page for most of them).
    if (moto?.[1] === 'f' && (moto[2] === '700' || moto[2] === '800'))
      return named('BMW', 'F series', 'BMW F series parallel-twin')
    if (moto) return named('BMW', `${moto[1]!.toUpperCase()}${moto[2]}${moto[3]!.toUpperCase()}`)
    const series = BMW_SERIES.exec(model.replace(/е/g, 'e'))?.[1]
    return series ? named('BMW', `${series} Series`) : null
  }
  return null
}
