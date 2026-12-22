import type { SessionResponse } from '@carplates/shared'

/** Test fixtures for `GET /api/auth/me`. */
export const anonymousSession: SessionResponse = { user: null }

export const adminSession = {
  user: {
    id: 'u1',
    email: 'ada@example.com',
    name: 'Ada Admin',
    avatarUrl: null,
    role: 'admin',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
} satisfies SessionResponse

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}
