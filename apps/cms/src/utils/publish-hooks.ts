// Publish webhooks (plan 3.7), stubbed behind flags. Pure over an env-like record + injected fetch / log / timer, so it is unit-tested
// without booting Strapi; src/index.ts only wires `strapi.eventHub` to it.
//
// CMS_PUBLISH_HOOKS=true switches it on (default off: nothing is read, nothing is sent). Two optional targets, at least one is needed:
//   - Cloudflare Pages deploy hook (phase 5, Astro landing): CMS_HOOK_PAGES_URL, a plain POST. The URL is a secret (anyone who has it
//     can trigger a build), so it is never logged.
//   - Next.js revalidate endpoint (phase 6): CMS_HOOK_NEXT_URL + CMS_HOOK_NEXT_SECRET, a POST `{ "tags": ["cms-article", ...] }` with
//     `Authorization: Bearer <secret>`. The endpoint does not exist yet; this is the contract it will implement.
// A burst of publishes (bulk publish, several locales) is one call per target: events are collected for DEBOUNCE_MS first.
// A failing target is logged and dropped: publishing in the admin must never fail or wait because a build hook is down.

import { PUBLIC_TYPES, type PublicType } from '../bootstrap/permissions'
import type { EnvSource } from './upload-config'

export const PUBLISH_EVENTS = ['entry.publish', 'entry.unpublish'] as const
export type PublishEvent = (typeof PUBLISH_EVENTS)[number]

export const DEBOUNCE_MS = 5_000
export const REQUEST_TIMEOUT_MS = 10_000

export const HOOK_ENV_NAMES = ['CMS_HOOK_PAGES_URL', 'CMS_HOOK_NEXT_URL', 'CMS_HOOK_NEXT_SECRET'] as const

export type PublishHooksConfig =
  | { enabled: false }
  | { enabled: true; pagesUrl: string | undefined; next: { url: string; secret: string } | undefined }

const read = (env: EnvSource, name: string): string => env[name]?.trim() ?? ''

const assertHttpsUrl = (name: string, value: string): string => {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} must be an absolute https URL`)
  }
  if (url.protocol !== 'https:') throw new Error(`${name} must be an absolute https URL`)
  return url.href
}

export const readPublishHooksConfig = (env: EnvSource): PublishHooksConfig => {
  if (read(env, 'CMS_PUBLISH_HOOKS') !== 'true') return { enabled: false }
  const pagesRaw = read(env, 'CMS_HOOK_PAGES_URL')
  const nextUrlRaw = read(env, 'CMS_HOOK_NEXT_URL')
  const nextSecret = read(env, 'CMS_HOOK_NEXT_SECRET')
  if ((nextUrlRaw === '') !== (nextSecret === '')) {
    throw new Error('CMS_HOOK_NEXT_URL and CMS_HOOK_NEXT_SECRET go together: set both or neither')
  }
  if (pagesRaw === '' && nextUrlRaw === '') {
    throw new Error('CMS_PUBLISH_HOOKS=true needs CMS_HOOK_PAGES_URL and / or CMS_HOOK_NEXT_URL + CMS_HOOK_NEXT_SECRET')
  }
  return {
    enabled: true,
    pagesUrl: pagesRaw === '' ? undefined : assertHttpsUrl('CMS_HOOK_PAGES_URL', pagesRaw),
    next: nextUrlRaw === '' ? undefined : { url: assertHttpsUrl('CMS_HOOK_NEXT_URL', nextUrlRaw), secret: nextSecret }
  }
}

// Cache tag a consumer revalidates, one per content type.
export const tagFor = (type: PublicType): string => `cms-${type}`

const typeOfUid = (uid: string): PublicType | undefined => PUBLIC_TYPES.find(type => uid === `api::${type}.${type}`)

export type PublishEventPayload = { uid?: string }

export type DispatcherDeps = {
  fetch: (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>
  log: { info: (message: string) => void; warn: (message: string) => void }
}

export type PublishDispatcher = {
  /** Feed one `entry.publish` / `entry.unpublish` payload; content types outside the public four are ignored. */
  handle: (payload: PublishEventPayload) => void
  /** Drop the pending call (shutdown). */
  stop: () => void
}

export const createPublishDispatcher = (
  config: Extract<PublishHooksConfig, { enabled: true }>,
  deps: DispatcherDeps,
  debounceMs: number = DEBOUNCE_MS
): PublishDispatcher => {
  const pending = new Set<PublicType>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const post = async (label: string, url: string, init: RequestInit): Promise<void> => {
    try {
      const response = await deps.fetch(url, {
        ...init,
        method: 'POST',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      })
      if (response.ok) deps.log.info(`publish hook ${label}: ${response.status}`)
      else deps.log.warn(`publish hook ${label}: HTTP ${response.status}`)
    } catch (error) {
      // The message only: a fetch error text can carry the URL, which is a secret for the Pages deploy hook.
      deps.log.warn(`publish hook ${label}: request failed (${error instanceof Error ? error.name : 'unknown error'})`)
    }
  }

  const flush = async (): Promise<void> => {
    timer = undefined
    const types = [...pending]
    pending.clear()
    if (types.length === 0) return
    const calls: Promise<void>[] = []
    if (config.pagesUrl !== undefined) calls.push(post('pages', config.pagesUrl, {}))
    if (config.next !== undefined) {
      calls.push(
        post('next', config.next.url, {
          headers: { 'content-type': 'application/json', authorization: `Bearer ${config.next.secret}` },
          body: JSON.stringify({ tags: types.map(tagFor) })
        })
      )
    }
    await Promise.all(calls)
  }

  return {
    handle: payload => {
      const type = payload.uid === undefined ? undefined : typeOfUid(payload.uid)
      if (type === undefined) return
      pending.add(type)
      timer ??= setTimeout(() => void flush(), debounceMs)
    },
    stop: () => {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      pending.clear()
    }
  }
}
