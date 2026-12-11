import { useEffect, useMemo, useRef, useState } from 'react'

import { deleteSavedPhoto, loadSavedPhoto, savePhoto } from './photo-db'
import { decodeImage, imageToBlob, initialCrop, makePhotoCanvas, MAX_UPLOAD_BYTES } from './photo'
import { DEFAULT_PHOTO_ADJUST, type CropRect, type PhotoAdjust } from './types'
import { AVATARS, type Avatar } from './avatars/avatars'

const SAVE_DELAY_MS = 500

type Source = { blob: Blob; url: string; image: HTMLImageElement }
export type PhotoError = 'type' | 'size' | 'load'

/** The photo of the licence: source, crop, lighting, the ready canvas for the renderer and its IndexedDB copy. */
export function usePhotoActions(grayscale: boolean) {
  const [source, setSource] = useState<Source | null>(null)
  // The crop the card uses (pixels of the source) and the one the cropper opens with; `cropKey` remounts the cropper on a new one.
  const [area, setArea] = useState<CropRect | null>(null)
  const [initialArea, setInitialArea] = useState<CropRect | null>(null)
  const [cropKey, setCropKey] = useState(0)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [adjust, setAdjust] = useState<PhotoAdjust>(DEFAULT_PHOTO_ADJUST)
  const [error, setError] = useState<PhotoError | null>(null)
  // True while the photo is the random placeholder avatar: it is not written to IndexedDB, a real choice or upload is.
  const [isDefault, setIsDefault] = useState(false)
  const urlRef = useRef<string | null>(null)

  // Derived, not stored: the card photo follows the crop, the lighting and the grayscale tick.
  const photo = useMemo(
    () => (source && area ? makePhotoCanvas(source.image, area, adjust, grayscale) : null),
    [source, area, adjust, grayscale]
  )

  async function open(blob: Blob, saved?: { area: CropRect; adjust: PhotoAdjust }, placeholder = false): Promise<void> {
    const url = URL.createObjectURL(blob)
    try {
      const image = await decodeImage(url)
      const rect = saved?.area ?? (await initialCrop(image))
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = url
      setSource({ blob, url, image })
      setArea(rect)
      setInitialArea(rect)
      setCropKey(key => key + 1)
      setAdjust(saved?.adjust ?? DEFAULT_PHOTO_ADJUST)
      setIsDefault(placeholder)
      setError(null)
    } catch {
      URL.revokeObjectURL(url)
      setError('load')
    }
  }

  // Restore the saved photo once; the URL is revoked when the page goes away.
  useEffect(() => {
    let cancelled = false
    void loadSavedPhoto().then(async saved => {
      if (cancelled) return
      if (saved) return open(saved.blob, saved)
      // Nothing saved: show a random avatar until the user uploads or picks a photo.
      const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)]
      if (!avatar) return
      try {
        const blob = await imageToBlob(await decodeImage(avatar.src))
        if (!cancelled && urlRef.current === null) await open(blob, undefined, true)
      } catch {
        // The placeholder is optional: no avatar, no error.
      }
    })
    return (): void => {
      cancelled = true
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
    // `open` only uses setters and refs, so running once is right.
  }, [])

  // IndexedDB is an external system: write the photo and its crop shortly after the last change.
  useEffect(() => {
    if (!source || !area || isDefault) return
    const timer = setTimeout(() => void savePhoto({ blob: source.blob, area, adjust }), SAVE_DELAY_MS)
    return (): void => clearTimeout(timer)
  }, [source, area, adjust, isDefault])

  async function openImage(image: HTMLImageElement): Promise<void> {
    try {
      await open(await imageToBlob(image))
    } catch {
      setError('load')
    }
  }

  return {
    photo,
    hasPhoto: !!source,
    isDefault,
    url: source?.url ?? null,
    error,
    crop,
    zoom,
    cropKey,
    initialArea,
    adjust,
    setCrop,
    setZoom,
    setArea,
    setAdjust: (patch: Partial<PhotoAdjust>): void => setAdjust(prev => ({ ...prev, ...patch })),
    upload: async (file: File): Promise<void> => {
      if (!file.type.startsWith('image/')) return setError('type')
      if (file.size > MAX_UPLOAD_BYTES) return setError('size')
      const url = URL.createObjectURL(file)
      try {
        await openImage(await decodeImage(url))
      } catch {
        setError('load')
      } finally {
        URL.revokeObjectURL(url)
      }
    },
    pickAvatar: async (avatar: Avatar): Promise<void> => {
      try {
        await openImage(await decodeImage(avatar.src))
      } catch {
        setError('load')
      }
    },
    /** Re-runs the auto-crop (face when the browser can detect one, else the centre 3:4). */
    autoCrop: async (): Promise<void> => {
      if (!source) return
      const rect = await initialCrop(source.image)
      setArea(rect)
      setInitialArea(rect)
      setCropKey(key => key + 1)
    },
    remove: (): void => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
      setSource(null)
      setIsDefault(false)
      setArea(null)
      setInitialArea(null)
      setAdjust(DEFAULT_PHOTO_ADJUST)
      void deleteSavedPhoto()
    }
  }
}
