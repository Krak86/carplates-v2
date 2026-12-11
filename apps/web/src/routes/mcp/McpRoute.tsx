import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import PageToc from '@/components/PageToc'
import Card from '@/components/ui/Card'
import CodeBlock from '@/routes/mcp/CodeBlock'
import { MCP_CLIENTS, MCP_EXAMPLE_COUNT, MCP_LIMIT_COUNT, MCP_SECTIONS, MCP_TOOLS, MCP_URL } from '@/routes/mcp/helpers'

// Lazy-loaded (see App.tsx). Static copy: how to add the carsua.app MCP connector to an AI assistant, what it can answer.
export default function McpRoute(): ReactNode {
  const { t } = useTranslation()

  return (
    <article className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-2xl font-bold">{t('mcp.heading')}</h1>

      <Card className="space-y-3 text-sm">
        <p>{t('mcp.intro')}</p>
        <p className="font-semibold">{t('mcp.urlLabel')}</p>
        <CodeBlock code={MCP_URL} label={t('mcp.urlLabel')} />
        <PageToc items={MCP_SECTIONS.map(id => ({ id, label: t(`mcp.${id}.h`) }))} />
      </Card>

      <Card id="connect" className="scroll-mt-20 space-y-4 text-sm">
        <h2 className="text-base font-semibold">{t('mcp.connect.h')}</h2>
        {MCP_CLIENTS.map(client => (
          <section key={client.id} className="space-y-2">
            <h3 className="font-semibold">{t(`mcp.client.${client.id}.name`)}</h3>
            <p>{t(`mcp.client.${client.id}.text`)}</p>
            {client.snippet && <CodeBlock code={client.snippet} label={t(`mcp.client.${client.id}.name`)} />}
          </section>
        ))}
      </Card>

      <Card id="tools" className="scroll-mt-20 space-y-2 text-sm">
        <h2 className="text-base font-semibold">{t('mcp.tools.h')}</h2>
        <p>{t('mcp.tools.intro')}</p>
        <ul className="list-disc space-y-1 pl-5">
          {MCP_TOOLS.map(tool => (
            <li key={tool}>
              <code className="font-semibold">{tool}</code> - {t(`mcp.tool.${tool}`)}
            </li>
          ))}
        </ul>
      </Card>

      <Card id="examples" className="scroll-mt-20 space-y-2 text-sm">
        <h2 className="text-base font-semibold">{t('mcp.examples.h')}</h2>
        <p>{t('mcp.examples.intro')}</p>
        <ul className="list-disc space-y-1 pl-5">
          {Array.from({ length: MCP_EXAMPLE_COUNT }, (_, i) => (
            <li key={i}>{t(`mcp.example.${i + 1}`)}</li>
          ))}
        </ul>
      </Card>

      <Card id="limits" className="scroll-mt-20 space-y-2 text-sm">
        <h2 className="text-base font-semibold">{t('mcp.limits.h')}</h2>
        <ul className="list-disc space-y-1 pl-5">
          {Array.from({ length: MCP_LIMIT_COUNT }, (_, i) => (
            <li key={i}>{t(`mcp.limits.${i + 1}`)}</li>
          ))}
        </ul>
      </Card>

      <p className="text-xs text-[var(--color-muted)]">
        <Link to="/about" className="text-[var(--color-primary)] underline">
          {t('nav.about')}
        </Link>
        {' · '}
        <Link to="/privacy" className="text-[var(--color-primary)] underline">
          {t('legal.privacy.heading')}
        </Link>
      </p>
    </article>
  )
}
