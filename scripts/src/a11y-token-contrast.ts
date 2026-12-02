/**
 * WCAG contrast of the design-token pairs (docs/accessibility-plan.md Step 10): every text / UI pair of `global.css`
 * in light and dark, for the default blue accent and the five picker accents. Reads the sRGB fallback tokens only
 * (top-level `@theme`, `:root[data-theme]` and `:root[data-accent]` blocks, hsl()/#hex), because contrast is checked on the fallback.
 * Run: `pnpm --filter @carplates/scripts a11y:contrast`. Exits 1 when a pair is below its minimum.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

type Rgb = [number, number, number]
type Tokens = Record<string, string>

const CSS_PATH = fileURLToPath(new URL('../../apps/web/src/styles/global.css', import.meta.url))
const ACCENTS = ['blue', 'green', 'orange', 'red', 'violet', 'neutral'] as const

/** Top-level (column 0, outside `@media`) blocks of the stylesheet: selector -> declarations. */
function readBlocks(css: string): Map<string, Tokens> {
  const blocks = new Map<string, Tokens>()
  for (const m of css.matchAll(/^(@theme|:root[^{\n]*?)\s*\{([^}]*)\}/gm)) {
    const sel = (m[1] ?? '').trim()
    const body = m[2] ?? ''
    const tokens = blocks.get(sel) ?? {}
    for (const d of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens[d[1] ?? ''] = (d[2] ?? '').trim()
    blocks.set(sel, tokens)
  }
  return blocks
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = s / 100
  const light = l / 100
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number): number => {
    const k = (n + h / 30) % 12
    return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

function parseColor(value: string, tokens: Tokens): Rgb {
  const v = value.trim()
  const variable = /^var\((--[\w-]+)\)$/.exec(v)
  if (variable) return parseColor(tokens[variable[1] ?? ''] ?? '', tokens)
  const mix = /^color-mix\(in srgb,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/.exec(v)
  if (mix) {
    const w = Number(mix[2]) / 100
    const a = parseColor(mix[1] ?? '', tokens)
    const b = parseColor(mix[3] ?? '', tokens)
    return [0, 1, 2].map(i => (a[i] ?? 0) * w + (b[i] ?? 0) * (1 - w)) as Rgb
  }
  const hsl = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/.exec(v)
  if (hsl) return hslToRgb(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]))
  const hex = /^#([0-9a-f]{6})$/i.exec(v)
  if (hex) {
    const n = parseInt(hex[1] ?? '0', 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  throw new Error(`Unsupported color "${value}"`)
}

/** `fg` at `alpha` over `bg`. */
const over = (fg: Rgb, bg: Rgb, alpha: number): Rgb =>
  [0, 1, 2].map(i => (fg[i] ?? 0) * alpha + (bg[i] ?? 0) * (1 - alpha)) as Rgb

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number): number => {
    const x = c / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}

type Pair = { name: string; min: number; fg: Rgb; bg: Rgb }

function pairsFor(t: Tokens, theme: string): Pair[] {
  const c = (name: string): Rgb => parseColor(t[name] ?? '', t)
  const [bg, surface, border, fg, muted, primary, primaryFg, primaryText, focus] = [
    'bg',
    'surface',
    'border',
    'fg',
    'muted',
    'primary',
    'primary-fg',
    'primary-text',
    'focus'
  ].map(n => c(`--color-${n}`)) as Rgb[]
  const b = bg as Rgb
  const s = surface as Rgb
  const bd = border as Rgb
  const pr = primary as Rgb
  const mutedPanel = over(bd, b, 0.3) // `border/30` rows and panels
  const tint = (alpha: number, base: Rgb): Rgb => over(pr, base, alpha)
  void theme
  return [
    { name: 'fg on bg', min: 4.5, fg: fg as Rgb, bg: b },
    { name: 'fg on surface', min: 4.5, fg: fg as Rgb, bg: s },
    { name: 'muted on bg', min: 4.5, fg: muted as Rgb, bg: b },
    { name: 'muted on surface', min: 4.5, fg: muted as Rgb, bg: s },
    { name: 'muted on border/30 panel', min: 4.5, fg: muted as Rgb, bg: mutedPanel },
    { name: 'primary link text on bg', min: 4.5, fg: pr, bg: b },
    { name: 'primary link text on surface', min: 4.5, fg: pr, bg: s },
    { name: 'primary-fg on primary (buttons)', min: 4.5, fg: primaryFg as Rgb, bg: pr },
    { name: 'primary-text on primary/10 over bg', min: 4.5, fg: primaryText as Rgb, bg: tint(0.1, b) },
    { name: 'primary-text on primary/20 over bg', min: 4.5, fg: primaryText as Rgb, bg: tint(0.2, b) },
    { name: 'primary-text on primary/20 over surface', min: 4.5, fg: primaryText as Rgb, bg: tint(0.2, s) },
    { name: 'focus ring on bg (UI 3:1)', min: 3, fg: focus as Rgb, bg: b },
    { name: 'focus ring on surface (UI 3:1)', min: 3, fg: focus as Rgb, bg: s }
  ]
}

const blocks = readBlocks(readFileSync(CSS_PATH, 'utf8'))
const base = blocks.get('@theme') ?? {}
let failures = 0

for (const theme of ['light', 'dark'] as const) {
  for (const accent of ACCENTS) {
    const tokens: Tokens = { ...base }
    if (theme === 'dark') Object.assign(tokens, blocks.get(":root[data-theme='dark']"))
    if (accent !== 'blue') {
      Object.assign(tokens, blocks.get(`:root[data-accent='${accent}']`))
      if (theme === 'dark') Object.assign(tokens, blocks.get(`:root[data-accent='${accent}'][data-theme='dark']`))
    }
    const bad: string[] = []
    for (const p of pairsFor(tokens, theme)) {
      const r = ratio(p.fg, p.bg)
      if (r < p.min) bad.push(`${p.name} ${r.toFixed(2)} < ${p.min}`)
    }
    failures += bad.length
    process.stdout.write(
      `${theme.padEnd(5)} ${accent.padEnd(7)} ${bad.length ? `FAIL\n    ${bad.join('\n    ')}` : 'ok'}\n`
    )
  }
}

if (failures > 0) {
  process.stdout.write(`${failures} pair(s) below the WCAG minimum\n`)
  process.exitCode = 1
}
