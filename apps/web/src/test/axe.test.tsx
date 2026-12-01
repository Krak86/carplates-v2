import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { expectNoA11yViolations } from '@/test/axe'

describe('axe helper (guards the guard)', () => {
  it('fails, naming the rule, on a button without an accessible name', async () => {
    const { container } = render(<button type="button" />)
    await expect(expectNoA11yViolations(container)).rejects.toThrow(/button-name/)
  })

  it('passes a named button', async () => {
    const { container } = render(<button type="button">Save</button>)
    await expectNoA11yViolations(container)
  })
})
