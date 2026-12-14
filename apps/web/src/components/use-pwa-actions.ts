import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

import { capture } from '@/lib/telemetry'

type UsePwaActions = {
  needRefresh: boolean
  offlineReady: boolean
  /** A newer service worker is downloading its precache (not the first install, not yet waiting). */
  updating: boolean
  handleUpdate: () => void
  handleUpdateAndView: () => void
  handleDismiss: () => void
}

// Installed PWAs are exempt from Safari's 7-day storage wipe; persist() also shields them from Chrome eviction.
function requestPersistentStorage(): void {
  void navigator.storage?.persist?.().catch(() => false)
}

// Fires `onDone` when the installing worker settles (installed = waiting for the user, redundant = failed / superseded).
function watchInstalling(worker: ServiceWorker, onDone: () => void): void {
  const handleState = (): void => {
    if (worker.state === 'installing') return
    worker.removeEventListener('statechange', handleState)
    onDone()
  }
  worker.addEventListener('statechange', handleState)
}

export function usePwaActions(): UsePwaActions {
  const [installing, setInstalling] = useState(false)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registration?.addEventListener('updatefound', () => {
        const worker = registration.installing
        // No active worker = the first install, which the "offline ready" notice covers.
        if (!worker || !registration.active) return
        setInstalling(true)
        watchInstalling(worker, () => setInstalling(false))
      })
    }
  })

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) requestPersistentStorage()

    const handleInstalled = (): void => {
      capture('pwa_installed')
      requestPersistentStorage()
    }
    window.addEventListener('appinstalled', handleInstalled)
    return (): void => window.removeEventListener('appinstalled', handleInstalled)
  }, [])

  return {
    needRefresh,
    offlineReady,
    updating: installing && !needRefresh,
    handleUpdate: () => void updateServiceWorker(true),
    // The update reloads the page on the current URL, so point it at /releases first: the reloaded (new) shell lands there.
    handleUpdateAndView: (): void => {
      window.history.pushState(null, '', '/releases')
      void updateServiceWorker(true)
    },
    handleDismiss: (): void => {
      setNeedRefresh(false)
      setOfflineReady(false)
    }
  }
}
