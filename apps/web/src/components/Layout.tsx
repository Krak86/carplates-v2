import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import BackgroundDevPanel from '@/components/BackgroundDevPanel'
import BackgroundPhotos from '@/components/BackgroundPhotos'
import LoginButton from '@/components/auth/LoginButton'
import BrandLogo from '@/components/BrandLogo'
import LayersButton from '@/components/LayersButton'
import LiveAnnouncer from '@/components/LiveAnnouncer'
import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import MaintenanceBanner from '@/components/MaintenanceBanner'
import MotionPauseButton from '@/components/MotionPauseButton'
import NewsBell from '@/components/NewsBell'
import OfflineBanner from '@/components/OfflineBanner'
import PwaUpdatePrompt from '@/components/PwaUpdatePrompt'
import QuickLinks from '@/components/QuickLinks'
import SharedLayoutPrompt from '@/components/SharedLayoutPrompt'
import SyncBanner from '@/components/SyncBanner'
import RouteProgress from '@/components/RouteProgress'
import { useHeaderVehicleLabel } from '@/components/use-header-vehicle-label'
import { useUserSettingsActions } from '@/components/use-user-settings-actions'
import { useBackgroundMode } from '@/hooks/useBackgroundMode'
import { useApplyLayoutFromUrl } from '@/hooks/useLayoutUrl'
import { useRouteFocus } from '@/hooks/useRouteFocus'
import { useScrolledOnRoute } from '@/hooks/useSideWidgetsVisible'
import { cn } from '@/lib/cn'
import { setTransitionDirection } from '@/lib/view-transition'
import { useUiStore } from '@/store/ui-store'

const loadSidebar = () => import('@/components/Sidebar')
const Sidebar = lazy(loadSidebar)
const LiveBackground = lazy(() => import('@/components/LiveBackground'))
const HASH_SCROLL_MS = 100
const HASH_SCROLL_TRIES = 30

const ScrollButtons = lazy(() => import('@/components/ScrollButtons'))
const ChatLauncher = lazy(() => import('@/components/chat/ChatLauncher'))

type Props = {
  children: ReactNode
}

export default function Layout({ children }: Props): ReactNode {
  const { t } = useTranslation()
  const drawerOpen = useUiStore(s => s.drawerOpen)
  const setDrawerOpen = useUiStore(s => s.setDrawerOpen)
  const zen = useUiStore(s => s.zen)
  const vehicleLabel = useHeaderVehicleLabel()
  const backgroundMode = useBackgroundMode()
  // The scroll buttons' chunk is only fetched once the user first scrolls.
  const hasScrolled = useScrolledOnRoute()
  useUserSettingsActions()
  useApplyLayoutFromUrl()
  useRouteFocus()
  const { pathname, hash } = useLocation()
  // Sidebar is lazy-loaded (not part of the LCP path) — stay unmounted until
  // the first open, then keep mounted so close gets a transition instead of a hard unmount.
  const [hasOpened, setHasOpened] = useState(false)
  // First open: the panel mounts closed, then flips open two frames later so the slide actually transitions.
  const [entered, setEntered] = useState(false)
  const open = drawerOpen && entered

  const prevPathname = useRef(pathname)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)

  // Keyboard: opening moves focus into the menu (it sits after the header in DOM order, so Tab would
  // otherwise skip it), Escape closes it and returns focus to the toggle.
  useEffect(() => {
    if (!open) return
    // The mobile-only row is display:none on desktop, so take the first control that is actually shown.
    const focusFirst = (): void =>
      [...(drawerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
        .find(el => el.checkVisibility())
        ?.focus()
    focusFirst()
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Tab' && !e.shiftKey && e.target === toggleRef.current) {
        // The menu follows the header in DOM order: Tab from the toggle enters it instead of skipping ahead.
        e.preventDefault()
        focusFirst()
        return
      }
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      setDrawerOpen(false)
      toggleRef.current?.focus()
    }
    // Tabbing out of the menu closes it (it is a dimmed overlay, so focus must not wander on behind it).
    const handleFocusIn = (e: FocusEvent): void => {
      const target = e.target as Node
      if (drawerRef.current?.contains(target) || toggleRef.current?.contains(target)) return
      setDrawerOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('focusin', handleFocusIn)
    return (): void => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('focusin', handleFocusIn)
    }
  }, [open, setDrawerOpen])

  useLayoutEffect(() => {
    setTransitionDirection(prevPathname.current, pathname)
    prevPathname.current = pathname
  }, [pathname])

  // Following a plate/VIN link otherwise keeps the old scroll offset — land on the new result's top.
  // A `#id` link (e.g. /read/auctions#world) lands on that element instead; the page is a lazy chunk, so wait for it to render.
  useEffect(() => {
    const id = safeDecode(hash.slice(1))
    if (!id) {
      window.scrollTo({ top: 0 })
      return
    }
    let tries = 0
    const timer = window.setInterval(() => {
      const el = document.getElementById(id)
      if (el) el.scrollIntoView({ block: 'start' })
      if (el || ++tries >= HASH_SCROLL_TRIES) window.clearInterval(timer)
    }, HASH_SCROLL_MS)
    return () => window.clearInterval(timer)
  }, [pathname, hash])

  // Latched: the sidebar stays mounted once the drawer has opened (adjusted during render, not in an effect).
  if (drawerOpen && !hasOpened) setHasOpened(true)

  useEffect(() => {
    if (!hasOpened) return
    let id2 = 0
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setEntered(true))
    })
    return () => {
      cancelAnimationFrame(id1)
      cancelAnimationFrame(id2)
    }
  }, [hasOpened])

  // Warm the lazy chunk shortly after load so the first open doesn't wait on the network.
  useEffect(() => {
    const t = setTimeout(() => void loadSidebar(), 1500)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="flex min-h-full flex-col pb-[env(safe-area-inset-bottom)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[var(--color-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--color-fg)] focus:shadow-lg"
      >
        {t('a11y.skipToContent')}
      </a>
      <LiveAnnouncer />
      <BackgroundPhotos />
      {backgroundMode !== 'images' && (
        <LoadErrorBoundary silent>
          <Suspense fallback={null}>
            <LiveBackground />
          </Suspense>
        </LoadErrorBoundary>
      )}
      <BackgroundDevPanel />
      <header
        hidden={zen}
        className="header-vt sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg)]/50 px-4 py-3 backdrop-blur-md"
      >
        <button
          ref={toggleRef}
          type="button"
          aria-label={t('a11y.siteMenu')}
          aria-expanded={open}
          onClick={() => setDrawerOpen(!drawerOpen)}
          onPointerEnter={() => void loadSidebar()}
          onFocus={() => void loadSidebar()}
          className="rounded-md px-2 py-1 text-xl leading-none hover:bg-[var(--color-surface)]"
        >
          ☰
        </button>
        <Link viewTransition to="/" className="flex shrink-0 items-center gap-2 text-lg font-semibold">
          <img src="/brand-icon.png" alt="" width={28} height={28} className="size-7 rounded-md" />
          {t('app.title')}
        </Link>
        <span className="hidden shrink-0 rounded-full border border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-muted)] lg:inline">
          {t('app.free')}
        </span>
        {vehicleLabel && (
          <span className="flex h-full min-w-0 items-center gap-1.5 text-sm text-[var(--color-muted)]">
            <BrandLogo brand={vehicleLabel.brand} className="self-center" />
            <span className="truncate leading-5">{vehicleLabel.text}</span>
          </span>
        )}
        <LayersButton />
        <MotionPauseButton />
        <NewsBell />
        <LoginButton />
        <RouteProgress />
      </header>

      <OfflineBanner />
      <MaintenanceBanner />
      <SyncBanner />
      <SharedLayoutPrompt />

      <div className="flex flex-1">
        {hasOpened && (
          <>
            <div
              className={cn(
                'fixed inset-0 z-10 bg-black/30 transition-opacity duration-300',
                open ? 'opacity-100' : 'pointer-events-none opacity-0'
              )}
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
            <div
              ref={drawerRef}
              inert={!open}
              className={cn(
                'fixed inset-y-0 top-14 left-0 z-20 w-72 max-w-[85vw] overflow-x-hidden overflow-y-auto transition-transform duration-300 ease-in-out',
                open ? 'translate-x-0' : '-translate-x-full'
              )}
            >
              <LoadErrorBoundary compact>
                <div className="w-full">
                  <Suspense fallback={<div className="w-full border-r border-[var(--color-border)]" />}>
                    <Sidebar />
                  </Suspense>
                </div>
              </LoadErrorBoundary>
            </div>
          </>
        )}
        {/* QuickLinks lives inside the sidebar's row: sticky is bounded by its container, so a footer
            outside it would push the sidebar up under the header at the bottom of the page. */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main id="main" tabIndex={-1} className="page-vt min-w-0 flex-1 p-2 outline-none md:p-8">
            {children}
          </main>

          {!zen && <QuickLinks />}
        </div>
      </div>

      {hasScrolled && !zen && (
        <LoadErrorBoundary silent>
          <Suspense fallback={null}>
            <ScrollButtons />
          </Suspense>
        </LoadErrorBoundary>
      )}
      {/* Shows itself only when GET /api/chat/status says enabled (not in a blocked region / without a key). */}
      <LoadErrorBoundary silent>
        <Suspense fallback={null}>
          <ChatLauncher />
        </Suspense>
      </LoadErrorBoundary>
      <PwaUpdatePrompt />

      {/* Edge-to-edge (viewport-fit=cover): the system nav bar turns transparent, so blur what scrolls under it. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[env(safe-area-inset-bottom)] bg-[var(--color-bg)]/50 backdrop-blur-md"
      />
    </div>
  )
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
