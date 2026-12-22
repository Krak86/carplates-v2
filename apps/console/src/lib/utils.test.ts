import { describe, expect, it } from 'vitest'

import { cn } from '@/lib/utils'

describe('cn', () => {
  it('joins class names and drops falsy ones', () => {
    expect(cn('p-2', false, undefined, 'text-sm')).toBe('p-2 text-sm')
  })

  it('lets the later Tailwind utility win', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
  })
})
