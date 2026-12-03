import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { normalizeBody } from '@carplates/shared'
import type { StatsFieldDimension } from '@carplates/shared'

import ColorSwatch from '@/components/ColorSwatch'
import { FUEL_ICON_FALLBACK, getBodyInfo, getFuelIcon, isKnownFuel } from '@/components/ResultCard.helpers'
import { cn } from '@/lib/cn'
import { statsFieldQuery } from '@/lib/queries'

export type FieldInfoDimension = Exclude<StatsFieldDimension, 'year'>

type Props = {
  dimension: FieldInfoDimension
  current: string | null
}

// Grace period before a mouse-leave actually closes the panel — long enough that
// crossing onto the scrollbar or overshooting slightly while moving the pointer
// toward it to scroll doesn't get read as "left".
const HOVER_CLOSE_DELAY_MS = 1000

// Grace period before a mouse-enter actually opens the panel — without it, a fast
// pointer sweep across a row of "?" buttons (e.g. moving top to bottom down the card)
// pops every one of them open in passing. Keyboard focus opens immediately (below) —
// a Tab landing on the button is a deliberate visit, not a passing sweep.
const HOVER_OPEN_DELAY_MS = 400

const PANEL_WIDTH = 544 // w-136
const PANEL_MAX_HEIGHT = 256 // max-h-64
const VIEWPORT_MARGIN = 16

type Placement = { left: number; width: number; top?: number; bottom?: number; maxHeight: number }

type DimensionConfig = {
  // `fuel` and `body` have a per-value icon (keyword-matched, ResultCard.helpers.ts); only
  // `fuel` also has a known/unknown split (its unknown/absent/garbage source markers
  // collapse into one row). `kind`/`color` don't have that classification — plain list.
  getIcon?: (value: string | null | undefined) => string
  // i18n key of a tooltip describing the value (shown on the icon).
  getDescriptionKey?: (value: string | null | undefined) => string | undefined
  isKnown?: (value: string | null | undefined) => boolean
  unknownIcon?: string
}

const DIMENSION_CONFIG: Readonly<Record<FieldInfoDimension, DimensionConfig>> = {
  body: {
    getIcon: value => getBodyInfo(value)?.icon ?? '',
    getDescriptionKey: value => getBodyInfo(value)?.descriptionKey
  },
  kind: {},
  color: {},
  fuel: { getIcon: getFuelIcon, isKnown: isKnownFuel, unknownIcon: FUEL_ICON_FALLBACK }
}

/**
 * "?" info button next to a record's field value. The full breakdown for that field comes
 * from the small /api/stats/field/:dimension endpoint (staleTime: Infinity), fetched
 * — `enabled: <visible>` — the first time it's actually opened.
 *
 * Hovering and clicking are tracked separately (`hovering` vs `pinned`, `visible = either`).
 * A real click always fires `mouseenter` first, so a click handler that *toggles* a single
 * `open` flag re-closes itself on every click (hover opens it, then the click's own toggle
 * flips it straight back off). Pinning keeps the panel open after the pointer leaves —
 * needed for touch, where there is no hover at all, and for the explicit close button (it
 * clears both flags so hovering it while pinned can't keep the panel stuck open).
 */
export default function FieldInfoButton({ dimension, current }: Props): ReactNode {
  const { t } = useTranslation()
  const [hovering, setHovering] = useState(false)
  const [pinned, setPinned] = useState(false)
  const visible = hovering || pinned
  const panelId = useId()
  const containerRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)
  const closeTimeoutRef = useRef<number | null>(null)
  const openTimeoutRef = useRef<number | null>(null)
  const stats = useQuery({ ...statsFieldQuery(dimension), enabled: visible })
  const config = DIMENSION_CONFIG[dimension]
  const fieldLabel = t(`field.${dimension}`)

  function cancelScheduledClose(): void {
    if (closeTimeoutRef.current === null) return
    window.clearTimeout(closeTimeoutRef.current)
    closeTimeoutRef.current = null
  }

  function scheduleClose(): void {
    cancelScheduledClose()
    closeTimeoutRef.current = window.setTimeout(() => setHovering(false), HOVER_CLOSE_DELAY_MS)
  }

  function cancelScheduledOpen(): void {
    if (openTimeoutRef.current === null) return
    window.clearTimeout(openTimeoutRef.current)
    openTimeoutRef.current = null
  }

  function scheduleOpen(): void {
    cancelScheduledOpen()
    openTimeoutRef.current = window.setTimeout(() => setHovering(true), HOVER_OPEN_DELAY_MS)
  }

  useEffect(
    () => (): void => {
      cancelScheduledClose()
      cancelScheduledOpen()
    },
    []
  )

  useEffect(() => {
    if (!pinned) return
    function handlePointerDown(e: PointerEvent): void {
      const target = e.target as Node
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setPinned(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return (): void => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [pinned])

  function handleClose(): void {
    cancelScheduledClose()
    setPinned(false)
    setHovering(false)
  }

  // The panel is portaled to <body> with `fixed` coordinates clamped to the viewport: absolute
  // inside the button's container, a right-aligned 34rem panel overflowed the left screen edge
  // on phones (and any clipping ancestor, e.g. the sidebar, cut it) with no way to scroll to it.
  useLayoutEffect(() => {
    if (!visible || !containerRef.current) {
      setPlacement(null)
      return
    }
    const rect = containerRef.current.getBoundingClientRect()
    const width = Math.min(PANEL_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2)
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - width, window.innerWidth - width - VIEWPORT_MARGIN))
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
    const spaceAbove = rect.top - VIEWPORT_MARGIN
    const openAbove = spaceBelow < PANEL_MAX_HEIGHT && spaceAbove > spaceBelow
    setPlacement({
      left,
      width,
      maxHeight: Math.min(PANEL_MAX_HEIGHT, openAbove ? spaceAbove : spaceBelow),
      ...(openAbove ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom })
    })
  }, [visible])

  // Fixed coordinates come from a one-time measurement, so scrolling elsewhere closes the panel.
  useEffect(() => {
    if (!visible) return
    function handleScroll(e: Event): void {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return
      handleClose()
    }
    // Escape dismisses a hover/focus-opened panel too (WCAG 1.4.13), not only a pinned one.
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') handleClose()
    }
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleClose)
    document.addEventListener('keydown', handleKeyDown)
    return (): void => {
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleClose)
      document.removeEventListener('keydown', handleKeyDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClose is stable enough for this listener's lifetime
  }, [visible])

  // Stats rows carry the plain body name ("КАБРІОЛЕТ"), the card may hold the pre-2021 "-B" spelling.
  const currentValue = dimension === 'body' ? normalizeBody(current) : current
  const isKnown = config.isKnown ?? ((): boolean => true)
  const allRows = stats.data ?? []
  const known = allRows
    .filter(row => isKnown(row.value))
    .map(row => ({
      value: row.value,
      icon: config.getIcon?.(row.value),
      descriptionKey: config.getDescriptionKey?.(row.value),
      totalRows: row.totalRows,
      isCurrent: row.value === currentValue
    }))
    .sort((a, b) => b.totalRows - a.totalRows)
  const unknownTotal = allRows.filter(row => !isKnown(row.value)).reduce((sum, row) => sum + row.totalRows, 0)
  const rows =
    unknownTotal > 0
      ? [
          ...known,
          {
            value: null,
            icon: config.unknownIcon,
            descriptionKey: undefined,
            totalRows: unknownTotal,
            isCurrent: !isKnown(current)
          }
        ]
      : known

  return (
    <>
      <span
        ref={containerRef}
        className="relative inline-flex"
        onMouseEnter={() => {
          cancelScheduledClose()
          scheduleOpen()
        }}
        onMouseLeave={() => {
          cancelScheduledOpen()
          scheduleClose()
        }}
        onFocus={() => {
          cancelScheduledClose()
          cancelScheduledOpen()
          setHovering(true)
        }}
        onBlur={() => {
          cancelScheduledOpen()
          setHovering(false)
        }}
      >
        <button
          type="button"
          aria-label={t('field.info', { field: fieldLabel })}
          aria-expanded={visible}
          aria-controls={visible ? panelId : undefined}
          onClick={() => setPinned(v => !v)}
          className="text-[var(--color-muted)] hover:text-[var(--color-primary)]"
        >
          ❓
        </button>
      </span>

      {/* The py-1 gap (rather than a margin on the panel below) keeps the hoverable
          area contiguous with the button — a margin would leave a dead strip the pointer
          has to cross, which drops the hover state before it ever reaches the panel. */}
      {visible &&
        placement &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            style={{ left: placement.left, top: placement.top, bottom: placement.bottom, width: placement.width }}
            className="fixed z-50 py-1"
            onMouseEnter={() => {
              cancelScheduledClose()
              scheduleOpen()
            }}
            onMouseLeave={() => {
              cancelScheduledOpen()
              scheduleClose()
            }}
          >
            <div
              role="tooltip"
              style={{ maxHeight: placement.maxHeight }}
              className="overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-sm shadow-lg"
            >
              <div className="mb-1 flex items-center justify-between gap-2 px-1.5">
                <span className="font-semibold">{t('field.infoTitle', { field: fieldLabel })}</span>
                <button
                  type="button"
                  aria-label={t('field.infoClose')}
                  onClick={handleClose}
                  className="text-[var(--color-muted)] hover:text-[var(--color-fg)]"
                >
                  ✕
                </button>
              </div>
              {stats.isPending && stats.fetchStatus === 'paused' && (
                <p className="px-1.5 text-[var(--color-muted)]">{t('offline.needsConnection')}</p>
              )}
              {stats.isPending && stats.fetchStatus !== 'paused' && (
                <p className="px-1.5 text-[var(--color-muted)]">{t('result.loading')}</p>
              )}
              {stats.isError && <p className="px-1.5 text-[var(--color-muted)]">{t('result.error')}</p>}
              <ul className="flex flex-col gap-0.5">
                {rows.map(row => (
                  <li
                    key={row.value ?? ''}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded px-1.5 py-1 whitespace-nowrap',
                      row.isCurrent && 'bg-[var(--color-primary)]/15 font-medium'
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      {dimension === 'color' && <ColorSwatch value={row.value} />}
                      {row.icon && (
                        <span aria-hidden title={row.descriptionKey && t(row.descriptionKey)}>
                          {row.icon}
                        </span>
                      )}
                      {row.value || t('field.unknown')}
                    </span>
                    <span className="text-[var(--color-muted)]">{row.totalRows.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
