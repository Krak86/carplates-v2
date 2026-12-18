import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { i18nReady } from '@/i18n'
import ExportMenuButton from '@/components/ExportMenuButton'
import { EXPORT_FORMAT_LABEL_KEYS } from '@/lib/export-report'

vi.mock(import('@/hooks/useOnlineStatus'), () => ({ useOnlineStatus: () => true }))

await i18nReady

function renderMenu(onPick = vi.fn().mockResolvedValue(true)) {
  render(
    <ExportMenuButton
      formats={['clipboard', 'txt', 'md']}
      formatLabelKey={EXPORT_FORMAT_LABEL_KEYS}
      label="Export"
      pending={false}
      onPick={onPick}
    />
  )
  return { button: screen.getByRole('button', { name: 'Export' }), onPick }
}

describe('ExportMenuButton keys', () => {
  it('ArrowDown on the button opens the menu and focus lands on the first item', () => {
    const { button } = renderMenu()
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    fireEvent.keyDown(button, { key: 'ArrowDown' })

    const items = screen.getAllByRole('menuitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveFocus()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button.getAttribute('aria-controls')).toBe(screen.getByRole('menu').id)
  })

  it('arrows wrap, Home and End jump', () => {
    const { button } = renderMenu()
    fireEvent.click(button)
    const menu = screen.getByRole('menu')
    const items = screen.getAllByRole('menuitem')

    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(items[1]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'End' })
    expect(items[2]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(items[0]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(items[2]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(items[0]).toHaveFocus()
  })

  it('Escape closes and returns focus to the button', () => {
    const { button } = renderMenu()
    fireEvent.click(button)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('Tab closes the menu and returns focus to the button', () => {
    const { button } = renderMenu()
    fireEvent.click(button)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('picking an item closes the menu, returns focus and reports the format', () => {
    const { button, onPick } = renderMenu()
    fireEvent.click(button)
    fireEvent.click(screen.getAllByRole('menuitem')[1] as HTMLElement)
    expect(onPick).toHaveBeenCalledWith('txt')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })
})
