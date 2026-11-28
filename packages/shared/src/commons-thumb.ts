/** Standard Wikimedia thumbnail widths; other sizes are rejected on hotlinks, so only these are ever requested. */
const THUMB_HOST = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//
const THUMB_FILE = /^\d+px-(.+)$/

/** Width of the small strip thumbnails (shown at 64 px, so 250 covers a 3x screen). */
export const STRIP_THUMB_WIDTH = 250

/** Width of the hero photo: 960 is the standard step above a 412 px phone at 1.75x (~720 device px); the 1280 file is ~40% bigger. */
export const HERO_THUMB_WIDTH = 960

/**
 * A smaller rendition of a Commons/Wikipedia thumbnail URL (`…/thumb/a/ab/File.jpg/1280px-File.jpg` →
 * `…/250px-File.jpg`). Any other URL (our own copy, a non-thumbnail path) is returned untouched, so it is always safe to call.
 */
export function commonsThumbUrl(url: string, width: number = STRIP_THUMB_WIDTH): string {
  // String scans instead of one regex with two `.*` runs (backtracked quadratically, CodeQL js/polynomial-redos).
  // Vulnerability (ReDoS, CWE-1333): `…\/.*\/thumb\/.+\/…` on a long URL with many `/` and no `/thumb/` retries each `.*`
  // against each `.+` (O(n²)); the `url` can come from stored Wikipedia rows. Same class as CVE-2020-28469 (glob-parent) and
  // CVE-2017-18214 (moment).
  const host = THUMB_HOST.exec(url)
  if (!host) return url
  const queryAt = url.indexOf('?')
  const path = queryAt === -1 ? url : url.slice(0, queryAt)
  const query = queryAt === -1 ? '' : url.slice(queryAt)
  const slash = path.lastIndexOf('/')
  const dir = path.slice(0, slash + 1)
  const thumbAt = dir.indexOf('/thumb/', host[0].length - 1)
  const name = THUMB_FILE.exec(path.slice(slash + 1))?.[1]
  // `/thumb/` then at least one character, then the closing slash of the directory.
  if (thumbAt === -1 || dir.length - (thumbAt + 7) < 2 || !name) return url
  return `${dir}${width}px-${name}${query}`
}
