import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import ArticleHeader from '@/routes/read/ArticleHeader'
import { DRIVER_DOCS_LEAD } from '@/routes/read/articles'
import { DocSection, SourcesSection } from '@/routes/read/driver-docs/DriverDocsSections'
import { RULES_CHANGE, SECTION_IDS, SECTION_LABELS, SECTIONS } from '@/routes/read/driver-docs/content'
import { pick } from '@/routes/read/helpers'

// Lazy-loaded (see App.tsx). Public, no sign-in. Static prose, no API.
export default function DriverDocsRoute(): ReactNode {
  const { t, i18n } = useTranslation()
  const lang = i18n.language

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <ArticleHeader
        title={t('nav.readDriverDocs')}
        lead={pick(DRIVER_DOCS_LEAD, lang)}
        backLabel={t('read.back')}
        jumps={SECTION_IDS.map(id => ({ id, label: pick(SECTION_LABELS[id], lang) }))}
      />

      <p className="text-sm text-muted">{pick(RULES_CHANGE, lang)}</p>

      {SECTIONS.map(section => (
        <DocSection key={section.id} section={section} />
      ))}
      <SourcesSection />
    </div>
  )
}
