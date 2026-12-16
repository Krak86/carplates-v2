import { describe, expect, it, vi } from 'vitest'

import type { MailQueueService } from './mail-queue.service.js'
import { MailQueueService as RealQueue, maskEmail } from './mail-queue.service.js'
import { MailService } from './mail.service.js'

const mail = { to: 'a@b.co', subject: 's', html: '<p>x</p>', text: 'x' }

const fakeQueue = (enqueue: () => Promise<boolean>) =>
  ({ enqueue: vi.fn(enqueue), startWorker: vi.fn() }) as unknown as MailQueueService & {
    enqueue: ReturnType<typeof vi.fn>
  }

describe('MailService queue routing', () => {
  it('does not transmit directly when the mail was queued', async () => {
    const queue = fakeQueue(async () => true)
    const service = new MailService(queue)
    const transmit = vi.spyOn(service as unknown as { transmit: () => Promise<void> }, 'transmit')
    await service.send(mail, 'code', 'code-1')
    expect(queue.enqueue).toHaveBeenCalledWith(mail, 'code', 'code-1')
    expect(transmit).not.toHaveBeenCalled()
  })

  it('falls back to a direct send when enqueueing fails (Redis down)', async () => {
    const service = new MailService(fakeQueue(async () => false))
    const transmit = vi
      .spyOn(service as unknown as { transmit: () => Promise<void> }, 'transmit')
      .mockResolvedValue(undefined)
    await service.send(mail, 'code')
    expect(transmit).toHaveBeenCalledTimes(1)
  })

  it('uses one key for the enqueue and the direct fallback, so the provider can dedupe', async () => {
    const queue = fakeQueue(async () => false)
    const service = new MailService(queue)
    const transmit = vi
      .spyOn(service as unknown as { transmit: (m: unknown, k: string) => Promise<void> }, 'transmit')
      .mockResolvedValue(undefined)
    await service.send(mail, 'notice')
    const key = queue.enqueue.mock.calls[0]?.[2] as string
    expect(key).toMatch(/^notice-/)
    expect(transmit).toHaveBeenCalledWith(mail, key)
  })

  it('sends the key to Resend as Idempotency-Key', async () => {
    let restoreEnv = (): void => undefined
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const service = new MailService(fakeQueue(async () => false))
      // loadEnv() is cached per process, so switch this instance to the Resend transport directly.
      const env = (service as unknown as { env: Record<string, unknown> }).env
      const before = { MAIL_TRANSPORT: env.MAIL_TRANSPORT, RESEND_API_KEY: env.RESEND_API_KEY }
      restoreEnv = () => Object.assign(env, before)
      Object.assign(env, { MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 're_test' })
      await service.send(mail, 'code', 'code-42')
      const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
      expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('code-42')
    } finally {
      vi.unstubAllGlobals()
      restoreEnv()
    }
  })

  it('sends kind-less mail (digest) directly without touching the queue', async () => {
    const queue = fakeQueue(async () => true)
    const service = new MailService(queue)
    vi.spyOn(service as unknown as { transmit: () => Promise<void> }, 'transmit').mockResolvedValue(undefined)
    await service.send(mail)
    expect(queue.enqueue).not.toHaveBeenCalled()
  })
})

describe('MailQueueService without Redis', () => {
  it('is disabled: enqueue returns false, status is empty', async () => {
    const queue = new RealQueue()
    expect(queue.enabled).toBe(false)
    expect(await queue.enqueue(mail, 'code')).toBe(false)
    expect((await queue.status()).enabled).toBe(false)
  })

  it('masks recipients', () => {
    expect(maskEmail('alice@example.com')).toBe('a***@example.com')
  })
})
