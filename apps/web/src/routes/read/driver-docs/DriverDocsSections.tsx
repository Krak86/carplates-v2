import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import ExternalLink from '@/components/ExternalLink'
import Card from '@/components/ui/Card'
import { pick } from '@/routes/read/helpers'
import {
  FUN_LABEL,
  FUN_NOTE,
  RULES_CHANGE,
  SECTION_LABELS,
  SOURCES,
  SOURCES_NOTE,
  type Section
} from '@/routes/read/driver-docs/content'
import { VIN_PATH } from '@/routes/read/links'

/** One document section: intro, facts in words, out-links and (where a card exists) the "Make a fun card" link. */
export function DocSection({ section }: { section: Section }): ReactNode {
  const { i18n } = useTranslation()
  const lang = i18n.language

  return (
    <Card id={section.id} className="scroll-mt-20">
      <h2 className="mb-2 text-xl font-semibold">{pick(section.title, lang)}</h2>
      <p className="mb-3 text-muted">{pick(section.intro, lang)}</p>

      <ul className="mb-3 space-y-3">
        {section.facts.map(fact => (
          <li key={fact.id}>
            <h3 className="font-medium">{pick(fact.title, lang)}</h3>
            <p className="text-sm">{pick(fact.text, lang)}</p>
            {fact.id === 'plate' && (
              <Link to={VIN_PATH} viewTransition className="text-sm text-primary underline underline-offset-2">
                {pick({ ua: 'Гід: VIN', ru: 'Гид: VIN', en: 'Guide: VIN' }, lang)} →
              </Link>
            )}
          </li>
        ))}
      </ul>

      {!!section.links?.length && (
        <p className="mb-3 text-sm">
          {section.links.map(link => (
            <ExternalLink key={link.href} href={link.href} className="text-primary underline underline-offset-2">
              {pick(link.label, lang)}
            </ExternalLink>
          ))}
        </p>
      )}

      {!!section.fun && (
        <p className="text-sm">
          <Link
            to={`/fun-cards?doc=${section.fun}`}
            viewTransition
            className="font-medium text-primary underline underline-offset-2"
          >
            🪪 {pick(FUN_LABEL, lang)} →
          </Link>
          <span className="text-muted"> {pick(FUN_NOTE, lang)}</span>
        </p>
      )}
    </Card>
  )
}

/** Dated sources, plus the standing "rules change, check the HSC" note. */
export function SourcesSection(): ReactNode {
  const { i18n } = useTranslation()
  const lang = i18n.language

  return (
    <Card id="sources" className="scroll-mt-20">
      <h2 className="mb-2 text-xl font-semibold">{pick(SECTION_LABELS.sources, lang)}</h2>

      <ul className="mb-3 space-y-2">
        {SOURCES.map(source => (
          <li key={source.href} className="text-sm">
            <ExternalLink href={source.href} className="text-primary underline underline-offset-2">
              {pick(source.title, lang)}
            </ExternalLink>
            <span className="text-muted"> - {pick(source.note, lang)}</span>
          </li>
        ))}
      </ul>

      <p className="mb-1 text-sm text-muted">{pick(SOURCES_NOTE, lang)}</p>
      <p className="text-sm font-medium">{pick(RULES_CHANGE, lang)}</p>
    </Card>
  )
}
