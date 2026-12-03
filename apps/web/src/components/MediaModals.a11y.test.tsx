import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import CrashVideoModal from '@/components/CrashVideoModal'
import YouTubeModal from '@/components/YouTubeModal'
import { i18nReady } from '@/i18n'
import ExternalGameModal from '@/routes/play/ExternalGameModal'
import ShowroomOemModal from '@/routes/showroom/ShowroomOemModal'
import ShowroomTuningModal from '@/routes/showroom/ShowroomTuningModal'
import { expectNoA11yViolations } from '@/test/axe'

await i18nReady

// Step 4/11 (docs/accessibility-plan.md): the media and link-out dialogs are the shared native `<dialog>` (name, focus trap,
// Escape, focus return), not a bare `role="dialog"` div. The real trap and focus return are browser behaviour (dialog-focus.spec.ts).
describe('media dialogs', () => {
  const onClose = vi.fn()

  it.each([
    [
      'CrashVideoModal',
      <CrashVideoModal
        key="a"
        nhtsaVideoUrl="https://example.org/a.wmv"
        description="2015 Ford Focus"
        onClose={onClose}
      />
    ],
    ['YouTubeModal', <YouTubeModal key="b" youtubeId="abc123" description="Euro NCAP Focus" onClose={onClose} />],
    ['ShowroomOemModal', <ShowroomOemModal key="c" label="Kia Ceed" links={[]} onClose={onClose} />],
    ['ShowroomTuningModal', <ShowroomTuningModal key="d" label="Kia Ceed" pages={[]} onClose={onClose} />],
    [
      'ExternalGameModal',
      <ExternalGameModal
        key="e"
        game={{ id: 'wipeout', url: 'https://phoboslab.org/wipegame/', emoji: '🚀', hue: 210, embed: true }}
        onClose={onClose}
      />
    ]
  ])(
    '%s is a named native dialog with a dismiss button',
    async (_name, element) => {
      render(<MemoryRouter>{element}</MemoryRouter>)
      const dialog = screen.getByRole('dialog', { hidden: true })
      expect(dialog.tagName).toBe('DIALOG')
      expect(dialog.getAttribute('aria-label')?.length).toBeGreaterThan(0)
      expect(dialog.querySelector('[data-modal-close]')).not.toBeNull()
      // jsdom cannot message into an iframe (axe hangs); every iframe title is enforced by the jsx-a11y lint rule
      for (const frame of document.querySelectorAll('iframe')) frame.remove()
      await expectNoA11yViolations(document.body)
    },
    30_000
  )
})
