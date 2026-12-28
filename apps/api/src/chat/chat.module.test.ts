import 'reflect-metadata'

import { Logger } from '@nestjs/common'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Env } from '@/env.js'
import { CHAT_PROVIDER } from './chat-provider.js'
import { ChatModule } from './chat.module.js'
import { FakeChatProvider } from './fake-chat.provider.js'
import { RoutedChatProvider } from './routed-chat.provider.js'

// Which provider the app gets from `AI_CHAT_MODE` and the Gemini key. `loadEnv` is replaced because it caches.

const current = vi.hoisted(() => ({ env: {} as Record<string, unknown> }))

vi.mock(import('@/env.js'), async importOriginal => ({
  ...(await importOriginal()),
  loadEnv: () => current.env as Env
}))

type Options = { mode: string; cloud?: { name: string }; local?: object; localTimeoutMs?: number }
type Factory = { provide?: symbol | string; useFactory: (...deps: object[]) => object | null }

function build(env: Partial<Env>) {
  current.env = {
    NODE_ENV: 'test',
    AI_CHAT_MODE: 'gemini',
    AI_CHAT_LOCAL_TIMEOUT_MS: 15_000,
    LOCAL_LLM_URL: 'http://localhost:1234',
    GEMINI_CHAT_MODEL: 'gemini-test',
    ...env
  }
  const providers = Reflect.getMetadata('providers', ChatModule) as Factory[]
  const made = providers.find(p => p.provide === CHAT_PROVIDER)?.useFactory({}, {}, {})
  return { made, options: made instanceof RoutedChatProvider ? (made['options'] as Options) : undefined }
}

const KEY = { GEMINI_API_KEY: 'k' }
const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)

beforeEach(() => warn.mockClear())

describe('ChatModule provider', () => {
  it('is off with no key and no mode', () => {
    expect(build({}).made).toBeNull()
  })

  it('uses Gemini alone by default', () => {
    const { options } = build(KEY)
    expect(options).toMatchObject({ mode: 'gemini', cloud: { name: 'gemini-test' } })
    expect(options?.local).toBeUndefined()
  })

  it.each(['gemini_first', 'local_first'])('gives %s both models and the local timeout', mode => {
    const { options } = build({ ...KEY, AI_CHAT_MODE: mode, AI_CHAT_LOCAL_TIMEOUT_MS: 9000 })
    expect(options).toMatchObject({ mode, cloud: { name: 'gemini-test' }, localTimeoutMs: 9000 })
    expect(options?.local).toBeDefined()
  })

  it('gives `local` no cloud model even with a key', () => {
    const { options } = build({ ...KEY, AI_CHAT_MODE: 'local' })
    expect(options?.mode).toBe('local')
    expect(options?.cloud).toBeUndefined()
  })

  it('falls back to local without a key, and says so', () => {
    const { options } = build({ AI_CHAT_MODE: 'local_first' })
    expect(options?.mode).toBe('local')
    expect(options?.cloud).toBeUndefined()
    expect(warn).toHaveBeenCalledExactlyOnceWith('AI_CHAT_MODE=local_first without GEMINI_API_KEY acts as local')
  })

  it('reads a typo as gemini, and says so', () => {
    const { options } = build({ ...KEY, AI_CHAT_MODE: 'locla' })
    expect(options?.mode).toBe('gemini')
    expect(warn).toHaveBeenCalledExactlyOnceWith('unknown AI_CHAT_MODE, using gemini')
  })

  it('lets the dev fake win over the mode', () => {
    expect(build({ ...KEY, AI_CHAT_FAKE: true, AI_CHAT_MODE: 'local' }).made).toBeInstanceOf(FakeChatProvider)
  })
})
