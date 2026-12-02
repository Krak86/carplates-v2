import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import ExportFormatIcon from '@/components/ExportFormatIcon'
import Spinner from '@/components/ui/Spinner'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { ONLINE_ONLY_EXPORT_FORMATS } from '@/lib/export-report'
import type { ExportFormat } from '@/lib/export-report'
import { cn } from '@/lib/cn'

type Props = {
  formats: readonly ExportFormat[]
  formatLabelKey: Readonly<Record<ExportFormat, string>>
  label: string
  pending: boolean
  onPick: (format: ExportFormat) => Promise<boolean>
  className?: string
  /** Icon shown at rest — a floppy disk ("save as") by default, callers with a different primary
   *  action (e.g. a records list export) can swap it for something more specific. */
  icon?: ReactNode
}

const MENU_WIDTH = 220
const VIEWPORT_MARGIN = 16
const COPIED_FEEDBACK_MS = 1600

type Placement = { left: number; top?: number; bottom?: number }

/**
 * Click-to-open menu (not InfoPopover's hover-to-open, since every item here triggers an
 * action rather than just displaying content) offering a clipboard copy plus file downloads.
 * Portaled to `document.body` and positioned from the button's own rect, same rationale as
 * InfoPopover: an ancestor's `overflow-hidden` would otherwise clip the menu.
 */
export default function ExportMenuButton({
  formats,
  formatLabelKey,
  label,
  pending,
  onPick,
  className,
  icon = '💾'
}: Props): ReactNode {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const visibleFormats = online ? formats : formats.filter(format => !ONLINE_ONLY_EXPORT_FORMATS.includes(format))
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const [copied, setCopied] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)
  const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useLayoutEffect(() => (): void => clearTimeout(copiedTimeoutRef.current), [])

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPlacement(null)
      return
    }
    const rect = buttonRef.current.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
    const spaceAbove = rect.top - VIEWPORT_MARGIN
    const openAbove = spaceAbove > spaceBelow && spaceBelow < 260

    let left = rect.right - MENU_WIDTH
    left = Math.min(left, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN)
    left = Math.max(left, VIEWPORT_MARGIN)

    setPlacement({ left, ...(openAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }) })
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    function handlePointerDown(e: PointerEvent): void {
      const target = e.target as Node
      if (buttonRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return (): void => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  // Menu pattern: focus enters the menu on open (first item), arrows / Home / End move between items.
  useEffect(() => {
    if (placement) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [placement])

  function handleMenuKeyDown(e: ReactKeyboardEvent<HTMLDivElement>): void {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    const target =
      e.key === 'ArrowDown'
        ? items[(index + 1) % items.length]
        : e.key === 'ArrowUp'
          ? items[(index - 1 + items.length) % items.length]
          : e.key === 'Home'
            ? items[0]
            : e.key === 'End'
              ? items[items.length - 1]
              : undefined
    if (target) {
      e.preventDefault()
      target.focus()
    } else if (e.key === 'Tab') {
      // The menu is portaled to <body>: Tab would leave from the end of the page, so close and return to the button.
      e.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
    }
  }

  function handleButtonKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>): void {
    if (e.key !== 'ArrowDown') return
    e.preventDefault()
    setOpen(true)
  }

  async function handlePick(format: ExportFormat): Promise<void> {
    setOpen(false)
    buttonRef.current?.focus()
    const ok = await onPick(format)
    if (format === 'clipboard' && ok) {
      setCopied(true)
      clearTimeout(copiedTimeoutRef.current)
      copiedTimeoutRef.current = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onKeyDown={handleButtonKeyDown}
        disabled={pending}
        onClick={() => setOpen(v => !v)}
        className={cn(
          'inline-flex shrink-0 items-center text-base text-[var(--color-primary)] disabled:cursor-wait disabled:opacity-60',
          className
        )}
      >
        {pending ? <Spinner /> : <span aria-hidden>{copied ? '✅' : icon}</span>}
        <span className="sr-only" aria-live="polite">
          {copied ? t('share.copied') : ''}
        </span>
      </button>

      {open &&
        placement &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            tabIndex={-1}
            aria-label={label}
            onKeyDown={handleMenuKeyDown}
            style={{ left: placement.left, top: placement.top, bottom: placement.bottom, width: MENU_WIDTH }}
            className="fixed z-50 max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-sm shadow-lg"
          >
            {visibleFormats.map(format => (
              <button
                key={format}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => void handlePick(format)}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-[var(--color-border)]/40"
              >
                <ExportFormatIcon format={format} />
                {t(formatLabelKey[format])}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  )
}
