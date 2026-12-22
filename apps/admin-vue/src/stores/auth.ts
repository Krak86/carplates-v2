import { sessionResponseSchema, type SessionUser } from '@carplates/shared'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { SESSION_URL } from '@/lib/urls'

export type AuthStatus = 'idle' | 'loading' | 'ready' | 'failed'

/** The signed-in user from `GET /api/auth/me` (`user: null` = anonymous, a 200 not a 401). */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<SessionUser | null>(null)
  const status = ref<AuthStatus>('idle')

  const isAdmin = computed(() => user.value?.role === 'admin')
  /** Shown in the header: the display name, else the email. */
  const displayName = computed(() => user.value?.name ?? user.value?.email ?? '')

  async function load(): Promise<void> {
    status.value = 'loading'
    try {
      const response = await fetch(SESSION_URL, { credentials: 'same-origin' })
      if (!response.ok) throw new Error(`Session probe answered ${response.status}`)
      user.value = sessionResponseSchema.parse(await response.json()).user
      status.value = 'ready'
    } catch {
      user.value = null
      status.value = 'failed'
    }
  }

  return { user, status, isAdmin, displayName, load }
})
