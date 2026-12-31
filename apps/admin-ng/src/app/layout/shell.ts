import { NgOptimizedImage } from '@angular/common'
import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router'

import { Auth } from '@/core/auth'
import { Toast } from '@/core/toast'
import { CMS_ADMIN_URL, LANDING_URL, SIGN_IN_URL, SITE_ADMIN_URL, SITE_URL, VUE_ADMIN_URL } from '@/core/urls'

type NavItem = { path: string; label: string }

const NAV: readonly NavItem[] = [
  { path: 'overview', label: 'Overview' },
  { path: 'data-status', label: 'Data status' },
  { path: 'ingest-runs', label: 'Ingest runs' },
  { path: 'refresh', label: 'Run refresh' },
  { path: 'playground', label: 'API playground' }
]

@Component({
  selector: 'adm-shell',
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.html'
})
export class Shell {
  protected readonly auth = inject(Auth)
  protected readonly toast = inject(Toast)
  protected readonly nav = NAV
  protected readonly signInUrl = SIGN_IN_URL
  protected readonly siteUrl = SITE_URL
  protected readonly siteAdminUrl = SITE_ADMIN_URL
  protected readonly cmsAdminUrl = CMS_ADMIN_URL
  protected readonly vueAdminUrl = VUE_ADMIN_URL
  protected readonly landingUrl = LANDING_URL

  protected signOut(): void {
    this.auth.signOut().subscribe({
      error: () => {
        this.toast.show('Could not sign out. Try again.', 'error')
      }
    })
  }
}
