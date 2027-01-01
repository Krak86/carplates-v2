import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { parseProduct } from './ua-export-parse.js'

const fixture = readFileSync(join(import.meta.dirname, 'fixtures', 'ua-export-a079-14.html'), 'utf8')

const page = (table: string): string =>
  `<h1 class="product_title">А079.13 (пригород)</h1><div id="tab-description">${table}</div>`

describe('parseProduct', () => {
  it('reads the title, category breadcrumb and spec rows, dropping the repeated table', () => {
    expect(parseProduct(fixture)).toEqual({
      title: 'А079.14',
      categories: ['Автобусы', 'Эталон'],
      specs: [
        {
          section: 'ОБЩИЕ ДАННЫЕ',
          name: 'Габаритные размеры, мм: длина/ ширина/ высота',
          values: ['7150 / 2260 / 2888']
        },
        { section: 'ДВИГАТЕЛЬ', name: 'Модель, тип', values: ['дизельный, ТАТА 697 TC55L EURO 2'] },
        {
          section: 'ДВИГАТЕЛЬ',
          name: 'Трехрядное планирование салона: общая/ в т.ч. мест для сидения',
          values: ['40/ 19+1']
        }
      ]
    })
  })

  it('drops the numbering column and header rows of a "№ п/п" table', () => {
    const html = page(`<table>
      <tr><td>№<br>п/п</td><td>Характеристики</td><td>Показники</td></tr>
      <tr><td>1</td><td>2</td><td>3</td></tr>
      <tr><td>1</td><td>Тип кузова:</td><td>закритий</td></tr>
    </table>`)
    expect(parseProduct(html)?.specs).toEqual([{ section: null, name: 'Тип кузова', values: ['закритий'] }])
  })

  it('keeps every value column of a two-variant table', () => {
    const html = page('<table><tr><td>Масса, кг</td><td>5150</td><td>5540</td></tr></table>')
    expect(parseProduct(html)?.specs).toEqual([{ section: null, name: 'Масса, кг', values: ['5150', '5540'] }])
  })

  it('returns no specs for a description written without a table', () => {
    expect(parseProduct(page('<div>Тип кузова: закрытый</div>'))).toEqual({
      title: 'А079.13 (пригород)',
      categories: [],
      specs: []
    })
  })

  it('returns null for a page that is not a product', () => {
    expect(parseProduct('<h1>Техника</h1>')).toBeNull()
  })
})
