import { Service, signal } from '@angular/core'

export type ToastKind = 'info' | 'error'
export type ToastMessage = { text: string; kind: ToastKind }

const TOAST_MS = 6000

/** One transient message, shown by the shell in a live region. A newer message replaces the older one. */
@Service()
export class Toast {
  readonly message = signal<ToastMessage | null>(null)
  private timer: ReturnType<typeof setTimeout> | undefined

  show(text: string, kind: ToastKind = 'info'): void {
    clearTimeout(this.timer)
    this.message.set({ text, kind })
    this.timer = setTimeout(() => {
      this.message.set(null)
    }, TOAST_MS)
  }

  dismiss(): void {
    clearTimeout(this.timer)
    this.message.set(null)
  }
}
