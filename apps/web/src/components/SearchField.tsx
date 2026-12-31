import { Suspense, lazy, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { denormalizePlate, isUaPlate } from '@carplates/shared'

import InfoPopover from '@/components/InfoPopover'
import SearchButtonsPlaceholder from '@/components/SearchButtonsPlaceholder'
import { SEMANTIC_QUERY_PARAM, isFreeTextQuery } from '@/components/semantic/helpers'
import { useIdleReady } from '@/hooks/useIdleReady'
import { useSearchFocus } from '@/hooks/useSearchFocus'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'

const SearchButtons = lazy(() => import('@/components/SearchButtons'))
const VoiceButton = lazy(() => import('@/components/voice/VoiceButton'))

// Same footprint as the real row (tiles on phones, one pill row from `sm`), so loading it in causes no shift.
const BUTTONS_ROW_CLASS = 'flex min-h-[3.4rem] justify-center gap-1.5 sm:min-h-8'

type Props = {
  initialValue?: string
  autoFocus?: boolean
  /** Shows the line under the field that says text other than a plate / VIN works too (idle home page). */
  showHint?: boolean
  isRecognizing: boolean
  onPickPhoto: (file: File) => void
  onPickVinPhoto: (file: File) => void
}

export default function SearchField({
  initialValue = '',
  autoFocus = true,
  showHint = false,
  isRecognizing,
  onPickPhoto,
  onPickVinPhoto
}: Props): ReactNode {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const idle = useIdleReady()
  const focus = useSearchFocus(idle)
  const [value, setValue] = useState(initialValue)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  // The route's query changed (home, plate -> VIN, photo recognition landing on a plate…):
  // reset the input to it, dropping whatever was typed. Derived during render, not an effect.
  const [syncedValue, setSyncedValue] = useState(initialValue)
  if (syncedValue !== initialValue) {
    setSyncedValue(initialValue)
    setValue(initialValue)
  }

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault()
    const q = value.trim()
    if (!q) return
    // Words (a model, a topic) go to the semantic fallback on the home page; plates / VINs keep their path.
    if (isFreeTextQuery(q)) {
      navigate(`/?${new URLSearchParams({ [SEMANTIC_QUERY_PARAM]: q })}`, { viewTransition: true })
      return
    }
    // A UA plate typed in Cyrillic goes into the URL in Latin, so a copied address bar link matches the share links.
    const target = isUaPlate(q) ? denormalizePlate(q) : q
    navigate(`/${encodeURIComponent(target)}`, { viewTransition: true })
  }

  return (
    <div className="search-vt flex w-full flex-col gap-1">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="group relative min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setAdvancedOpen(open => !open)}
            aria-expanded={advancedOpen}
            aria-controls="advanced-search-link"
            aria-label={t('search.advancedToggle')}
            className="absolute inset-y-0 left-0 flex w-9 items-center justify-center rounded-l-lg text-[var(--color-muted)] hover:text-[var(--color-primary)]"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className={cn(
                'h-5 w-5 transition-transform duration-300 motion-reduce:transition-none',
                advancedOpen && 'rotate-45'
              )}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <input
            name="carplate-search-query"
            value={value}
            onChange={e => setValue(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
            aria-describedby="search-hint"
            autoFocus={autoFocus}
            autoComplete="on"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className={cn(
              'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] py-2 pr-9 pl-9 focus:border-[var(--color-primary)]',
              // Room for the microphone beside the clear button, which only shows with text.
              value && 'group-has-[[data-voice]]:pr-16',
              (focus === 'plate' || focus === 'vin') && 'search-focus'
            )}
          />
          <span id="search-hint" className="sr-only">
            {t('search.hint')}
          </span>
          {/* Loaded after the first paint; renders nothing without a speech service, so the field keeps its width. */}
          {idle && online && (
            // Takes the clear button's place while the field is empty.
            <span className={cn('absolute inset-y-0 flex items-center', value ? 'right-9' : 'right-1')}>
              <Suspense fallback={null}>
                {/* Speech only fills the field: the visitor checks it and presses Search. */}
                <VoiceButton onText={({ query, text }) => setValue(query ?? text.replace(/[.…]+$/, ''))} />
              </Suspense>
            </span>
          )}
          <button
            type="button"
            onClick={() => setValue('')}
            inert={!value}
            aria-label={t('search.clear')}
            title={t('search.clear')}
            className={cn(
              'absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-[var(--color-muted)] transition-opacity duration-200 hover:text-[var(--color-primary)] motion-reduce:transition-none',
              value ? 'opacity-100' : 'pointer-events-none opacity-0'
            )}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-[var(--color-primary)] px-4 py-2 font-medium text-[var(--color-primary-fg)] hover:opacity-90"
        >
          {t('search.button')}
        </button>
      </form>
      {showHint && (
        <div className="flex items-center justify-center gap-1 text-sm text-[var(--color-muted)]">
          {t('search.semantic.hint')}
          <InfoPopover label={t('search.semantic.helpLabel')} title={t('search.semantic.helpTitle')}>
            <p>{t('search.semantic.helpBody')}</p>
          </InfoPopover>
        </div>
      )}
      <div
        id="advanced-search-link"
        inert={!advancedOpen}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none',
          advancedOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <Link
            viewTransition
            to="/advanced-search"
            className="text-sm text-[var(--color-primary)] underline hover:no-underline"
          >
            {t('advancedSearch.viewLink')}
          </Link>
        </div>
      </div>
      <div className={BUTTONS_ROW_CLASS}>
        {!idle && <SearchButtonsPlaceholder />}
        {idle && (
          <Suspense fallback={<SearchButtonsPlaceholder />}>
            <SearchButtons
              isRecognizing={isRecognizing}
              online={online}
              focus={focus}
              onPickPhoto={onPickPhoto}
              onPickVinPhoto={onPickVinPhoto}
            />
          </Suspense>
        )}
      </div>
    </div>
  )
}
