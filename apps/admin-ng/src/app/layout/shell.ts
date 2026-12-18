import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router'
import { Auth } from '../core/auth'
import { SIGN_IN_URL } from '../core/urls'

@Component({
  selector: 'adm-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.loading()) {
      <p class="status" role="status">Loading...</p>
    } @else if (auth.failed()) {
      <p class="status" role="alert">Could not reach the API. Reload to retry.</p>
    } @else if (!auth.isAdmin()) {
      <main class="status">
        <h1>carsua admin</h1>
        <p>This area is for administrators.</p>
        <a [href]="signInUrl">Sign in on carsua.app</a>
      </main>
    } @else {
      <div class="layout">
        <nav class="sidebar" aria-label="Admin">
          <strong>carsua admin</strong>
          <a routerLink="data-status" routerLinkActive="active">Data status</a>
          <a routerLink="ingest-runs" routerLinkActive="active">Ingest runs</a>
        </nav>
        <div class="content">
          <header>
            <span>{{ auth.user()?.name ?? auth.user()?.email }}</span>
          </header>
          <main><router-outlet /></main>
        </div>
      </div>
    }
  `,
  styles: `
    .status { padding: 2rem; max-width: 32rem; margin: 4rem auto; }
    .layout { display: grid; grid-template-columns: 14rem 1fr; min-height: 100vh; }
    .sidebar { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem; border-right: 1px solid #8884; }
    .sidebar a { padding: 0.4rem 0.6rem; border-radius: 0.4rem; text-decoration: none; color: inherit; }
    .sidebar a.active { background: #8883; font-weight: 600; }
    header { display: flex; justify-content: flex-end; padding: 0.75rem 1.5rem; border-bottom: 1px solid #8884; }
    main { padding: 1.5rem; }
  `,
})
export class Shell {
  protected readonly auth = inject(Auth)
  protected readonly signInUrl = SIGN_IN_URL
}
