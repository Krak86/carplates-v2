import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import LayersButton from '@/components/LayersButton'

vi.mock(import('@/hooks/useOnlineStatus'), () => ({ useOnlineStatus: () => true }))
vi.mock(import('@/components/LayersPanel'), () => ({ default: () => <p>layers-panel</p> }))

await i18nReady

describe('LayersButton keys', () => {
  it('toggles aria-expanded and aria-controls, Escape closes and returns focus to the button', async () => {
    render(<LayersButton />)
    const button = screen.getByRole('button', { name: 'Background layers' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')

    fireEvent.click(button)
    expect(await screen.findByText('layers-panel')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const panelId = button.getAttribute('aria-controls') as string
    expect(document.getElementById(panelId)).toContainElement(screen.getByText('layers-panel'))

    screen.getByText('layers-panel').focus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByText('layers-panel')).not.toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('a press outside closes it', async () => {
    render(<LayersButton />)
    fireEvent.click(screen.getByRole('button', { name: 'Background layers' }))
    await screen.findByText('layers-panel')
    fireEvent.pointerDown(document.body)
    expect(screen.queryByText('layers-panel')).not.toBeInTheDocument()
  })
})
