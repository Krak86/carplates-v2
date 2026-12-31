import { useEffect, useMemo, useRef, useState } from 'react'
import { UPLOAD_LIMITS, checkUploadSize } from '@carplates/shared'

import { detectFaces, disposeFaceDetector } from '@/lib/face-detector'
import { disposePhotoMatte, mattePhoto } from '@/lib/photo-matte'
import { hasSubject } from '@/lib/photo-matte.helpers'

import { deleteSavedPhoto, loadSavedPhoto, savePhoto } from './photo-db'
import { centreCrop, faceCrop } from './helpers'
import { autoColorFor, cropForMatte, decodeImage, faceThumb, imageToBlob, makePhotoCanvas } from './photo'
import {
  BACKGROUND_COLOURS,
  DEFAULT_PHOTO_ADJUST,
  type CropRect,
  type PhotoAdjust,
  type PhotoBackground
} from './types'
import { AVATARS, type Avatar } from './avatars/avatars'

const SAVE_DELAY_MS = 500
const MATTE_DELAY_MS = 300

type Source = { blob: Blob; url: string; image: HTMLImageElement }
export type PhotoError = 'type' | 'size' | 'load'
export type Face = { rect: CropRect; thumb: string }
export type FaceStatus = 'idle' | 'detecting' | 'found' | 'none' | 'failed'
export type MatteStatus = 'idle' | 'working' | 'done' | 'none' | 'failed'

/** The matte of one crop (`key`); `alpha` is null when no person was found or the model could not run. */
type Matte = { key: string; alpha: Uint8ClampedArray | null; failed: boolean }

/** The cropper's usual limit; a small face in a group shot raises it. */
const MAX_ZOOM = 5

/** The photo of the licence: source, crop, lighting, the ready canvas for the renderer and its IndexedDB copy. */
/** `sharedAvatar` = the avatar id of a share link: shown as a placeholder instead of a random one (never saved). */
export function usePhotoActions(grayscale: boolean, sharedAvatar?: string | null) {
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
  // Id of the bundled avatar in use (null for an upload): a share link carries it, an upload never leaves the device.
  const [avatarId, setAvatarId] = useState<string | null>(null)
  const [faces, setFaces] = useState<Face[]>([])
  const [faceStatus, setFaceStatus] = useState<FaceStatus>('idle')
  const [background, setBackground] = useState<PhotoBackground>('original')
  const [matte, setMatte] = useState<Matte | null>(null)
  // The face the crop is on; null after the user moves the crop.
  const [activeFace, setActiveFace] = useState<number | null>(null)
  const urlRef = useRef<string | null>(null)
  // Detection is async: a result for a replaced photo is dropped, and it never overrides a crop the user moved.
  const generationRef = useRef(0)
  const movedRef = useRef(false)
  const areaRef = useRef<CropRect | null>(null)
  // Only the avatar the page opened with counts: the restore below runs once.
  const sharedAvatarRef = useRef(sharedAvatar)

  // A matte belongs to one crop of one photo; any other one is out of date.
  const cropKeyOfMatte = source && area ? [source.url, area.x, area.y, area.width, area.height].join(':') : null
  const current = matte && matte.key === cropKeyOfMatte ? matte : null
  const matteStatus: MatteStatus =
    background === 'original' || !cropKeyOfMatte
      ? 'idle'
      : !current
        ? 'working'
        : current.alpha
          ? 'done'
          : current.failed
            ? 'failed'
            : 'none'
  const alpha = background === 'original' ? null : (current?.alpha ?? null)

  // Derived, not stored: the card photo follows the crop, the lighting, the grayscale tick and the background.
  const photo = useMemo(() => {
    if (!source || !area) return null
    const cut = alpha && background !== 'original' ? { alpha, colour: BACKGROUND_COLOURS[background] } : undefined
    return makePhotoCanvas(source.image, area, adjust, grayscale, cut)
  }, [source, area, adjust, grayscale, alpha, background])

  // The model runs in a worker (an external system), once the crop has settled and only when a background is chosen.
  useEffect(() => {
    if (background === 'original' || !source || !area || !cropKeyOfMatte || matte?.key === cropKeyOfMatte) return
    let cancelled = false
    const timer = setTimeout(() => {
      void mattePhoto(cropForMatte(source.image, area)).then(
        result => {
          if (!cancelled) setMatte({ key: cropKeyOfMatte, alpha: hasSubject(result) ? result : null, failed: false })
        },
        () => {
          if (!cancelled) setMatte({ key: cropKeyOfMatte, alpha: null, failed: true })
        }
      )
    }, MATTE_DELAY_MS)
    return (): void => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [background, source, area, cropKeyOfMatte, matte])

  useEffect(() => {
    areaRef.current = area
  }, [area])

  function clearFaces(): void {
    generationRef.current += 1
    movedRef.current = false
    setFaces([])
    setFaceStatus('idle')
    setActiveFace(null)
  }

  function applyCrop(rect: CropRect, face: number | null): void {
    areaRef.current = rect
    setArea(rect)
    setInitialArea(rect)
    setCropKey(key => key + 1)
    setActiveFace(face)
  }

  /** The faces of this photo, or null when the result is stale or detection could not run. */
  async function findFaces(image: HTMLImageElement): Promise<Face[] | null> {
    const generation = generationRef.current
    setFaceStatus('detecting')
    try {
      const found = (await detectFaces(image)).map(({ x, y, width, height }) => {
        const rect = { x, y, width, height }
        return { rect, thumb: faceThumb(image, rect) }
      })
      if (generation !== generationRef.current) return null
      setFaces(found)
      setFaceStatus(found.length > 0 ? 'found' : 'none')
      return found
    } catch {
      if (generation === generationRef.current) setFaceStatus('failed')
      return null
    }
  }

  const cropOn = (image: HTMLImageElement, face: Face): CropRect =>
    faceCrop(face.rect, image.naturalWidth, image.naturalHeight)

  /** After an upload: crop to the largest face, unless the user already moved the crop. */
  async function cropToFirstFace(image: HTMLImageElement): Promise<void> {
    const face = (await findFaces(image))?.[0]
    if (face && !movedRef.current) applyCrop(cropOn(image, face), 0)
  }

  async function open(
    blob: Blob,
    saved?: { area: CropRect; adjust: PhotoAdjust; background?: PhotoBackground },
    placeholder = false,
    avatar: string | null = null
  ): Promise<HTMLImageElement | null> {
    const url = URL.createObjectURL(blob)
    try {
      const image = await decodeImage(url)
      const rect = saved?.area ?? centreCrop(image.naturalWidth, image.naturalHeight)
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = url
      clearFaces()
      setSource({ blob, url, image })
      setArea(rect)
      setInitialArea(rect)
      setCropKey(key => key + 1)
      // A record saved before warmth / saturation existed gets their defaults.
      setAdjust({ ...DEFAULT_PHOTO_ADJUST, ...saved?.adjust })
      // A new upload or avatar keeps the chosen background; a restored record brings its own.
      if (saved) setBackground(saved.background ?? 'original')
      setIsDefault(placeholder)
      setAvatarId(avatar)
      setError(null)
      return image
    } catch {
      URL.revokeObjectURL(url)
      setError('load')
      return null
    }
  }

  // Restore the saved photo once; the URL is revoked when the page goes away.
  useEffect(() => {
    let cancelled = false
    void loadSavedPhoto().then(async saved => {
      if (cancelled) return
      const shared = sharedAvatarRef.current ? AVATARS.find(a => a.id === sharedAvatarRef.current) : undefined
      if (saved && !shared) {
        await open(saved.blob, saved, false, saved.avatar ?? null)
        return
      }
      // Nothing saved (or a share link chose one): show an avatar until the user uploads or picks a photo.
      const avatar = shared ?? AVATARS[Math.floor(Math.random() * AVATARS.length)]
      if (!avatar) return
      try {
        const blob = await imageToBlob(await decodeImage(avatar.src))
        if (!cancelled && urlRef.current === null) await open(blob, undefined, true, avatar.id)
      } catch {
        // The placeholder is optional: no avatar, no error.
      }
    })
    return (): void => {
      cancelled = true
      disposeFaceDetector()
      disposePhotoMatte()
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once; `open` only uses setters and refs
  }, [])

  // IndexedDB is an external system: write the photo and its crop shortly after the last change.
  useEffect(() => {
    if (!source || !area || isDefault) return
    const timer = setTimeout(
      () =>
        void savePhoto({
          blob: source.blob,
          area,
          adjust,
          ...(avatarId ? { avatar: avatarId } : {}),
          ...(background !== 'original' ? { background } : {})
        }),
      SAVE_DELAY_MS
    )
    return (): void => clearTimeout(timer)
  }, [source, area, adjust, isDefault, avatarId, background])

  async function openImage(image: HTMLImageElement, avatar: string | null = null): Promise<HTMLImageElement | null> {
    try {
      return await open(await imageToBlob(image), undefined, false, avatar)
    } catch {
      setError('load')
      return null
    }
  }

  return {
    photo,
    hasPhoto: !!source,
    isDefault,
    avatarId,
    url: source?.url ?? null,
    error,
    crop,
    zoom,
    cropKey,
    initialArea,
    adjust,
    faces,
    faceStatus,
    activeFace,
    background,
    matteStatus,
    setBackground,
    retryMatte: (): void => setMatte(null),
    // Zoom 1 is the biggest 3:4 crop, so a tighter one needs that many times more.
    maxZoom:
      source && initialArea
        ? Math.max(
            MAX_ZOOM,
            Math.ceil(
              (centreCrop(source.image.naturalWidth, source.image.naturalHeight).height / initialArea.height) * 10
            ) / 10
          )
        : MAX_ZOOM,
    setCrop,
    setZoom,
    setArea,
    /** The user dragged, wheeled, pinched or used the zoom slider. */
    markMoved: (): void => {
      movedRef.current = true
      setActiveFace(null)
    },
    setAdjust: (patch: Partial<PhotoAdjust>): void => setAdjust(prev => ({ ...prev, ...patch })),
    upload: async (file: File): Promise<void> => {
      if (!file.type.startsWith('image/')) return setError('type')
      const size = checkUploadSize(file.size, UPLOAD_LIMITS.funCardPhoto)
      if (size === 'too-large') return setError('size')
      if (size === 'too-small') return setError('load')
      const url = URL.createObjectURL(file)
      try {
        const image = await openImage(await decodeImage(url))
        if (image) void cropToFirstFace(image)
      } catch {
        setError('load')
      } finally {
        URL.revokeObjectURL(url)
      }
    },
    pickAvatar: async (avatar: Avatar): Promise<void> => {
      try {
        await openImage(await decodeImage(avatar.src), avatar.id)
      } catch {
        setError('load')
      }
    },
    /** Finds the faces again and crops to the largest one; without any, the centre 3:4. */
    autoCrop: async (): Promise<void> => {
      if (!source) return
      movedRef.current = false
      const generation = generationRef.current
      const face = (await findFaces(source.image))?.[0]
      if (generation !== generationRef.current || movedRef.current) return
      if (face) applyCrop(cropOn(source.image, face), 0)
      else applyCrop(centreCrop(source.image.naturalWidth, source.image.naturalHeight), null)
    },
    pickFace: (index: number): void => {
      const face = faces[index]
      if (source && face) applyCrop(cropOn(source.image, face), index)
    },
    /** One-click colour: looks for faces first, so exposure is judged on the face in the crop. */
    autoColor: async (): Promise<void> => {
      if (!source) return
      const generation = generationRef.current
      const found = faceStatus === 'idle' || faceStatus === 'failed' ? await findFaces(source.image) : faces
      const rect = areaRef.current
      if (generation !== generationRef.current || !rect) return
      // The largest face whose middle is inside the crop.
      const inCrop = found?.find(({ rect: face }) => {
        const x = face.x + face.width / 2
        const y = face.y + face.height / 2
        return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
      })
      const next = autoColorFor(source.image, rect, inCrop?.rect ?? null)
      if (next) setAdjust(next)
    },
    resetColor: (): void => setAdjust(DEFAULT_PHOTO_ADJUST),
    remove: (): void => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
      clearFaces()
      setSource(null)
      setIsDefault(false)
      setAvatarId(null)
      setArea(null)
      setInitialArea(null)
      setAdjust(DEFAULT_PHOTO_ADJUST)
      setBackground('original')
      setMatte(null)
      void deleteSavedPhoto()
    }
  }
}
