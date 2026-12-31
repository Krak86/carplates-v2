import { sessionResponseSchema, type SessionUser } from '@carplates/shared'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { LOGOUT_URL, SESSION_URL } from '@/lib/urls'

export type AuthStatus = 'idle' | 'loading' | 'ready' | 'failed'

/** The signed-in user from `GET /api/auth/me` (`user: null` = anonymous, a 200 not a 401). */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<SessionUser | null>(null)
  const status = ref<AuthStatus>('idle')

  const isAdmin = computed(() => user.value?.role === 'admin')
  /** Shown in the header: the email (it names the account, as in the console), else the display name. */
  const displayName = computed(() => user.value?.email ?? user.value?.name ?? '')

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

  /** Ends the session the site and every admin share (same origin cookie). Throws when the API did not confirm it. */
  async function signOut(): Promise<void> {
    const response = await fetch(LOGOUT_URL, { method: 'POST', credentials: 'same-origin' })
    if (!response.ok) throw new Error(`Sign out answered ${response.status}`)
    user.value = null
  }

  return { user, status, isAdmin, displayName, load, signOut }
})
