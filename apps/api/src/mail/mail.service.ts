import { randomUUID } from 'node:crypto'

import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'
import { createTransport } from 'nodemailer'
import type { Transporter } from 'nodemailer'
import type { MailKind } from '@carplates/shared'

import { loadEnv } from '../env.js'

import { MailQueueService } from './mail-queue.service.js'
import { renderNoticeMail } from './render.js'
import type { NoticeEmailProps } from './templates.js'

export type OutgoingMail = {
  to: string
  subject: string
  html: string
  text: string
  /** Overrides `MAIL_FROM` (the digest sends from its own address). */
  from?: string
  /** Extra headers, e.g. `List-Unsubscribe`. */
  headers?: Record<string, string>
  /** Overrides `MAIL_REPLY_TO` (the contact form replies straight to the sender). */
  replyTo?: string
}

const RESEND_URL = 'https://api.resend.com/emails'
const SEND_TIMEOUT_MS = 10_000

/**
 * Provider-agnostic transactional mail. `MAIL_TRANSPORT=resend` (HTTP API, no SDK), `smtp` (Mailpit locally, or any
 * provider's SMTP — Brevo, Postmark, SES, Mailjet…), `log` (dev default: prints, never sends).
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name)
  private readonly env = loadEnv()
  private smtp: Transporter | null = null

  constructor(@Inject(MailQueueService) private readonly queue: MailQueueService) {}

  onModuleInit(): void {
    this.queue.startWorker((mail, key) => this.transmit(mail, key))
  }

  /**
   * With `kind` the mail goes through the BullMQ queue when it is on (retries with backoff, failed set), and **falls back to
   * a direct send when Redis is unreachable** so nothing (auth codes) is lost; without `kind` (digest, which has its own
   * claim/retry) it is always sent directly. `idempotencyKey` makes a repeated enqueue a no-op **and** goes to the provider
   * (Resend `Idempotency-Key`, 24 h), so a queue retry after a lost response, or the direct fallback after an enqueue that
   * actually landed, cannot deliver the mail twice. Without one a random key is used (still covers retries of that call).
   */
  async send(mail: OutgoingMail, kind?: MailKind, idempotencyKey?: string): Promise<void> {
    const key = idempotencyKey ?? `${kind ?? 'mail'}-${randomUUID()}`
    if (kind && (await this.queue.enqueue(mail, kind, key))) return
    await this.transmit(mail, key)
  }

  /** The actual provider call; also the queue worker's handler. */
  private async transmit(mail: OutgoingMail, idempotencyKey: string): Promise<void> {
    switch (this.env.MAIL_TRANSPORT) {
      case 'resend':
        return this.sendResend(mail, idempotencyKey)
      case 'smtp':
        return this.sendSmtp(mail)
      default:
        // Dev only (production refuses to boot with `log`): the text part contains the code and link.
        this.logger.log(`[mail:log] to=${mail.to} subject="${mail.subject}"\n${mail.text}`)
    }
  }

  /** Renders and sends an informational notice (email changed, new sign-in, deletion scheduled). */
  async sendNotice(to: string, props: NoticeEmailProps): Promise<void> {
    await this.send({ to, ...(await renderNoticeMail(props)) }, 'notice')
  }

  private async sendResend(mail: OutgoingMail, idempotencyKey: string): Promise<void> {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY ?? ''}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify({
        from: mail.from ?? this.env.MAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(mail.headers ? { headers: mail.headers } : {}),
        ...((mail.replyTo ?? this.env.MAIL_REPLY_TO) ? { reply_to: mail.replyTo ?? this.env.MAIL_REPLY_TO } : {})
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS)
    })
    if (!res.ok) {
      this.logger.error(`Resend rejected the message: ${res.status} ${(await res.text()).slice(0, 300)}`)
      throw new Error(`Mail provider error ${res.status}`)
    }
  }

  private async sendSmtp(mail: OutgoingMail): Promise<void> {
    this.smtp ??= createTransport(this.env.SMTP_URL)
    await this.smtp.sendMail({
      from: mail.from ?? this.env.MAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: mail.headers,
      replyTo: mail.replyTo ?? this.env.MAIL_REPLY_TO
    })
  }
}
