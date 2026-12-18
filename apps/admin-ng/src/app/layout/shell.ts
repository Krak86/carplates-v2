import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router'
import { Auth } from '../core/auth'
import { Toast } from '../core/toast'
import { SIGN_IN_URL } from '../core/urls'

@Component({
  selector: 'adm-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.loading()) {
      <p class="mx-auto mt-16 max-w-lg p-8" role="status">Loading...</p>
    } @else if (auth.failed()) {
      <p class="mx-auto mt-16 max-w-lg p-8 text-danger" role="alert">Could not reach the API. Reload to retry.</p>
    } @else if (!auth.isAdmin()) {
      <main class="mx-auto mt-16 max-w-lg p-8">
        <h1>carsua admin</h1>
        <p class="mb-3">This area is for administrators.</p>
        <a [href]="signInUrl">Sign in on carsua.app</a>
      </main>
    } @else {
      <div class="grid min-h-screen grid-cols-[14rem_1fr]">
        <nav class="flex flex-col gap-2 border-r border-border bg-surface p-4" aria-label="Admin">
          <strong class="mb-2">carsua admin</strong>
          <a
            routerLink="data-status"
            routerLinkActive="bg-border/60 font-semibold"
            class="rounded-md px-2.5 py-1.5 text-fg no-underline hover:bg-border/40 hover:no-underline"
            >Data status</a
          >
          <a
            routerLink="ingest-runs"
            routerLinkActive="bg-border/60 font-semibold"
            class="rounded-md px-2.5 py-1.5 text-fg no-underline hover:bg-border/40 hover:no-underline"
            >Ingest runs</a
          >
          <a
            routerLink="refresh"
            routerLinkActive="bg-border/60 font-semibold"
            class="rounded-md px-2.5 py-1.5 text-fg no-underline hover:bg-border/40 hover:no-underline"
            >Run refresh</a
          >
        </nav>
        <div>
          <header class="flex justify-end border-b border-border px-6 py-3 text-sm text-muted">
            <span>{{ auth.user()?.name ?? auth.user()?.email }}</span>
          </header>
          <main class="p-6"><router-outlet /></main>
        </div>
      </div>
      <div
        class="empty:hidden fixed right-4 bottom-4 flex items-center gap-3 rounded-lg border border-border bg-bg px-4 py-2 shadow-lg"
        role="status"
        aria-live="polite"
      >
        @if (toast.message(); as m) {
          <span [class.bad]="m.kind === 'error'">{{ m.text }}</span>
          <button type="button" class="btn-quiet" aria-label="Dismiss" (click)="toast.dismiss()">x</button>
        }
      </div>
    }
  `
})
export class Shell {
  protected readonly auth = inject(Auth)
  protected readonly toast = inject(Toast)
  protected readonly signInUrl = SIGN_IN_URL
}
