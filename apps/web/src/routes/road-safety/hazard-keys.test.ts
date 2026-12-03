import { describe, expect, it } from 'vitest'

import { makeDotsKeyboardReachable, stepIndex } from '@/routes/road-safety/hazard-keys'

describe('stepIndex', () => {
  it('moves and clamps at the ends', () => {
    expect(stepIndex('ArrowRight', 0, 3)).toBe(1)
    expect(stepIndex('ArrowDown', 2, 3)).toBe(2)
    expect(stepIndex('ArrowLeft', 0, 3)).toBe(0)
    expect(stepIndex('ArrowUp', 2, 3)).toBe(1)
    expect(stepIndex('Home', 2, 3)).toBe(0)
    expect(stepIndex('End', 0, 3)).toBe(2)
  })
  it('ignores other keys and empty rows', () => {
    expect(stepIndex('a', 0, 3)).toBeNull()
    expect(stepIndex('ArrowRight', 0, 0)).toBeNull()
  })
})

describe('makeDotsKeyboardReachable', () => {
  function setup() {
    const els = [0, 1, 2].map(() => document.createElementNS('http://www.w3.org/2000/svg', 'path'))
    const root = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    root.append(...els)
    document.body.append(root)
    const opened: number[] = []
    const focused: number[] = []
    makeDotsKeyboardReachable(
      els.map((el, i) => ({ el, label: `dot ${i}`, open: () => opened.push(i) })),
      i => focused.push(i)
    )
    return { els, opened, focused }
  }

  it('is one Tab stop with a name and role per dot', () => {
    const { els } = setup()
    expect(els.map(e => e.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    expect(els[1]?.getAttribute('role')).toBe('button')
    expect(els[1]?.getAttribute('aria-label')).toBe('dot 1')
  })

  it('arrows move the focus, Enter opens the popup', () => {
    const { els, opened, focused } = setup()
    els[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(document.activeElement).toBe(els[1])
    expect(focused).toEqual([1])
    expect(els.map(e => e.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
    els[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(opened).toEqual([1])
  })
})
