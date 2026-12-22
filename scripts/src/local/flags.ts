/** Tiny argv helpers for the setup / sync CLIs (`--flag`, `--list a,b`, `--list=a,b`). */

export const hasFlag = (argv: readonly string[], name: string): boolean => argv.includes(name)

/** The comma-separated values of `--name a,b` or `--name=a,b` (empty when absent). Repeating the flag adds up. */
export function listFlag(argv: readonly string[], name: string): string[] {
  const out: string[] = []
  argv.forEach((arg, i) => {
    const raw = arg === name ? argv[i + 1] : arg.startsWith(`${name}=`) ? arg.slice(name.length + 1) : undefined
    if (raw === undefined || raw.startsWith('--')) return
    out.push(...raw.split(',').map(s => s.trim()))
  })
  return out.filter(Boolean)
}

/** Checks every value against `allowed`; a typo stops the run before anything starts. */
export function parseChoices<T extends string>(values: readonly string[], allowed: readonly T[], flag: string): T[] {
  const isAllowed = (v: string): v is T => (allowed as readonly string[]).includes(v)
  const unknown = values.filter(v => !isAllowed(v))
  if (unknown.length) throw new Error(`${flag}: unknown "${unknown.join('", "')}" (allowed: ${allowed.join(', ')})`)
  return values.filter(isAllowed)
}

/** Flags every CLI of this folder accepts; `--help` and unknown flags are caught by `assertKnownFlags`. */
export function assertKnownFlags(argv: readonly string[], known: readonly string[]): void {
  const unknown = argv.filter(a => a.startsWith('--') && !known.includes(a.split('=')[0] ?? a))
  if (unknown.length) throw new Error(`unknown flag ${unknown.join(', ')} (known: ${known.join(', ')})`)
}
