import { clearLocalModels } from '@/lib/local-models'
import { clearCachedImages, queryPersister } from '@/lib/offline-storage'
import { notifySavedChanged } from '@/lib/saved-events'

// Must match DB_NAME in history-db / favorites-db / compare-db / offline-storage / fun-cards/photo-db (the card photo).
export const DEVICE_DATABASES = [
  'carplates.history',
  'carplates.favorites',
  'carplates.compare',
  'carplates.offline',
  'carplates.fun-cards'
] as const

function deleteDatabase(name: string): Promise<void> {
  return new Promise(resolve => {
    try {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = (): void => resolve()
      req.onerror = (): void => resolve()
      // Another tab still holds the database open: the delete finishes once it closes, do not hang sign-out on it.
      req.onblocked = (): void => resolve()
    } catch {
      resolve()
    }
  })
}

/**
 * Wipes what this device kept locally: history, favorites, saved comparisons, the offline query cache, cached images and the
 * downloaded on-device AI models (translation, hero depth; the hero 3D effect turns off with them).
 * The databases are dropped, not tombstoned: a tombstone would sync as a deletion and erase the account's data on the
 * server, whereas dropping keeps it there for the next sign-in. Never throws (private mode / disabled storage).
 */
export async function clearDeviceData(): Promise<void> {
  await queryPersister.removeClient()
  await Promise.all(DEVICE_DATABASES.map(deleteDatabase))
  await clearCachedImages().catch(() => undefined)
  await clearLocalModels()
  notifySavedChanged()
}
