import { describe, it, expect } from 'vitest'

import { wikiSearchName } from './wikiAliases.js'

describe('wikiSearchName', () => {
  it('maps VAZ factory indexes to the base model', () => {
    expect(wikiSearchName('ваз', '21104')).toMatchObject({ brand: 'VAZ', model: '2110', leadQuery: 'ВАЗ-2110' })
    expect(wikiSearchName('ваз', '210700-20')?.model).toBe('2107')
    expect(wikiSearchName('ваз', '210994')?.model).toBe('2109')
    expect(wikiSearchName('богдан', '211040')?.model).toBe('2110')
  })

  it('maps Niva / Priora / Kalina to their marketing names', () => {
    expect(wikiSearchName('ваз', '21213')).toMatchObject({ brand: 'Lada', model: 'Niva' })
    expect(wikiSearchName('lada', '212140')?.model).toBe('Niva')
    expect(wikiSearchName('ваз', '217030')?.model).toBe('Priora')
    expect(wikiSearchName('ваз', '111830')?.model).toBe('Kalina')
  })

  it('maps KrAZ indexes to their article', () => {
    expect(wikiSearchName('краз', '63221')).toEqual({ brand: 'KrAZ', model: '6322', leadQuery: 'KrAZ-6322' })
    expect(wikiSearchName('краз', '65055')).toEqual({ brand: 'KrAZ', model: '65055', leadQuery: 'KrAZ-65055' })
    expect(wikiSearchName('краз', 'самоскид')).toBeNull()
  })

  it('maps ZAZ indexes', () => {
    expect(wikiSearchName('заз-daewoo', 't13110')?.model).toBe('Sens')
    expect(wikiSearchName('заз', '110307-42')?.model).toBe('Slavuta')
    expect(wikiSearchName('заз', '110206')?.model).toBe('Tavria')
    expect(wikiSearchName('заз', 'lanos')).toBeNull()
  })

  it('maps engine-code names to a class / series', () => {
    expect(wikiSearchName('mercedes-benz', 'e 270 cdi')?.model).toBe('E-Class')
    expect(wikiSearchName('mercedes-benz', 'b 250e')?.model).toBe('B-Class')
    expect(wikiSearchName('bmw', '116 i')?.model).toBe('1 Series')
    expect(wikiSearchName('bmw', 'x5')).toBeNull()
    expect(wikiSearchName('bmw', 'r 1200gs')).toMatchObject({ model: 'R1200GS', leadQuery: 'BMW R1200GS' })
    expect(wikiSearchName('bmw', 'r 1200 gs')?.model).toBe('R1200GS')
    expect(wikiSearchName('bmw', 'f 700gs')?.leadQuery).toBe('BMW F series parallel-twin')
    expect(wikiSearchName('bmw', 'f 800r')?.model).toBe('F series')
  })

  it('maps GAZ / UAZ / Geely / Mercedes vans and strips engine sizes', () => {
    expect(wikiSearchName('газ', '2705')?.model).toBe('Gazelle')
    expect(wikiSearchName('уаз', '3962')?.model).toBe('452')
    expect(wikiSearchName('geely mr-7151a', 'mr-7151a')).toMatchObject({ brand: 'Geely', model: 'MK' })
    expect(wikiSearchName('mercedes-benz ml 350', 'ml 350')?.model).toBe('M-Class')
    expect(wikiSearchName('mercedes-benz', '313 cdi')?.model).toBe('Sprinter')
    expect(wikiSearchName('toyota corolla 1.33l', 'corolla 1.33l')).toMatchObject({ brand: 'toyota', model: 'corolla' })
    expect(wikiSearchName('fiat', 'nuovo doblo 1.3')?.model).toBe('Doblo')
  })

  it('maps Soviet-era trucks and vans to their articles', () => {
    expect(wikiSearchName('газ', '5203')).toEqual({ brand: 'GAZ', model: '52', leadQuery: 'ГАЗ-52' })
    expect(wikiSearchName('газ 69', '69')?.leadQuery).toBe('ГАЗ-69')
    expect(wikiSearchName('газ', '5312')?.model).toBe('53')
    expect(wikiSearchName('газ', '6611')?.model).toBe('66')
    expect(wikiSearchName('газ', '33021')?.model).toBe('Gazelle')
    expect(wikiSearchName('газ', '330232-414')?.model).toBe('Gazelle')
    expect(wikiSearchName('газ', '31029')?.model).toBe('3110')
    expect(wikiSearchName('зил', '433362')?.leadQuery).toBe('ЗИЛ-4331')
    expect(wikiSearchName('зил', '130')?.leadQuery).toBe('ЗИЛ-130')
    expect(wikiSearchName('паз', '32054')?.leadQuery).toBe('ПАЗ-3205')
    expect(wikiSearchName('уаз', '3741')?.model).toBe('452')
    expect(wikiSearchName('уаз', '452д')?.model).toBe('452')
    expect(wikiSearchName('mercedes-benz', '412 d')?.model).toBe('Vario')
    expect(wikiSearchName('mercedes-benz', '609 d')?.model).toBe('Vario')
    expect(wikiSearchName('mercedes-benz', '312d-п18')?.model).toBe('T1')
    expect(wikiSearchName('mercedes-benz', '310')?.model).toBe('T1')
  })

  it('maps MAN truck codes to their family article', () => {
    expect(wikiSearchName('man', 'tgs 28.320')).toEqual({ brand: 'MAN', model: 'TGS', leadQuery: 'MAN TGS' })
    expect(wikiSearchName('man tgs 18.400', 'tgs 18.400')?.model).toBe('TGS')
    expect(wikiSearchName('man', 'tgx 18.440 bls')?.model).toBe('TGX')
    expect(wikiSearchName('man', 'tgl 8.180')?.model).toBe('TGL')
    expect(wikiSearchName('man', 'l 2000')?.model).toBe('L2000')
    expect(wikiSearchName('man', '8.163')?.model).toBe('L2000')
    expect(wikiSearchName('man', '19.403')?.model).toBe('F2000')
    expect(wikiSearchName('man', 'tge 3.140')?.model).toBe('tge')
  })

  it('drops a model repeated in the brand, and maps the not_found tail', () => {
    expect(wikiSearchName('seat leon', 'leon')).toMatchObject({ brand: 'seat', model: 'leon' })
    expect(wikiSearchName('daewoo sens t1311', 'sens t1311')?.model).toBe('Sens')
    expect(wikiSearchName('geely', 'fe-1')?.model).toBe('LC')
    expect(wikiSearchName('geely mk jl7152', 'mk jl7152')?.model).toBe('MK')
    expect(wikiSearchName('уаз', '31514')?.model).toBe('469')
    expect(wikiSearchName('газ', '32213')?.model).toBe('Gazelle')
    expect(wikiSearchName('ваз', '219010')?.model).toBe('Granta')
    expect(wikiSearchName('mercedes-benz', '230 е')?.model).toBe('E-Class')
    expect(wikiSearchName('mercedes-benz', 'vito 112cdi')?.model).toBe('Vito')
    expect(wikiSearchName('mercedes-benz', '208 d')?.model).toBe('T1')
    expect(wikiSearchName('mercedes-benz', 'g 55 amg')?.model).toBe('G-Class')
    expect(wikiSearchName('bmw', '330е')?.model).toBe('3 Series')
    expect(wikiSearchName('infiniti', 'qx56')?.model).toBe('QX')
    expect(wikiSearchName('geely fc mr-7180', 'fc mr-7180')?.model).toBe('FC')
    expect(wikiSearchName('geely', 'lc-1a')?.model).toBe('LC')
    expect(wikiSearchName('fiat nuovo doblo', 'nuovo doblo')?.model).toBe('Doblo')
    expect(wikiSearchName('fiat', 'doblo panorama')?.model).toBe('Doblo')
    expect(wikiSearchName('kia', 'sorento jc 5248')?.model).toBe('Sorento')
    expect(wikiSearchName('mitsubishi l 400', 'l 400')?.model).toBe('L400')
    expect(wikiSearchName('mitsubishi', 'speace star')?.model).toBe('Space Star')
    expect(wikiSearchName('mitsubishi', 'pajero wgn 3.2 did')?.model).toBe('Pajero')
    expect(wikiSearchName('peugeot', 'expert traveller')?.model).toBe('Expert')
    expect(wikiSearchName('peugeot 307 xs 2.0 e', '307 xs 2.0 e')?.model).toBe('307')
    expect(wikiSearchName('land rover', 'range rover')).toBeNull()
  })

  it('maps BAZ bus codes, as the registry spells them', () => {
    const a079 = { brand: 'BAZ', model: 'A079', leadQuery: 'БАЗ-А079' }
    expect(wikiSearchName('БАЗ', 'А079.14')).toEqual(a079)
    expect(wikiSearchName('БАЗ  А079.23', 'А079.23')).toEqual(a079)
    expect(wikiSearchName('баз  а079.20 эталон', 'а079.20 эталон')).toEqual(a079)
    expect(wikiSearchName('баз', 'а079.13ш')).toEqual(a079)
    expect(wikiSearchName('баз', 'а079')).toEqual(a079)
    expect(wikiSearchName('баз  a079.01-09', 'a079.01-09')).toEqual(a079)
    expect(wikiSearchName('баз  22154', '22154')?.leadQuery).toBe('БАЗ-2215')
    expect(wikiSearchName('баз', '2215 спг')?.model).toBe('2215')
    expect(wikiSearchName('баз', 'т713.13')).toBeNull()
    expect(wikiSearchName('баз', 'а081.10')).toBeNull()
  })

  it('maps Bogdan bus codes before the VAZ check, as the registry spells them', () => {
    const a092 = { brand: 'Bogdan', model: 'A092', leadQuery: 'Богдан А092' }
    expect(wikiSearchName('БОГДАН', 'А-09202')).toEqual(a092)
    expect(wikiSearchName('богдан  а-09201', 'а-09201')).toEqual(a092)
    expect(wikiSearchName('богдан', 'а-092')).toEqual(a092)
    expect(wikiSearchName('богдан', 'а-092s4')).toEqual(a092)
    expect(wikiSearchName('богдан', 'а-092н2')).toEqual(a092)
    expect(wikiSearchName('bogdan', 'a092')).toEqual(a092)
    expect(wikiSearchName('богдан  а-091', 'а-091')?.model).toBe('A091')
    expect(wikiSearchName('богдан', 'а-09302')?.model).toBe('A093')
    expect(wikiSearchName('богдан', 'а-069.21')).toBeNull()
    expect(wikiSearchName('богдан  211040', '211040')?.model).toBe('2110')
  })

  it('maps Ataman bus codes to their articles', () => {
    expect(wikiSearchName('ATAMAN', 'A-092H6')?.leadQuery).toBe('Ataman A092H6')
    expect(wikiSearchName('ataman  a-09216', 'a-09216')?.model).toBe('A092H6')
    expect(wikiSearchName('ataman', 'd-09216')?.model).toBe('A092H6')
    expect(wikiSearchName('ataman', 'a-09204')?.leadQuery).toBe('Ataman А092')
    expect(wikiSearchName('ataman', 'a092g9')?.model).toBe('A092')
    expect(wikiSearchName('ataman  a-093h6', 'a-093h6')?.leadQuery).toBe('Ataman А093')
    expect(wikiSearchName('ataman', 'd-093s2')).toBeNull()
  })

  it('maps the Ruta 25 van and the MAZ-4370 truck', () => {
    const ruta = { brand: 'Ruta', model: '25', leadQuery: 'Рута 25' }
    expect(wikiSearchName('РУТА', '25')).toEqual(ruta)
    expect(wikiSearchName('рута  25а нова', '25а нова')).toEqual(ruta)
    expect(wikiSearchName('рута', '25 пе')).toEqual(ruta)
    expect(wikiSearchName('рута', '20')).toBeNull()
    const maz = { brand: 'MAZ', model: '4370', leadQuery: 'МАЗ-4370' }
    expect(wikiSearchName('МАЗ  437041-262', '437041-262')).toEqual(maz)
    expect(wikiSearchName('маз', '437040-062')).toEqual(maz)
    expect(wikiSearchName('маз', '437141-272')).toBeNull()
    expect(wikiSearchName('маз', '5551')).toBeNull()
  })

  it('leaves searchable models alone', () => {
    expect(wikiSearchName('toyota', 'camry')).toBeNull()
    expect(wikiSearchName('ваз', 'granta')).toBeNull()
  })
})
