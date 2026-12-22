import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'

import { checkAdmin } from '@/lib/admin-check'
import { getApiConfig } from '@/lib/api'
import { getSessionUser } from '@/lib/session'
import { draftParamsSchema, previewPath } from '@/lib/stories'

/**
 * Turns Draft Mode on for the signed-in admin and sends them to the story. Not a public hook (no shared secret: the CMS does not call it,
 * the console's own list links here), so the gate is the session plus a **fresh** `/api/admin/check` (a stateless session cannot be revoked).
 * The redirect target is built from the validated `documentId` + `locale`, never from a caller-supplied path (no open redirect).
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  if ((await checkAdmin(user.email, getApiConfig())) !== 'admin') return new Response('Forbidden', { status: 403 })

  const params = draftParamsSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!params.success) return new Response('Bad request', { status: 400 })

  const draft = await draftMode()
  draft.enable()
  redirect(previewPath(params.data.documentId, params.data.locale))
}
