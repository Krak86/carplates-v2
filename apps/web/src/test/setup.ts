import '@testing-library/jest-dom/vitest'

// jsdom has no layout/media engine, so window.matchMedia is simply absent —
// stub it as "no preference matched" for code that checks prefers-reduced-motion etc.
window.matchMedia ??= (query: string): MediaQueryList =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  }) as MediaQueryList

// jsdom has HTMLDialogElement but no showModal()/close(): model the open attribute and the close event.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement): void {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement): void {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
}
