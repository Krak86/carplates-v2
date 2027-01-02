import { describe, it, expect } from 'vitest'

import { extractVins, vinCheckDigitOk, type Box } from './vin-read.js'

describe('vinCheckDigitOk', () => {
  it('accepts the canonical FMVSS example', () => {
    expect(vinCheckDigitOk('1M8GDM9AXKP042788')).toBe(true)
  })
  it('rejects a wrong check digit', () => {
    expect(vinCheckDigitOk('1M8GDM9A1KP042788')).toBe(false)
  })
})

describe('extractVins', () => {
  it('finds a VIN inside noisy text and fixes O/I confusions', () => {
    const [top] = extractVins([{ text: 'VIN: 1M8GDM9AXKPO42788', score: 0.9 }])
    expect(top?.vin).toBe('1M8GDM9AXKP042788')
    expect(top?.checkDigitOk).toBe(true)
  })
  it('skips a brand logo read as leading characters ("K1" for the KIA oval)', () => {
    const [top] = extractVins([{ text: 'K1U5YHN512BDL007162', score: 0.9 }])
    expect(top?.vin).toBe('U5YHN512BDL007162')
  })
  it('joins a VIN wrapped over two lines', () => {
    const reads = extractVins([
      { text: '1M8GDM9A', score: 0.95 },
      { text: 'XKP042788', score: 0.8 }
    ])
    expect(reads[0]?.vin).toBe('1M8GDM9AXKP042788')
    expect(reads[0]?.score).toBe(0.8)
  })
  it('ranks a passing check digit above a more confident failing read', () => {
    const reads = extractVins([
      { text: '1M8GDM9A1KP042788', score: 0.99 },
      { text: '1M8GDM9AXKP042788', score: 0.5 }
    ])
    expect(reads[0]?.vin).toBe('1M8GDM9AXKP042788')
  })
  it('prefers a line that is exactly a VIN over junk windows that pass the check digit', () => {
    // Real registration-certificate OCR: the true (EU-market, check-digit-failing) VIN sits next to long labels.
    const reads = extractVins([
      { text: 'U5YHN512BDL007162', score: 0.99 },
      { text: 'TpaHCnopTHOrO 3aCo6y', score: 0.79 },
      { text: 'Vehicleidentification number', score: 0.94 },
      { text: 'Chassis number(body,frame)', score: 0.96 },
      { text: 'OBHa MaCa,Kr 1880 1273 1591 105', score: 0.8 }
    ])
    expect(vinCheckDigitOk('U5YHN512BDL007162')).toBe(false)
    expect(reads[0]?.vin).toBe('U5YHN512BDL007162')
  })
  it('ignores badge/slogan text that merely fits the VIN alphabet', () => {
    const reads = extractVins([
      { text: 'MINI COOPER CLUBMAN', score: 0.97 },
      { text: '7OJX1735PSISINGLE', score: 0.9 },
      { text: 'V.I.N WMWLN5105J2H03769', score: 0.95 }
    ])
    expect(reads[0]?.vin).toBe('WMWLN5105J2H03769')
    expect(reads.map(r => r.vin)).not.toContain('M1N1C00PERCLUBMAN')
  })
  it('does not turn a stock-photo watermark into a VIN', () => {
    // Real OCR of a Nissan chassis plate photo; the true read has one wrong letter, the watermark must still lose.
    const reads = extractVins([
      { text: 'PN8ERAC24TCA14792', score: 0.98 },
      { text: 'QR20 700728A', score: 0.94 },
      { text: 'COLOR,GUARNICION', score: 0.95 },
      { text: 'IMAGEID:2701628693', score: 0.99 }
    ])
    expect(reads.map(r => r.vin)).toEqual(['PN8ERAC24TCA14792'])
  })
  it('reports where each VIN sits, slicing a longer line down to the VIN word', () => {
    const box = { x: 0.1, y: 0.5, w: 0.8, h: 0.05 }
    const [read] = extractVins([{ text: 'VIN WMWLN5105J2H03769', score: 0.9, box }])
    expect(read?.vin).toBe('WMWLN5105J2H03769')
    // "VIN " is 4 of 21 characters, so the VIN starts 4/21 into the line and spans 17/21 of it.
    expect(read?.box?.x).toBeCloseTo(0.1 + (0.8 * 4) / 21)
    expect(read?.box?.w).toBeCloseTo((0.8 * 17) / 21)
  })
  it('unions the boxes of a VIN wrapped over two lines', () => {
    const [read] = extractVins([
      { text: '1M8GDM9A', score: 0.9, box: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 } },
      { text: 'XKP042788', score: 0.9, box: { x: 0.1, y: 0.2, w: 0.3, h: 0.05 } }
    ])
    expect(read?.box?.x).toBeCloseTo(0.1)
    expect(read?.box?.y).toBeCloseTo(0.1)
    expect(read?.box?.w).toBeCloseTo(0.3)
    expect(read?.box?.h).toBeCloseTo(0.15)
  })
  it('drops the asterisks stamped around a VIN (read as X) instead of the whole line', () => {
    // Real OCR of a stamped door-sill VIN: *KLATF08Y1VB363636* came back as XKLATF08Y1VB363636X.
    expect(extractVins([{ text: 'XKLATF08Y1VB363636X', score: 0.96 }])[0]?.vin).toBe('KLATF08Y1VB363636')
  })
  it('does not join an approval number onto a partial VIN read', () => {
    const reads = extractVins([
      { text: 'e9·92/61.0065.00', score: 0.87 },
      { text: 'BLCX11000237', score: 0.97 }
    ])
    expect(reads).toEqual([])
  })
  it('replaces a read with its look-alike fix when that turns an unknown prefix into a known one', () => {
    // Real OCR of an embossed Ford Thailand plate: "MNC…" read as "NNC…".
    const reads = extractVins([{ text: 'NNCLSFE405W491230', score: 0.98 }]).map(r => r.vin)
    expect(reads).toEqual(['MNCLSFE405W491230'])
  })
  it('leaves a read with a known prefix alone', () => {
    expect(extractVins([{ text: 'MNCLSFE405W491230', score: 0.98 }]).map(r => r.vin)).toEqual(['MNCLSFE405W491230'])
  })
  it('lists a VIN once even when its label shares the line (no shifted-window copies)', () => {
    const reads = extractVins([{ text: 'V.I.N. 3KPFT4DE1TE349095', score: 0.97 }])
    expect(reads.map(r => r.vin)).toEqual(['3KPFT4DE1TE349095'])
  })
  it('keeps two genuinely different VINs', () => {
    const reads = extractVins([
      { text: '3KPFT4DE1TE349095', score: 0.97 },
      { text: 'WMWLN5105J2H03769', score: 0.97 }
    ])
    expect(reads).toHaveLength(2)
  })
  it('does not glue a full VIN line to the next line', () => {
    const vins = extractVins([
      { text: 'U5YHN512BDL007162', score: 0.99 },
      { text: 'Vehicleidentification number', score: 0.94 }
    ]).map(r => r.vin)
    expect(vins).toEqual(['U5YHN512BDL007162'])
  })
  it('returns nothing without a 17-char run', () => {
    expect(extractVins([{ text: 'MADE IN GERMANY', score: 0.9 }])).toEqual([])
  })
})

// Gaps found by mutation testing (`pnpm test:mutation`).
const VIN = '1M8GDM9AXKP042788'
const vinsOf = (...texts: string[]): string[] => extractVins(texts.map(text => ({ text, score: 0.9 }))).map(r => r.vin)

describe('vinCheckDigitOk edges', () => {
  it('accepts a numeric check digit', () => {
    expect(vinCheckDigitOk('11111111111111111')).toBe(true)
  })
  it('rejects letters that are not in the VIN alphabet', () => {
    expect(vinCheckDigitOk('IIIIIIIIIIIIIIIII')).toBe(false)
  })
})

describe('which text counts as a VIN', () => {
  it.each(['WVWZZZ1K8AW1AABCD', '1M8GDM9A2KP042ABC'])(
    'accepts a whole line ending in letters when the check digit vouches for it: %s',
    vin => {
      expect(vinsOf(vin)).toEqual([vin])
    }
  )

  it.each([
    ['two digits only', 'WVWZZZ1K8AWAAABCD'],
    ['a wrong check digit', 'WVWZZZ1K1AW1AABCD'],
    ['a wrong check digit and digits only in the middle', 'WVWZZZ1K0AW1234CD'],
    ['a wrong check digit and a single last digit', 'WVWZZZ1K1AW1AABC1'],
    ['letters at the end, glued into a longer word', 'AB1M8GDM9A2KP042ABC']
  ])('rejects %s', (_, text) => {
    expect(vinsOf(text)).toEqual([])
  })
})

describe('label lines are not glued into a VIN', () => {
  it('skips a line with a long word', () => {
    expect(vinsOf('NISSAN 1M8GDM9AXK P042788')).toEqual([])
  })

  it.each(['VINN 1M8GDM9A XKP042788', '1M8GDM9AX K P042788', '1M8GDM9AX KP042788 1ABCDE', '1M8GDM9AX KP042788 ABCDE1'])(
    'still reads "%s"',
    text => {
      expect(vinsOf(text)).toContain(VIN)
    }
  )
})

describe('a VIN wrapped over two lines', () => {
  const join = (top: Box | undefined, bottom: Box | undefined, first = '1M8GDM9A', second = 'XKP042788') =>
    extractVins([
      { text: first, score: 0.9, box: top },
      { text: second, score: 0.9, box: bottom }
    ])
  const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
  const TOP = box(0.25, 0.125, 0.25, 0.125)

  it.each([
    ['directly below', TOP, box(0.25, 0.25, 0.25, 0.125)],
    ['starting at half the height of the first', TOP, box(0.25, 0.1875, 0.25, 0.125)],
    ['a gap of exactly two line heights', TOP, box(0.25, 0.5, 0.25, 0.125)],
    ['a gap measured against the taller line', TOP, box(0.25, 0.4375, 0.25, 0.0625)]
  ])('joins: %s', (_, top, bottom) => {
    expect(join(top, bottom).map(r => r.vin)).toEqual([VIN])
  })

  it.each([
    ['beside it to the right', box(0.75, 0.25, 0.125, 0.125)],
    ['beside it to the left', box(0, 0.25, 0.125, 0.125)],
    ['only touching at a corner', box(0.5, 0.25, 0.25, 0.125)],
    ['on the same row', box(0.25, 0.125, 0.25, 0.125)],
    ['too far below', box(0.25, 0.75, 0.25, 0.125)]
  ])('does not join a line %s', (_, bottom) => {
    expect(join(TOP, bottom)).toEqual([])
  })

  it('needs six characters in each half', () => {
    expect(join(undefined, undefined, '1M8GD', 'M9AXKP042788')).toEqual([])
    expect(join(undefined, undefined, '1M8GDM9AXKP0', '42788')).toEqual([])
    expect(join(undefined, undefined, '1M8GDM', '9AXKP042788')).toHaveLength(1)
    expect(join(undefined, undefined, '1M8GDM9AXKP', '042788')).toHaveLength(1)
  })

  it('keeps the one box it has', () => {
    expect(join(TOP, undefined)[0]?.box).toEqual(TOP)
    expect(join(undefined, TOP)[0]?.box).toEqual(TOP)
  })

  it('covers both boxes when the lower one starts further left and ends higher', () => {
    const [read] = join(box(0.375, 0.125, 0.5, 0.25), box(0.125, 0.25, 0.375, 0.0625))
    expect(read?.box).toEqual({ x: 0.125, y: 0.125, w: 0.75, h: 0.25 })
  })
})

describe('the box of a VIN inside a longer line', () => {
  const line = `${VIN} KIA`

  it('is sliced when the VIN starts the line', () => {
    const [read] = extractVins([{ text: line, score: 0.9, box: { x: 0, y: 0, w: 1, h: 0.125 } }])
    expect(read?.box?.w).toBeCloseTo(17 / 21)
  })

  it('is sliced for a square box, and kept whole for a vertical one', () => {
    const square = { x: 0, y: 0, w: 0.5, h: 0.5 }
    const vertical = { x: 0, y: 0, w: 0.125, h: 0.5 }
    expect(extractVins([{ text: line, score: 0.9, box: square }])[0]?.box?.w).toBeCloseTo((0.5 * 17) / 21)
    expect(extractVins([{ text: line, score: 0.9, box: vertical }])[0]?.box).toEqual(vertical)
  })
})

describe('the same VIN read twice', () => {
  const left = { x: 0, y: 0, w: 0.5, h: 0.125 }
  const right = { x: 0.5, y: 0.5, w: 0.5, h: 0.125 }

  it.each([
    [0.5, 0.9],
    [0.9, 0.5]
  ])('keeps the higher score (%s then %s)', (first, second) => {
    const reads = extractVins([
      { text: VIN, score: first },
      { text: VIN, score: second }
    ])
    expect(reads.map(r => r.score)).toEqual([0.9])
  })

  it('keeps the first place on an equal score', () => {
    const reads = extractVins([
      { text: VIN, score: 0.9, box: left },
      { text: VIN, score: 0.9, box: right }
    ])
    expect(reads[0]?.box).toEqual(left)
  })

  it.each([
    ['exact line last', [`AB${VIN}`, VIN]],
    ['exact line first', [VIN, `AB${VIN}`]]
  ])('trusts the exact line over a window, even at a lower score: %s', (_, texts) => {
    const reads = extractVins(texts.map(text => ({ text, score: text === VIN ? 0.5 : 0.99 })))
    expect(reads.find(r => r.vin === VIN)?.score).toBe(0.5)
  })

  it('ranks the more confident of two otherwise equal VINs first', () => {
    const reads = extractVins([
      { text: '3KPFT4DE1TE349095', score: 0.5 },
      { text: 'WMWLN5105J2H03769', score: 0.9 }
    ])
    expect(reads.map(r => r.score)).toEqual([0.9, 0.5])
  })
})

describe('look-alike letters in the maker prefix', () => {
  // [read, what it should become]: the read prefix is unknown, one swap away from a known one.
  it.each([
    ['J0ALSFE405W491230', 'JDALSFE405W491230'],
    ['JM2LSFE405W491230', 'JMZLSFE405W491230'],
    ['J5ALSFE405W491230', 'JSALSFE405W491230'],
    ['JH6LSFE405W491230', 'JHGLSFE405W491230'],
    ['JM8LSFE405W491230', 'JMBLSFE405W491230'],
    ['JMKLSFE405W491230', 'JNKLSFE405W491230'],
    ['JHNLSFE405W491230', 'JHMLSFE405W491230'],
    ['JNBLSFE405W491230', 'JN8LSFE405W491230'],
    ['USYLSFE405W491230', 'U5YLSFE405W491230'],
    ['JFZLSFE405W491230', 'JF2LSFE405W491230'],
    ['JTGLSFE405W491230', 'JT6LSFE405W491230'],
    ['LCDLSFE405W491230', 'LC0LSFE405W491230'],
    ['AAULSFE405W491230', 'AAVLSFE405W491230'],
    ['TRVLSFE405W491230', 'TRULSFE405W491230']
  ])('reads %s as %s', (read, vin) => {
    expect(vinsOf(read)).toContain(vin)
    expect(vinsOf(read)).not.toContain(read)
  })
})
