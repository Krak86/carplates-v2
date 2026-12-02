import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import Modal from '@/components/ui/Modal'
import { expectNoA11yViolations } from '@/test/axe'

const cancel = (el: HTMLElement): void => {
  fireEvent(el, new Event('cancel', { cancelable: true }))
}

describe('Modal', () => {
  it('opens as a modal dialog named by its heading', async () => {
    render(
      <Modal labelledBy="t" onClose={() => {}}>
        <div>
          <h2 id="t">Title</h2>
          <button type="button">Ok</button>
        </div>
      </Modal>
    )
    const dialog = screen.getByRole('dialog', { name: 'Title' })
    expect(dialog).toHaveAttribute('open')
    await expectNoA11yViolations(document.body)
  })

  it('focuses the [data-autofocus] element once open', () => {
    render(
      <Modal label="x" onClose={() => {}}>
        <button type="button">First</button>
        <button type="button" data-autofocus>
          Second
        </button>
      </Modal>
    )
    expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus()
  })

  it('closes on Escape (cancel) and keeps React in control of the native close', () => {
    const onClose = vi.fn()
    render(
      <Modal label="x" onClose={onClose}>
        <p>body</p>
      </Modal>
    )
    const dialog = screen.getByRole('dialog')
    const event = new Event('cancel', { cancelable: true })
    fireEvent(dialog, event)
    expect(event.defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on a backdrop press-and-click, not on a click inside the panel', () => {
    const onClose = vi.fn()
    render(
      <Modal label="x" onClose={onClose}>
        <p>panel</p>
      </Modal>
    )
    const dialog = screen.getByRole('dialog')
    fireEvent.pointerDown(screen.getByText('panel'))
    fireEvent.click(screen.getByText('panel'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(dialog)
    fireEvent.click(dialog)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('ignores Escape and the backdrop while not dismissible', () => {
    const onClose = vi.fn()
    render(
      <Modal label="x" dismissible={false} onClose={onClose}>
        <p>panel</p>
      </Modal>
    )
    const dialog = screen.getByRole('dialog')
    cancel(dialog)
    fireEvent.pointerDown(dialog)
    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes the native dialog on unmount (returns focus to the trigger)', () => {
    const { unmount } = render(
      <Modal label="x" onClose={() => {}}>
        <p>body</p>
      </Modal>
    )
    const dialog = screen.getByRole('dialog')
    const closed = vi.fn()
    dialog.addEventListener('close', closed)
    unmount()
    expect(closed).toHaveBeenCalledTimes(1)
  })
})
