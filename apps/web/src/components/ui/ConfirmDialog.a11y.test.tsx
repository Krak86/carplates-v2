import { render } from '@testing-library/react'
import { describe, it } from 'vitest'

import { i18nReady } from '@/i18n'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

describe('ConfirmDialog a11y', () => {
  it('has no axe violations', async () => {
    render(
      <ConfirmDialog
        title="Delete account"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => {}}
        onClose={() => {}}
      >
        <p>This cannot be undone.</p>
      </ConfirmDialog>
    )
    // The dialog renders in a portal on document.body, outside the render container.
    await expectNoA11yViolations(document.body)
  })
})
