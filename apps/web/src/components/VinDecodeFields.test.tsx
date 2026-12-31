import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import VinDecodeFields from '@/components/VinDecodeFields'

describe('VinDecodeFields', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renders two rows with the same NHTSA name without a key warning', () => {
    const error = vi.spyOn(console, 'error')

    render(
      <VinDecodeFields
        results={[
          { variable: 'Other Engine Info', value: 'first' },
          { variable: 'Other Engine Info', value: 'second' }
        ]}
      />
    )

    expect(screen.getAllByText('Other Engine Info')).toHaveLength(2)
    expect(error).not.toHaveBeenCalled()
  })
})
