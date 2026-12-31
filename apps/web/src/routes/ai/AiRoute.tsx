import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import ExternalLink from '@/components/ExternalLink'
import PageToc from '@/components/PageToc'
import Card from '@/components/ui/Card'
import { AI_FEATURES, AI_MODELS, AI_PLACES, modelsOfFeature, modelsOfPlace } from '@/routes/ai/models'

const LINK = 'text-[var(--color-primary)] underline'
const featureName = (id: string): string => `ai.feature.${id}.name`

// Lazy-loaded (see App.tsx). Both directions of one list (`ai/models.ts`): features -> models, models -> features.
export default function AiRoute(): ReactNode {
  const { t } = useTranslation()
  const { hash } = useLocation()

  // The in-page links between the two lists; the router doesn't scroll to hashes itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [hash])

  return (
    <article className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-2xl font-bold">{t('nav.ai')}</h1>

      <Card className="space-y-3 text-sm">
        <p>{t('ai.intro', { count: AI_MODELS.length })}</p>
        <PageToc
          items={[
            { id: 'features', label: t('ai.features.h') },
            { id: 'models', label: t('ai.models.h') },
            { id: 'mcp', label: t('ai.mcp.h') }
          ]}
        />
      </Card>

      <Card id="features" className="scroll-mt-20 space-y-3 text-sm">
        <h2 className="text-base font-semibold">{t('ai.features.h')}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AI_FEATURES.map(feature => (
            <li key={feature.id} id={`feature-${feature.id}`} className="scroll-mt-20 space-y-1">
              <h3 className="font-semibold">
                {'to' in feature ? (
                  <Link to={feature.to} className={LINK}>
                    {t(featureName(feature.id))}
                  </Link>
                ) : (
                  t(featureName(feature.id))
                )}
              </h3>
              <p>{t(`ai.feature.${feature.id}.text`)}</p>
              <p className="text-xs text-[var(--color-muted)]">
                {modelsOfFeature(feature.id).map((model, i) => (
                  <span key={model.id}>
                    {i > 0 && ', '}
                    <Link to={{ hash: `model-${model.id}` }} replace className={LINK}>
                      {model.name}
                    </Link>
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card id="models" className="scroll-mt-20 space-y-4 text-sm">
        <h2 className="text-base font-semibold">{t('ai.models.h')}</h2>
        {AI_PLACES.map(place => (
          <section key={place} className="space-y-2 border-t border-[var(--color-border)] pt-3">
            <h3 className="font-semibold">{t(`ai.place.${place}.h`)}</h3>
            <p className="text-[var(--color-muted)]">{t(`ai.place.${place}.text`)}</p>
            <ul className="space-y-3">
              {modelsOfPlace(place).map(model => (
                <li key={model.id} id={`model-${model.id}`} className="scroll-mt-20">
                  <p>
                    {model.url ? (
                      <ExternalLink href={model.url} className={`font-medium ${LINK}`}>
                        {model.name}
                      </ExternalLink>
                    ) : (
                      <span className="font-medium">{model.name}</span>
                    )}
                    <span className="text-xs text-[var(--color-muted)]">
                      {[model.license, model.runtime]
                        .filter(Boolean)
                        .map(v => ` · ${v}`)
                        .join('')}
                    </span>
                  </p>
                  <p>{t(`ai.model.${model.id}`)}</p>
                  {model.features.length > 0 && (
                    <p className="text-xs text-[var(--color-muted)]">
                      {t('ai.usedBy')}{' '}
                      {model.features.map((id, i) => (
                        <span key={id}>
                          {i > 0 && ', '}
                          <Link to={{ hash: `feature-${id}` }} replace className={LINK}>
                            {t(featureName(id))}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Card>

      <Card id="mcp" className="scroll-mt-20 space-y-2 text-sm">
        <h2 className="text-base font-semibold">{t('ai.mcp.h')}</h2>
        <p>{t('ai.mcp.text')}</p>
        <p>
          <Link to="/mcp" className={LINK}>
            {t('nav.mcp')}
          </Link>
          {' · '}
          <Link to="/privacy" className={LINK}>
            {t('legal.privacy.heading')}
          </Link>
          {' · '}
          <Link to={{ pathname: '/about', hash: 'sources' }} className={LINK}>
            {t('nav.about')}
          </Link>
        </p>
      </Card>
    </article>
  )
}
