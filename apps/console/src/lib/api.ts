import 'server-only'

import { z } from 'zod'

import { getEnv } from '@/lib/env'

/** Every call the console makes to apps/api (REST and GraphQL) carries this token; the API compares it with its `CONSOLE_SERVICE_TOKEN`. */
export const SERVICE_TOKEN_HEADER = 'x-service-token'

/**
 * Who the admin is that triggered a call, for the API's audit log. Only the API decides whether to believe it
 * (it must honour it solely next to a valid service token). Never sent for reads that are not tied to a person.
 */
export const ACTING_EMAIL_HEADER = 'x-acting-email'

export type ApiConfig = { apiUrl: string; serviceToken: string }

/** Where the API is and how to authenticate to it, from the validated env (the only place `API_URL` and the token are read). */
export function getApiConfig(): ApiConfig {
  const env = getEnv()
  return { apiUrl: env.API_URL, serviceToken: env.CONSOLE_SERVICE_TOKEN }
}

const actingEmailSchema = z.email()

/** The audit header for `actingEmail`; a malformed address throws instead of being sent. */
export function actingHeaders(actingEmail: string): Record<string, string> {
  return { [ACTING_EMAIL_HEADER]: actingEmailSchema.parse(actingEmail) }
}

/** Headers every API call carries: the service token, plus the acting admin when the call is tied to one. */
export function serviceHeaders(config: ApiConfig, actingEmail?: string): Record<string, string> {
  return {
    [SERVICE_TOKEN_HEADER]: config.serviceToken,
    ...(actingEmail === undefined ? {} : actingHeaders(actingEmail))
  }
}

/** `<apiUrl><path>?<query>`; `path` starts with `/` and `query` values are encoded. */
export function apiUrl(base: string, path: string, query?: Record<string, string>): string {
  const url = new URL(path, base)
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value)
  return url.toString()
}

/** `<apiUrl>/api/graphql` (apps/api `GraphqlService`). */
export function graphqlUrl(base: string): string {
  return apiUrl(base, '/api/graphql')
}

/** A failed API call. The message names the failure (status, timeout, bad body), never a URL, header or response body. */
export class ApiError extends Error {
  readonly status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const DEFAULT_TIMEOUT_MS = 10_000

export type ApiRequest<S extends z.ZodType> = {
  path: string
  schema: S
  query?: Record<string, string>
  /** The signed-in admin behind the call (audit). */
  actingEmail?: string
  timeoutMs?: number
}

/**
 * GET `path` on the API with the service token and returns the body parsed by `schema`.
 * Throws `ApiError` on a network error, timeout, non-2xx status or a body that fails the schema.
 */
export async function apiGet<S extends z.ZodType>(
  config: ApiConfig,
  request: ApiRequest<S>,
  fetchImpl: typeof fetch = fetch
): Promise<z.output<S>> {
  let response: Response
  try {
    response = await fetchImpl(apiUrl(config.apiUrl, request.path, request.query), {
      headers: serviceHeaders(config, request.actingEmail),
      cache: 'no-store',
      signal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    })
  } catch (error) {
    throw new ApiError(error instanceof Error && error.name === 'TimeoutError' ? 'request timed out' : 'request failed')
  }
  if (!response.ok) throw new ApiError(`HTTP ${response.status}`, response.status)
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new ApiError('response is not JSON', response.status)
  }
  const parsed = request.schema.safeParse(body)
  if (!parsed.success) throw new ApiError('unexpected response body', response.status)
  return parsed.data
}
