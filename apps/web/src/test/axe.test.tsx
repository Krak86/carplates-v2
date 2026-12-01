import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { expectNoA11yViolations } from '@/test/axe'

describe('axe helper (guards the guard)', () => {
  it('fails, naming the rule, on a button without an accessible name', async () => {
    const { container } = render(<button type="button" />)
    // Catch + assert on the message (not .rejects.toThrow): a failure then prints exactly what was thrown.
    const message = await expectNoA11yViolations(container).then(
      () => 'did not throw',
      (e: unknown) => (e instanceof Error ? e.message : String(e))
    )
    expect(message).toMatch(/button-name/)
  })

  it('passes a named button', async () => {
    const { container } = render(<button type="button">Save</button>)
    await expectNoA11yViolations(container)
  })
})
