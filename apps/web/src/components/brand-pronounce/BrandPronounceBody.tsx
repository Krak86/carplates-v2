import { useId } from 'react'
import type { ReactNode } from 'react'
import { catalogMakePath } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useCopyFeedback } from '@/components/use-copy-feedback'
import Spinner from '@/components/ui/Spinner'
import { htmlLang } from '@/lib/intl'
import { brandPronunciationQuery } from '@/lib/queries'

import BrandAudio from './BrandAudio'
import BrandSpeech from './BrandSpeech'
import { ipaLangName, PRONOUNCE_PARAM, speechOf, visibleItems } from './helpers'

type Props = { slug: string }

/** Popover content: mounted only while the popover is open, so the request fires on first open. */
export default function BrandPronounceBody({ slug }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const transcriptId = useId()
  const { data, isPending, isError } = useQuery(brandPronunciationQuery(slug))
  const { copied, copy } = useCopyFeedback()
  const shareUrl = `${window.location.origin}${catalogMakePath(slug)}?${PRONOUNCE_PARAM}=1&lang=${i18n.language}`

  if (isPending) return <Spinner />
  if (isError) return <p className="text-[var(--color-muted)]">{t('brandPronounce.error')}</p>

  const items = visibleItems(data.items, i18n.language)
  const speech = speechOf(items)

  return (
    <>
      <ul id={transcriptId} className="flex flex-col gap-2">
        {items.map(item => {
          const ipaLang = ipaLangName(item.ipaLang, i18n.language)
          return (
            <li key={item.lang}>
              {items.length > 1 && (
                <div className="text-xs text-[var(--color-muted)]">{t(`brandPronounce.${item.lang}`)}</div>
              )}
              {item.respell && <div className="text-base font-semibold">{item.respell}</div>}
              {item.ipa && (
                <div
                  lang={htmlLang(item.ipaLang)}
                  className="text-xs text-[var(--color-muted)]"
                  title={ipaLang ? t('brandPronounce.ipaIn', { lang: ipaLang }) : t('brandPronounce.ipa')}
                >
                  {`/${item.ipa}/`}
                  {ipaLang ? ` (${ipaLang})` : ''}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {data.audio ? (
        <BrandAudio audio={data.audio} transcriptId={transcriptId} />
      ) : (
        speech && <BrandSpeech speech={speech} transcriptId={transcriptId} />
      )}
      <div className="mt-2 border-t border-[var(--color-border)] pt-2">
        <button
          type="button"
          onClick={() => copy(shareUrl)}
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-primary)]/15"
        >
          <span aria-hidden>{copied ? '✅' : '🔗'}</span>
          {copied ? t('share.copied') : t('brandPronounce.share')}
        </button>
      </div>
    </>
  )
}
