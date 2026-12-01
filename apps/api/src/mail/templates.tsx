import { Body, Button, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from '@react-email/components'
import type { ReactNode } from 'react'

import type { Lang } from '../spa/spa-text.js'

import { CHROME_TEXT, CODE_TEXT, DIGEST_TEXT, NOTICE_TEXT, fill } from './mail-text.js'
import type { CodeMailKind, NoticeMailKind } from './mail-text.js'

// Email clients only reliably support sRGB hex — no oklch / P3 / CSS variables here.
const COLOR = {
  bg: '#f4f5f7',
  card: '#ffffff',
  text: '#1d2129',
  muted: '#6b7280',
  accent: '#2563eb',
  border: '#e5e7eb'
}

const styles = {
  body: { backgroundColor: COLOR.bg, margin: 0, padding: '24px 8px', fontFamily: 'Arial, Helvetica, sans-serif' },
  card: {
    backgroundColor: COLOR.card,
    border: `1px solid ${COLOR.border}`,
    borderRadius: 12,
    padding: '28px 32px',
    width: '100%',
    maxWidth: 640
  },
  image: {
    display: 'block',
    width: '100%',
    height: 'auto',
    borderRadius: 8,
    border: `1px solid ${COLOR.border}`,
    margin: '0 0 14px'
  },
  heading: { fontSize: 22, fontWeight: 700, color: COLOR.text, margin: '0 0 12px' },
  text: { fontSize: 15, lineHeight: '22px', color: COLOR.text, margin: '0 0 12px' },
  code: {
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: 8,
    color: COLOR.text,
    backgroundColor: COLOR.bg,
    borderRadius: 8,
    padding: '14px 0',
    textAlign: 'center' as const,
    margin: '16px 0',
    fontFamily: 'Consolas, Menlo, monospace'
  },
  button: {
    backgroundColor: COLOR.accent,
    color: '#ffffff',
    borderRadius: 8,
    padding: '12px 22px',
    fontSize: 15,
    fontWeight: 700,
    textDecoration: 'none'
  },
  item: { fontSize: 15, lineHeight: '22px', color: COLOR.text, margin: '0 0 10px', paddingLeft: 4 },
  muted: { fontSize: 13, lineHeight: '19px', color: COLOR.muted, margin: '0 0 8px' },
  link: { fontSize: 12, color: COLOR.accent, wordBreak: 'break-all' as const },
  hr: { borderColor: COLOR.border, margin: '20px 0 12px' }
}

/** Phones: tighter card padding, full-width button. Gmail / Apple Mail honour <style> media queries; Outlook ignores them and keeps the fluid defaults. */
const RESPONSIVE_CSS = `
  @media only screen and (max-width: 620px) {
    .card { padding: 20px 16px !important; border-radius: 0 !important; }
    .btn { display: block !important; text-align: center !important; box-sizing: border-box !important; }
    .heading { font-size: 20px !important; }
  }
`

/** Text + CSS wordmark (flag badge + name): no image to block or break, unlike a hosted logo. */
function Brand({ siteUrl }: { siteUrl?: string }): ReactNode {
  const mark = (
    <table
      role="presentation"
      cellPadding={0}
      cellSpacing={0}
      style={{ display: 'inline-table', verticalAlign: 'middle' }}
    >
      <tbody>
        <tr>
          <td
            width={26}
            height={13}
            style={{ backgroundColor: '#0057b7', borderRadius: '6px 6px 0 0', fontSize: 0, lineHeight: 0 }}
          >
            &nbsp;
          </td>
        </tr>
        <tr>
          <td
            width={26}
            height={13}
            style={{ backgroundColor: '#ffd700', borderRadius: '0 0 6px 6px', fontSize: 0, lineHeight: 0 }}
          >
            &nbsp;
          </td>
        </tr>
      </tbody>
    </table>
  )
  const name = (
    <span style={{ fontSize: 18, fontWeight: 700, color: COLOR.text, verticalAlign: 'middle', marginLeft: 10 }}>
      Cars UA
    </span>
  )
  return (
    <Text style={{ margin: '0 0 18px' }}>
      {siteUrl ? (
        <Link href={siteUrl} style={{ textDecoration: 'none' }}>
          {mark}
          {name}
        </Link>
      ) : (
        <>
          {mark}
          {name}
        </>
      )}
    </Text>
  )
}

type LayoutProps = { lang: Lang; preview: string; siteUrl?: string; children: ReactNode }

function Layout({ lang, preview, siteUrl, children }: LayoutProps): ReactNode {
  return (
    <Html lang={lang}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{RESPONSIVE_CSS}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container className="card" style={styles.card}>
          <Brand siteUrl={siteUrl} />
          {children}
          <Hr style={styles.hr} />
          <Text style={styles.muted}>{CHROME_TEXT[lang].footer}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export type CodeEmailProps = {
  kind: CodeMailKind
  lang: Lang
  code: string
  /** Magic link — only sign-in mails carry one; set-email / re-auth mails are code-only. */
  link: string | null
  minutes: number
  /** Human-readable requester, e.g. "Chrome on Windows". */
  device: string
}

export function CodeEmail({ kind, lang, code, link, minutes, device }: CodeEmailProps): ReactNode {
  const text = CODE_TEXT[kind][lang]
  const chrome = CHROME_TEXT[lang]
  return (
    <Layout lang={lang} preview={text.subject(code)}>
      <Text className="heading" style={styles.heading}>
        {text.heading}
      </Text>
      <Text style={styles.text}>{text.intro}</Text>
      <Text style={styles.muted}>{chrome.codeLabel}</Text>
      <Text style={styles.code}>{code}</Text>
      {link ? (
        <Section style={{ textAlign: 'center', margin: '8px 0 16px' }}>
          <Button className="btn" href={link} style={styles.button}>
            {text.button}
          </Button>
        </Section>
      ) : null}
      <Text style={styles.muted}>{text.expires(minutes)}</Text>
      <Text style={styles.muted}>{text.requestedFrom(device)}</Text>
      <Text style={styles.muted}>{text.ignore}</Text>
      {link ? (
        <>
          <Text style={styles.muted}>{chrome.linkFallback}</Text>
          <Link href={link} style={styles.link}>
            {link}
          </Link>
        </>
      ) : null}
    </Layout>
  )
}

export type DigestEmailProps = {
  lang: Lang
  /** Localized month, e.g. "October 2026". */
  month: string
  /** The month's new features, already in `lang`; `image` = absolute https URL of an optional screenshot. */
  features: { text: string; image?: string }[]
  /** Site origin, for the header link. */
  siteUrl: string
  counts: { improved: number; data: number; fix: number }
  releasesUrl: string
  unsubscribeUrl: string
}

export function DigestEmail({
  lang,
  month,
  features,
  siteUrl,
  counts,
  releasesUrl,
  unsubscribeUrl
}: DigestEmailProps): ReactNode {
  const text = DIGEST_TEXT[lang]
  const more = text.more(counts)
  return (
    <Layout lang={lang} preview={text.heading(month)} siteUrl={siteUrl}>
      <Text className="heading" style={styles.heading}>
        {text.heading(month)}
      </Text>
      <Text style={styles.text}>{text.intro}</Text>
      {features.map(feature => (
        <Section key={feature.text} style={{ margin: '0 0 14px' }}>
          {feature.image ? <Img src={feature.image} alt={feature.text} width={576} style={styles.image} /> : null}
          <Text style={styles.item}>
            {'• '}
            {feature.text}
          </Text>
        </Section>
      ))}
      {more ? <Text style={styles.muted}>{more}</Text> : null}
      <Section style={{ margin: '12px 0 16px' }}>
        <Button className="btn" href={releasesUrl} style={styles.button}>
          {text.button}
        </Button>
      </Section>
      <Text style={styles.muted}>{text.reason}</Text>
      <Link href={unsubscribeUrl} style={styles.link}>
        {text.unsubscribe}
      </Link>
    </Layout>
  )
}

export type NoticeEmailProps = {
  kind: NoticeMailKind
  lang: Lang
  /** Substituted into `{device}`, `{time}`, `{days}`, `{email}`. */
  values: Record<string, string>
  link: string | null
}

export function NoticeEmail({ kind, lang, values, link }: NoticeEmailProps): ReactNode {
  const text = NOTICE_TEXT[kind][lang]
  return (
    <Layout lang={lang} preview={text.heading}>
      <Text className="heading" style={styles.heading}>
        {text.heading}
      </Text>
      <Text style={styles.text}>{fill(text.body, values)}</Text>
      {text.button && link ? (
        <Section style={{ margin: '8px 0 16px' }}>
          <Button className="btn" href={link} style={styles.button}>
            {text.button}
          </Button>
        </Section>
      ) : null}
      <Text style={styles.muted}>{text.ignore}</Text>
    </Layout>
  )
}
