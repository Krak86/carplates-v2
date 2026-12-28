import { describe, expect, it } from 'vitest'

import { LIVE_CASES, judgeCalls } from './ai-chat-bakeoff-tools.js'
import type { LiveCase } from './ai-chat-bakeoff-tools.js'

const caseOf = (tool: string, match: (c: LiveCase) => boolean = () => true): LiveCase =>
  LIVE_CASES.find(c => c.tool === tool && match(c))!
const call = (name: string, args: unknown) => [{ name, args: JSON.stringify(args) }]

describe('judgeCalls', () => {
  it('accepts a plate in either alphabet and flags another one as altered', () => {
    const lookup = caseOf('lookup_plate')
    expect(judgeCalls(lookup, call('lookup_plate', { plate: 'аа 1234 вв' }))).toEqual({ verdict: 'ok', altered: false })
    expect(judgeCalls(lookup, call('lookup_plate', { plate: 'AA1234BC' }))).toEqual({
      verdict: 'wrong arguments',
      altered: true
    })
  })

  it('takes a region only as a part of the registry name', () => {
    const lviv = caseOf('stats_top', c => c.args.region === 'Львівська область')
    expect(judgeCalls(lviv, call('stats_top', { dimension: 'brand', region: 'Львівська' })).verdict).toBe('ok')
    expect(judgeCalls(lviv, call('stats_top', { dimension: 'brand', region: 'Lviv' })).verdict).toBe('wrong arguments')
  })

  it('compares the two cars in either order', () => {
    const compare = caseOf('compare_cars')
    const swapped = { a: compare.args.b, b: compare.args.a }
    expect(judgeCalls(compare, call('compare_cars', swapped)).verdict).toBe('ok')
  })

  it('rejects no call, a second call and broken JSON', () => {
    const lookup = caseOf('lookup_plate')
    const good = call('lookup_plate', lookup.args)
    expect(judgeCalls(lookup, []).verdict).toBe('no tool call')
    expect(judgeCalls(lookup, [...good, ...good]).verdict).toBe('more than one call')
    expect(judgeCalls(lookup, [{ name: 'lookup_plate', args: '{' }]).verdict).toBe('arguments are not valid')
  })
})
