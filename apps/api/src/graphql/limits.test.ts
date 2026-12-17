import { buildSchema as buildSdl, parse, validate } from 'graphql'
import { describe, expect, it } from 'vitest'

import { MAX_ALIASES, MAX_COST, MAX_DEPTH, analyzeQuery, queryLimitsRule } from './limits.js'
import { buildSchema } from './schema.js'
import type { SchemaDeps } from './schema.js'

const schema = buildSchema({} as SchemaDeps)
const stats = (q: string) => analyzeQuery(schema, parse(q))

describe('analyzeQuery', () => {
  it('measures depth: the root field is level 1', () => {
    expect(stats('{ makes { id } }').depth).toBe(2)
    expect(stats('{ makes { models { recalls { code } } } }').depth).toBe(4)
  })

  it('counts aliases, also inside fragments, and follows fragment spreads for depth', () => {
    const s = stats('{ a: makes { id } b: makes { ...F } } fragment F on Make { n: name models { x: id } }')
    expect(s.aliases).toBe(4)
    expect(s.depth).toBe(3)
  })

  it('multiplies list fields: nested lists blow up, a single make does not', () => {
    expect(stats('{ makes { models { recalls { code } } } }').cost).toBeGreaterThan(MAX_COST)
    expect(stats('{ make(id: "bmw") { models { recalls { code } } } }').cost).toBeLessThan(MAX_COST)
    expect(stats('{ makes { id name } }').cost).toBeLessThan(MAX_COST)
  })

  it('does not loop on a fragment cycle', () => {
    expect(() => stats('{ makes { ...A } } fragment A on Make { ...B } fragment B on Make { ...A id }')).not.toThrow()
  })

  it('ignores introspection fields', () => {
    expect(stats('{ __typename __schema { types { name } } }')).toEqual({ depth: 0, aliases: 0, cost: 0 })
  })

  it('exposes limits that match the plan (depth <= 8)', () => {
    expect(MAX_DEPTH).toBe(8)
    expect(MAX_ALIASES).toBeGreaterThan(0)
  })
})

describe('queryLimitsRule', () => {
  // The catalog schema nests only 4 levels, so depth is exercised on a self-referencing one.
  const recursive = buildSdl('type Query { node: Node } type Node { name: String child: Node }')
  const nested = (levels: number): string =>
    `{ node ${'{ child '.repeat(levels - 2)}{ name }${' }'.repeat(levels - 2)} }`
  const errors = (q: string) => validate(recursive, parse(q), [queryLimitsRule]).map(e => e.message)

  it('allows exactly MAX_DEPTH levels and refuses one more', () => {
    expect(errors(nested(MAX_DEPTH - 1))).toEqual([])
    expect(errors(nested(MAX_DEPTH))).toEqual([])
    expect(errors(nested(MAX_DEPTH + 1))[0]).toMatch(/too deep/)
  })
})
