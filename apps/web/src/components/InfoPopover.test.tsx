import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import InfoPopover from '@/components/InfoPopover'

await i18nReady

function renderPopover(): HTMLElement {
  render(
    <InfoPopover label="About thing" title="Thing">
      <p>Body text</p>
    </InfoPopover>
  )
  return screen.getByRole('button', { name: 'About thing' })
}

describe('InfoPopover keys', () => {
  afterEach(() => vi.useRealTimers())

  it('click pins it open, links the panel with aria-controls, Escape closes', () => {
    const button = renderPopover()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')

    fireEvent.click(button)
    const panel = screen.getByRole('tooltip').parentElement as HTMLElement
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', panel.id)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('keyboard focus alone does not open the panel', () => {
    const button = renderPopover()
    fireEvent.focus(button)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('Escape also closes a panel opened only by hover (WCAG 1.4.13)', () => {
    vi.useFakeTimers()
    const button = renderPopover()
    fireEvent.mouseEnter(button)
    act(() => vi.advanceTimersByTime(450))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('other keys leave it open, and the close button dismisses it', () => {
    const button = renderPopover()
    fireEvent.click(button)
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('hover opens after a delay', () => {
    vi.useFakeTimers()
    const button = renderPopover()
    fireEvent.mouseEnter(button)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(450))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
  })
})
