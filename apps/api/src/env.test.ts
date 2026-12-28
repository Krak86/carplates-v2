import { beforeEach, describe, expect, it, vi } from 'vitest'

const productionEnv = {
  NODE_ENV: 'production',
  AUTH_SECRET: 'x'.repeat(32),
  DATABASE_URL: 'postgres://app:strong-pass@postgres:5432/carplates',
  PUBLIC_SITE_URL: 'https://carsua.app',
  MAIL_TRANSPORT: 'resend',
  RESEND_API_KEY: 're_test',
  TURNSTILE_SECRET_KEY: 'turnstile-secret',
  ALPR_API_KEY: 'alpr-secret'
} as unknown as NodeJS.ProcessEnv

const load = async (source: NodeJS.ProcessEnv) => (await import('./env.js')).loadEnv(source)

describe('assertProductionEnv', () => {
  beforeEach(() => vi.resetModules())

  it('boots with every required secret', async () => {
    await expect(load(productionEnv)).resolves.toBeDefined()
  })

  it('rejects a missing Turnstile secret', async () => {
    await expect(load({ ...productionEnv, TURNSTILE_SECRET_KEY: undefined })).rejects.toThrow(/TURNSTILE_SECRET_KEY/)
  })

  it('rejects a missing ALPR key', async () => {
    await expect(load({ ...productionEnv, ALPR_API_KEY: undefined })).rejects.toThrow(/ALPR_API_KEY/)
  })
})

describe('aiChatProvider', () => {
  const chat = async (source: NodeJS.ProcessEnv) => {
    const env = await load(source)
    const { aiChatProvider, aiChatModeWarning } = await import('./env.js')
    return [aiChatProvider(env), aiChatModeWarning(env) !== null]
  }
  beforeEach(() => vi.resetModules())

  it.each([
    [{}, null, false],
    [{ GEMINI_API_KEY: 'k' }, 'gemini', false],
    [{ GEMINI_API_KEY: 'k', AI_CHAT_MODE: '' }, 'gemini', false],
    [{ GEMINI_API_KEY: 'k', AI_CHAT_MODE: 'local_first' }, 'local_first', false],
    [{ GEMINI_API_KEY: 'k', AI_CHAT_MODE: 'locla' }, 'gemini', true],
    [{ AI_CHAT_MODE: 'gemini_first' }, 'local', true],
    [{ AI_CHAT_MODE: 'local' }, 'local', false],
    [{ AI_CHAT_FAKE: 'true', AI_CHAT_MODE: 'local' }, 'fake', false]
  ])('%o answers with %s', async (source, provider, warns) => {
    const [kind, warned] = await chat(source)
    expect(kind).toBe(provider)
    // The fake wins before any warning is logged.
    if (kind !== 'fake') expect(warned).toBe(warns)
  })
})

describe('local chat model settings', () => {
  beforeEach(() => vi.resetModules())

  it('defaults to a 15 s wait and the LM Studio address', async () => {
    const env = await load({})
    expect(env.AI_CHAT_LOCAL_TIMEOUT_MS).toBe(15_000)
    expect(env.LOCAL_LLM_URL).toBe('http://localhost:1234')
  })

  it.each(['1000', '60000'])('accepts a wait of %s ms', async value => {
    expect((await load({ AI_CHAT_LOCAL_TIMEOUT_MS: value })).AI_CHAT_LOCAL_TIMEOUT_MS).toBe(Number(value))
  })

  it.each(['999', '60001', '15s'])('rejects a wait of %s', async value => {
    await expect(load({ AI_CHAT_LOCAL_TIMEOUT_MS: value })).rejects.toThrow(/AI_CHAT_LOCAL_TIMEOUT_MS/)
  })
})
