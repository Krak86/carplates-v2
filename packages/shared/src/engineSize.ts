/**
 * Registry model strings carry the engine size after the nameplate ("a4 1.8", "corolla 1.33l"). Found with one linear scan:
 * the regexes this replaces (`\s+\d\.\d.*$`, lazy `.*?` before it) backtracked quadratically on long whitespace runs
 * (CodeQL js/polynomial-redos).
 *
 * Vulnerability (ReDoS, CWE-1333): `/^(.*?[a-z0-9])\s+\d\.\d.*$/` on `'a' + ' '.repeat(n)` (no figure) tries every split of
 * the lazy `.*?` against every `\s+` length: O(n²), so a few hundred KB of spaces blocks the thread. Same class as
 * CVE-2021-3807 (ansi-regex) and CVE-2022-25883 (semver). Registry strings are short today, but they come from imports.
 */

const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
const isSpace = (c: string | undefined): boolean => c !== undefined && c.trim() === ''

/**
 * Index where the whitespace run before the first ` d.d` engine figure starts, or -1. With `before`, the character just ahead
 * of that run must match it (a later figure is tried otherwise).
 */
export function engineSizeStart(text: string, before?: RegExp): number {
  for (let j = 1; j + 2 < text.length; j++) {
    if (!isDigit(text[j]) || text[j + 1] !== '.' || !isDigit(text[j + 2]) || !isSpace(text[j - 1])) continue
    let k = j - 1
    while (k > 0 && isSpace(text[k - 1])) k--
    if (!before || (k > 0 && before.test(text[k - 1]!))) return k
  }
  return -1
}

/** The text without a trailing engine figure ("a4 1.8" → "a4"); unchanged when there is none. */
export function withoutEngineSize(text: string): string {
  const at = engineSizeStart(text)
  return at === -1 ? text : text.slice(0, at)
}
