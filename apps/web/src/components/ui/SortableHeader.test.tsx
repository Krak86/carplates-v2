import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import SortableHeader from '@/components/ui/SortableHeader'

describe('SortableHeader', () => {
  it('is a button in a th with aria-sort', () => {
    const onToggle = vi.fn()
    render(
      <table>
        <thead>
          <tr>
            <SortableHeader sorted="desc" onToggle={onToggle}>
              Region
            </SortableHeader>
          </tr>
        </thead>
      </table>
    )
    expect(screen.getByRole('columnheader', { name: /Region/ }).getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(screen.getByRole('button', { name: /Region/ }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})
