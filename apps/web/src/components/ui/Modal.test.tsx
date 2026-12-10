import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Modal from '@/components/ui/Modal'
import { expectNoA11yViolations } from '@/test/axe'

const cancel = (el: HTMLElement): void => {
  fireEvent(el, new Event('cancel', { cancelable: true }))
}

/** jsdom loads no CSS: report a running transition on the panel so the exit path waits for it. */
const withTransition = (): void => {
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const style = real(el, pseudo)
    return new Proxy(style, { get: (t, p) => (p === 'transitionDuration' ? '0.18s' : Reflect.get(t, p)) })
  })
}

describe('Modal', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('stays open when beforeClose vetoes a close', () => {
    const onClose = vi.fn()
    render(
      <Modal labelledBy="t" onClose={onClose} beforeClose={() => false}>
        <div>
          <h2 id="t">Title</h2>
        </div>
      </Modal>
    )
    cancel(screen.getByRole('dialog'))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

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

  it('ignores the Escape that leaves fullscreen, then closes on the next one', () => {
    const onClose = vi.fn()
    render(
      <Modal label="x" onClose={onClose}>
        <p>body</p>
      </Modal>
    )
    const dialog = screen.getByRole('dialog')
    vi.useFakeTimers()
    try {
      fireEvent(document, new Event('fullscreenchange'))
      cancel(dialog)
      expect(onClose).not.toHaveBeenCalled()
      vi.advanceTimersByTime(400)
      cancel(dialog)
      expect(onClose).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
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

  describe('exit animation', () => {
    const setup = (onClose: () => void) => {
      withTransition()
      render(
        <Modal label="x" onClose={onClose}>
          <div>
            <button type="button" data-modal-close>
              Close
            </button>
          </div>
        </Modal>
      )
      return screen.getByRole('dialog')
    }

    it('marks the dialog closing and calls onClose after transitionend', () => {
      const onClose = vi.fn()
      const dialog = setup(onClose)
      cancel(dialog)
      expect(dialog).toHaveAttribute('data-closing')
      expect(dialog).toHaveAttribute('open')
      expect(onClose).not.toHaveBeenCalled()
      fireEvent(dialog.firstElementChild as Element, new Event('transitionend', { bubbles: true }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('falls back to a timeout when transitionend never fires, and closes once', () => {
      vi.useFakeTimers()
      const onClose = vi.fn()
      const dialog = setup(onClose)
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      cancel(dialog)
      expect(onClose).not.toHaveBeenCalled()
      vi.advanceTimersByTime(500)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('does not close from a dismiss button while the exit is pending twice', () => {
      const onClose = vi.fn()
      const dialog = setup(onClose)
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      fireEvent(dialog.firstElementChild as Element, new Event('transitionend', { bubbles: true }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('does not start an exit while not dismissible', () => {
      withTransition()
      const onClose = vi.fn()
      render(
        <Modal label="x" dismissible={false} onClose={onClose}>
          <p>panel</p>
        </Modal>
      )
      const dialog = screen.getByRole('dialog')
      cancel(dialog)
      expect(dialog).not.toHaveAttribute('data-closing')
    })
  })
})
