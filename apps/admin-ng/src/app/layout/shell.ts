import { Component, inject } from '@angular/core'
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router'

import { Auth } from '@/core/auth'
import { Toast } from '@/core/toast'
import { SIGN_IN_URL } from '@/core/urls'

@Component({
  selector: 'adm-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.html'
})
export class Shell {
  protected readonly auth = inject(Auth)
  protected readonly toast = inject(Toast)
  protected readonly signInUrl = SIGN_IN_URL
}
