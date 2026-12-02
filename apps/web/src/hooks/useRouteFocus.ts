import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

import { isCatalogPath } from '@/components/use-page-share-actions'
import { routeTitleKey, stripTrailingSlash } from '@/hooks/useDocumentTitle'
import { announce } from '@/store/announcer-store'

/** Quiet time after the last `<title>` change before the page name is announced (a lazy route sets it in steps). */
const SETTLE_MS = 300
/** Give up waiting for a title change (a route that never changes it, a failed chunk). */
const MAX_WAIT_MS = 4000

/** `/` and the single-segment plate / VIN path: both render `SearchRoute`, which announces its own search state. */
export const isSearchPath = (pathname: string): boolean => {
  const path = stripTrailingSlash(pathname)
  return path === '/' || (path.split('/').length === 2 && !routeTitleKey(path) && !isCatalogPath(path))
}

/** The page part of `"<app> - <page>"`; the whole title when it has no such separator. */
export const pageNameOf = (title: string): string => title.split(' - ').slice(1).join(' - ') || title

/**
 * After an in-app navigation (WCAG 2.4.3, 4.1.3): focus `<main>` so keyboard and screen-reader users start at the new
 * page, and announce its title once through the shared live region. Skipped on the initial load, on a change of only the
 * query / hash, and between two search results (the input keeps focus, `SearchRoute` announces searching / found).
 */
export function useRouteFocus(): void {
  const { pathname } = useLocation()
  const previous = useRef(pathname)

  useEffect(() => {
    const from = previous.current
    previous.current = pathname
    if (from === pathname || (isSearchPath(from) && isSearchPath(pathname))) return

    document.getElementById('main')?.focus({ preventScroll: true })

    // The title effect of `App` runs after this one, so the title read here is still the previous page's.
    const before = document.title
    let settle: ReturnType<typeof setTimeout> | undefined
    const observer = new MutationObserver(() => {
      clearTimeout(settle)
      settle = setTimeout(() => {
        if (document.title === before) return
        observer.disconnect()
        announce(pageNameOf(document.title))
      }, SETTLE_MS)
    })
    observer.observe(document.head, { childList: true, characterData: true, subtree: true })
    const giveUp = setTimeout(() => observer.disconnect(), MAX_WAIT_MS)
    return () => {
      observer.disconnect()
      clearTimeout(settle)
      clearTimeout(giveUp)
    }
  }, [pathname])
}
