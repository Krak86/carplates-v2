import { getOne, openDb, runTx } from '@/lib/idb'

import type { CropRect, PhotoAdjust, PhotoBackground } from './types'

// Must match DEVICE_DATABASES in lib/clear-device-data.ts. The photo never leaves this device (no sync, no upload).
const DB_NAME = 'carplates.fun-cards'
const DB_VERSION = 1
const STORE = 'photo'
const RECORD_ID = 'photo'

/** The (already downscaled) photo plus how it is cropped and lit. */
export type SavedPhoto = {
  id: typeof RECORD_ID
  blob: Blob
  area: CropRect
  adjust: PhotoAdjust
  /** Id of the bundled avatar the photo came from (absent for an upload): lets a share link carry the choice. */
  avatar?: string
  /** Absent = the original background (also every record saved before the choice existed). */
  background?: PhotoBackground
}

export async function loadSavedPhoto(): Promise<SavedPhoto | undefined> {
  try {
    const db = await openDb(DB_NAME, DB_VERSION, STORE)
    return await getOne<SavedPhoto>(db, STORE, RECORD_ID)
  } catch {
    return undefined
  }
}

export async function savePhoto(photo: Omit<SavedPhoto, 'id'>): Promise<void> {
  try {
    const db = await openDb(DB_NAME, DB_VERSION, STORE)
    await runTx(db, STORE, 'readwrite', store => {
      store.put({ id: RECORD_ID, ...photo })
    })
  } catch {
    // Private mode or full storage: the photo simply is not remembered.
  }
}

export async function deleteSavedPhoto(): Promise<void> {
  try {
    const db = await openDb(DB_NAME, DB_VERSION, STORE)
    await runTx(db, STORE, 'readwrite', store => {
      store.delete(RECORD_ID)
    })
  } catch {
    // Nothing stored.
  }
}
