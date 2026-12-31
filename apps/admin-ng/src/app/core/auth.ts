import { HttpClient, httpResource } from '@angular/common/http'
import { computed, inject, Service } from '@angular/core'
import { sessionResponseSchema } from '@carplates/shared'
import { tap } from 'rxjs'

import { LOGOUT_URL, SESSION_URL } from '@/core/urls'

/** The signed-in user from `GET /api/auth/me` (`user: null` = anonymous, a 200 not a 401). */
@Service()
export class Auth {
  private readonly http = inject(HttpClient)
  private readonly session = httpResource(() => SESSION_URL, {
    parse: raw => sessionResponseSchema.parse(raw)
  })

  readonly user = computed(() => this.session.value()?.user ?? null)
  readonly isAdmin = computed(() => this.user()?.role === 'admin')
  readonly loading = this.session.isLoading
  readonly failed = computed(() => this.session.error() !== undefined)

  /** Ends the session the site and every admin share (same origin cookie). */
  signOut() {
    return this.http.post(LOGOUT_URL, null).pipe(
      tap(() => {
        this.session.set({ user: null })
      })
    )
  }
}
