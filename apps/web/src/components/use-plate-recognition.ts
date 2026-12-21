import { useEffect, useReducer, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { UPLOAD_LIMITS, normalizePlate } from '@carplates/shared'
import type {
  PhotoMeta,
  PhotoModelCar,
  PhotoServerStep,
  PhotoVehicle,
  PlateCandidate,
  ShareMetaResponse
} from '@carplates/shared'

import { ApiError, recognizeModel, recognizePlate, recognizeVin, shareImageUrl } from '@/lib/api'
import { shrinkImage } from '@/lib/image'
import { initialPhotoProgress, photoProgressReducer } from '@/components/photo-progress'
import type { PhotoProgress, PhotoProgressEvent } from '@/components/photo-progress'
import { readPhotoMeta } from '@/lib/photo-meta'
import { readVinBarcode } from '@/lib/vin-barcode'

const DISMISS_REVOKE_MS = 600

export type PhotoThumbnail = {
  url: string
  /** Plate/VIN values this photo is considered relevant to — the recognized plate, plus any linked VIN/plate discovered while viewing a connected page. */
  connected: Set<string>
  /** All plate reads for this photo, best first — the first one is what we navigated to. */
  candidates: PlateCandidate[]
  /** EXIF capture date/GPS from the original file, when it had any. */
  meta: PhotoMeta | null
  /** What the photo was submitted for: VIN photos skip the date/GPS info and plate-specific warnings. */
  mode: 'plate' | 'vin'
  /** True once the recognize request has succeeded or failed (vs. still in flight). */
  settled: boolean
  /** The picked file, for "Share" (shrunk on use); null for a photo opened from a shared link. */
  file: File | null
  /** The plate was read from a registration certificate (name/address on it): the photo is never shareable. */
  fromDocument: boolean
  /** The car the ALPR saw around each plate (matched to a candidate by its plate box); empty when the check is off. */
  vehicles: PhotoVehicle[]
  /** "Looks like" cars for a plate photo that had no readable plate (best-effort, empty when the feature is off or nothing was clear). */
  modelCars: PhotoModelCar[]
  /** Opened from someone's shared link: shown as is, nothing was recognized here. */
  shared: boolean
  /** Seconds from pick to the plate read / to the model guess; null while there is no result (nothing to time). */
  plateSecs: number | null
  modelSecs: number | null
}

type UsePlateRecognitionParams = {
  /** The plate/VIN currently shown by the route, or null when there isn't one. */
  currentValue: string | null
  /** The counterpart value discovered from the current page's data (a plate's linked VIN, or a VIN's linked plate), once known. */
  linkedValue: string | null
}

type UsePlateRecognition = {
  recognize: (file: File) => void
  recognizeVin: (file: File) => void
  /** Fills the photo state from a shared link's metadata (no recognition) and keeps the route on its plate. */
  openShared: (token: string, meta: ShareMetaResponse) => void
  isPending: boolean
  /** Where the running (or just finished) recognition is: drives the step list under the photo. */
  progress: PhotoProgress
  errorKey: string | null
  photo: PhotoThumbnail | null
  dismissPhoto: () => void
  selectCandidate: (plate: string) => void
}

type Job = { file: File; mode: 'plate' | 'vin' }
type Notify = (event: PhotoProgressEvent) => void
type Reads = { values: string[]; candidates: PlateCandidate[]; fromDocument?: boolean; vehicles?: PhotoVehicle[] }

/** A VIN barcode is read on-device when the browser can; otherwise the photo goes to the server OCR. */
async function readVin(file: File, signal: AbortSignal, notify: Notify): Promise<Reads> {
  const barcode = await readVinBarcode(file)
  if (barcode) return { values: [barcode], candidates: [] }
  const shrunk = await shrinkImage(file, UPLOAD_LIMITS.recognizePhoto)
  notify({ type: 'step', step: 'upload' })
  const res = await recognizeVin(shrunk, signal, uploadHandlers(notify))
  // VIN reads reuse the plate-candidate shape (key = the VIN), so the photo outlines and the "also found" chips just work.
  const candidates: PlateCandidate[] = res.candidates.map(c => ({
    plate: c.vin,
    raw: c.vin,
    score: c.score,
    ...(c.box ? { box: c.box } : {})
  }))
  return { values: candidates.map(c => c.plate), candidates }
}

// The whole photo goes to the server, which tiles it for small plates. Uploading only on-device crops was tried and
// dropped: it lost plates the detector misses (docs/plan-done.md "Photo search: on-device plate crops").
async function readPlate(
  file: File,
  signal: AbortSignal,
  notify: Notify,
  onNoPlate: (cars: PhotoModelCar[]) => void
): Promise<Reads> {
  const shrunk = await shrinkImage(file, UPLOAD_LIMITS.recognizePhoto)
  notify({ type: 'step', step: 'upload' })
  let res: Awaited<ReturnType<typeof recognizePlate>>
  try {
    res = await recognizePlate(shrunk, signal, uploadHandlers(notify), onServerStep(notify))
  } catch (error) {
    // No plate: try to say what the car looks like. Never fails the recognition (503 = feature off, errors = no cards).
    if (error instanceof ApiError && error.status === 404) {
      notify({ type: 'step', step: 'cars' })
      onNoPlate(
        await recognizeModel(shrunk, signal, undefined, onServerStep(notify)).then(
          r => r.cars,
          () => []
        )
      )
    }
    throw error
  }
  return {
    values: res.candidates.map(c => c.plate),
    candidates: res.candidates,
    fromDocument: res.fromDocument,
    vehicles: res.vehicles
  }
}

/** Upload % while the body goes out; once it is out the server step starts (a no-progress browser still reaches it at 100). */
function uploadHandlers(notify: Notify): (pct: number) => void {
  return pct => {
    notify({ type: 'upload', pct })
    if (pct >= 100) notify({ type: 'step', step: 'server' })
  }
}

/** Steps the server streams (`?progress=1`) go straight to the progress reducer. */
const onServerStep =
  (notify: Notify) =>
  (step: PhotoServerStep): void =>
    notify({ type: 'step', step })

function errorKeyFor(error: Error | null, mode: Job['mode']): string | null {
  if (!error) return null
  if (!(error instanceof ApiError)) return 'recognize.error'
  switch (error.status) {
    case 404:
      return mode === 'vin' ? 'recognize.noVin' : 'recognize.noPlate'
    case 400:
      return 'recognize.badImage'
    case 413:
      return 'recognize.tooLarge'
    case 429:
      return 'recognize.rateLimited'
    case 503:
      return 'recognize.unavailable'
    default:
      return 'recognize.error'
  }
}

export function usePlateRecognition({ currentValue, linkedValue }: UsePlateRecognitionParams): UsePlateRecognition {
  const navigate = useNavigate()
  const [photo, setPhoto] = useState<PhotoThumbnail | null>(null)
  const photoRef = useRef(photo)
  // Latest photo for the dismiss handler and the unmount cleanup; written after commit, not during render.
  useEffect(() => {
    photoRef.current = photo
  })
  const abortRef = useRef<AbortController | null>(null)
  const [progress, notify] = useReducer(photoProgressReducer, initialPhotoProgress)
  const startedAtRef = useRef(0)
  const secsSinceStart = (): number => Math.max(1, Math.round((performance.now() - startedAtRef.current) / 1000))

  const { mutate, reset, isPending, error, variables } = useMutation({
    mutationFn: async ({ file, mode }: Job) => {
      abortRef.current = new AbortController()
      const { signal } = abortRef.current
      return mode === 'vin'
        ? readVin(file, signal, notify)
        : readPlate(file, signal, notify, modelCars => {
            const modelSecs = modelCars.length > 0 ? secsSinceStart() : null
            setPhoto(prev => (prev ? { ...prev, modelCars, modelSecs } : prev))
          })
    },
    onSuccess: data => {
      const top = data.values[0]
      notify({ type: 'done' })
      if (!top) return
      setPhoto(prev =>
        prev
          ? {
              ...prev,
              connected: new Set([...prev.connected, ...data.values]),
              candidates: data.candidates,
              fromDocument: data.fromDocument === true,
              vehicles: data.vehicles ?? [],
              plateSecs: secsSinceStart(),
              settled: true
            }
          : prev
      )
      void navigate(`/${encodeURIComponent(top)}`, { viewTransition: true })
    },
    onError: error => {
      notify({ type: error instanceof DOMException && error.name === 'AbortError' ? 'abort' : 'error' })
      setPhoto(prev => (prev ? { ...prev, settled: true } : prev))
    }
  })

  const start = (file: File, mode: Job['mode']): void => {
    // Drop the previous result and input: the route goes back to idle until the new photo resolves.
    void navigate('/', { viewTransition: true })
    notify({ type: 'start' })
    startedAtRef.current = performance.now()
    setPhoto(prev => {
      if (prev) URL.revokeObjectURL(prev.url)
      return {
        plateSecs: null,
        modelSecs: null,
        url: URL.createObjectURL(file),
        connected: new Set(),
        candidates: [],
        meta: null,
        mode,
        settled: false,
        file,
        fromDocument: false,
        vehicles: [],
        modelCars: [],
        shared: false
      }
    })
    if (mode === 'plate') void readPhotoMeta(file).then(meta => setPhoto(prev => (prev ? { ...prev, meta } : prev)))
    mutate({ file, mode })
  }

  const recognize = (file: File): void => start(file, 'plate')
  const recognizeVinPhoto = (file: File): void => start(file, 'vin')

  const openShared = (token: string, meta: ShareMetaResponse): void => {
    setPhoto(prev => {
      if (prev) URL.revokeObjectURL(prev.url)
      return {
        url: shareImageUrl(token),
        connected: new Set([meta.plate, ...meta.candidates.map(c => c.plate)]),
        candidates: meta.candidates,
        meta: null,
        mode: 'plate',
        settled: true,
        file: null,
        fromDocument: false,
        vehicles: [],
        modelCars: [],
        plateSecs: null,
        modelSecs: null,
        shared: true
      }
    })
  }

  const selectCandidate = (plate: string): void => {
    void navigate(`/${encodeURIComponent(plate)}`, { viewTransition: true })
  }

  const dismissPhoto = (): void => {
    // Also drops a request still in flight, so a slow recognition can be skipped without reloading.
    abortRef.current?.abort()
    notify({ type: 'abort' })
    // Stay on the current route; the URL is revoked after the fade-out so the image doesn't vanish mid-animation.
    const url = photoRef.current?.url
    if (url) setTimeout(() => URL.revokeObjectURL(url), DISMISS_REVOKE_MS)
    setPhoto(null)
    reset()
  }

  // Keeps the thumbnail only while the current page is (or becomes, via a
  // discovered plate<->VIN link) part of the set this photo is connected to;
  // clears it (and the stale error message with it) once settled and the
  // route navigates somewhere unconnected.
  useEffect(() => {
    // This effect syncs the thumbnail with the router location (an external system) and releases its object URL / mutation state
    // in the same step; deriving it in render would leave those side effects without a home.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reaction to the route changing, with cleanup side effects
    setPhoto(prev => {
      if (!prev) return prev
      // Compare normalized: the route rewrites a plate to its Latin form, the recognizer returns Cyrillic.
      const isIn = (value: string): boolean => {
        const key = normalizePlate(value)
        return Array.from(prev.connected).some(v => normalizePlate(v) === key)
      }
      const isConnected = currentValue != null && isIn(currentValue)
      if (isConnected) {
        if (linkedValue && !isIn(linkedValue)) {
          return { ...prev, connected: new Set(prev.connected).add(linkedValue) }
        }
        return prev
      }
      if (prev.settled) {
        URL.revokeObjectURL(prev.url)
        reset()
        return null
      }
      return prev
    })
  }, [currentValue, linkedValue, reset])

  useEffect(() => {
    return (): void => {
      if (photoRef.current) URL.revokeObjectURL(photoRef.current.url)
    }
  }, [])

  return {
    recognize,
    recognizeVin: recognizeVinPhoto,
    openShared,
    isPending,
    progress,
    errorKey: errorKeyFor(error, variables?.mode ?? 'plate'),
    photo,
    dismissPhoto,
    selectCandidate
  }
}
