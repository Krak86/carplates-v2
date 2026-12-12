import { render, screen, act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import PhotoProgressList from './PhotoProgressList'
import { initialPhotoProgress, photoProgressReducer } from './photo-progress'
import type { PhotoProgress, PhotoProgressEvent } from './photo-progress'
import { i18nReady } from '@/i18n'
import { expectNoA11yViolations } from '@/test/axe'

const at = (...events: PhotoProgressEvent[]): PhotoProgress => events.reduce(photoProgressReducer, initialPhotoProgress)

await i18nReady

afterEach(() => {
  vi.useRealTimers()
})

describe('PhotoProgressList', () => {
  it('lists the steps with the upload bar and no axe violations', async () => {
    const p = at({ type: 'start' }, { type: 'step', step: 'upload' }, { type: 'upload', pct: 40 })
    const { container } = render(<PhotoProgressList progress={p} slow={false} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByRole('status')).toHaveTextContent(/.+/)
    await expectNoA11yViolations(container)
  })

  it('lingers about a second after success, then disappears', () => {
    vi.useFakeTimers()
    const p = at({ type: 'start' }, { type: 'done' })
    const { container } = render(<PhotoProgressList progress={p} slow={false} />)
    expect(container).not.toBeEmptyDOMElement()
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(container).toBeEmptyDOMElement()
  })

  it('shows nothing after an error', () => {
    const { container } = render(<PhotoProgressList progress={at({ type: 'start' }, { type: 'error' })} slow={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})
