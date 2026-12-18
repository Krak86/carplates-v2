import { httpResource } from '@angular/common/http'
import { computed } from '@angular/core'
import { Service } from '@angular/core'
import { sessionResponseSchema } from '@carplates/shared'

import { SESSION_URL } from '@/core/urls'

/** The signed-in user from `GET /api/auth/me` (`user: null` = anonymous, a 200 not a 401). */
@Service()
export class Auth {
  private readonly session = httpResource(() => SESSION_URL, {
    parse: raw => sessionResponseSchema.parse(raw)
  })

  readonly user = computed(() => this.session.value()?.user ?? null)
  readonly isAdmin = computed(() => this.user()?.role === 'admin')
  readonly loading = this.session.isLoading
  readonly failed = computed(() => this.session.error() !== undefined)
}
