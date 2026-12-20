import type { MediaRef } from './blocks.ts'

/** Responsive `<img>` attributes from a CMS media reference. Never use the original `cover.url` for an `<img>`: uploads are multi-MB. */

/** The widest copy ever used as `src` (the Strapi `large` format); the og:image uses it too. */
export const MAX_IMG_WIDTH = 1000

export type ResponsiveImage = {
  src: string
  /** Only when at least two widths exist. */
  srcset: string | undefined
  /** Only together with `srcset`. */
  sizes: string | undefined
  width: number | undefined
  height: number | undefined
}

type Candidate = { url: string; width: number; height: number | undefined }

const isWidth = (n: number | null | undefined): n is number => typeof n === 'number' && n > 0

export function responsiveImage(media: MediaRef, toUrl: (url: string) => string, sizes: string): ResponsiveImage {
  const original: ResponsiveImage = {
    src: toUrl(media.url),
    srcset: undefined,
    sizes: undefined,
    width: media.width ?? undefined,
    height: media.height ?? undefined
  }
  // A non-image has nothing to resize.
  if (media.mime && !media.mime.startsWith('image/')) return original

  const candidates: Candidate[] = []
  for (const format of Object.values(media.formats ?? {})) {
    if (isWidth(format.width))
      candidates.push({ url: format.url, width: format.width, height: format.height ?? undefined })
  }
  // A small upload has only a thumbnail: the original itself is the best copy when it is not too wide.
  if (candidates.length > 0 && isWidth(media.width) && media.width <= MAX_IMG_WIDTH) {
    candidates.push({ url: media.url, width: media.width, height: media.height ?? undefined })
  }
  candidates.sort((a, b) => a.width - b.width)

  const best = candidates.filter(c => c.width <= MAX_IMG_WIDTH).at(-1) ?? candidates[0]
  if (!best) return original
  const responsive = candidates.length > 1
  return {
    src: toUrl(best.url),
    srcset: responsive ? candidates.map(c => `${toUrl(c.url)} ${c.width}w`).join(', ') : undefined,
    sizes: responsive ? sizes : undefined,
    width: best.width,
    height: best.height
  }
}
