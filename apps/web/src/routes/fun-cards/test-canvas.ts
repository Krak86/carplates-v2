import { vi } from 'vitest'

import { WATERMARK_TEXT } from './types'

export type Call = { name: string; args: unknown[] }

/** A recording 2D context: every method is a spy, gradients and image data are inert objects. */
export function recorder(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = []
  const props: Record<string, unknown> = {}
  const ctx = new Proxy(props, {
    get(target, name: string) {
      if (name in target) return target[name]
      return (...args: unknown[]) => {
        calls.push({ name, args })
        if (name === 'createLinearGradient' || name === 'createRadialGradient') return { addColorStop: vi.fn() }
        if (name === 'measureText') return { width: 10 }
        if (name === 'createImageData') {
          const [width, height] = args as [number, number]
          return { width, height, data: new Uint8ClampedArray(width * height * 4) }
        }
        if (name === 'createPattern') return {}
        return undefined
      }
    },
    set(target, name: string, value) {
      target[name] = value
      return true
    }
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls }
}

export const watermarkDrawn = (calls: Call[]): boolean =>
  calls.some(c => c.name === 'fillText' && c.args[0] === WATERMARK_TEXT)

/**
 * jsdom has no canvas: every `<canvas>` gets one shared recording context, `toBlob` yields a PNG blob and
 * `toDataURL` a data URL. Returns the calls of every canvas drawn on since this was set up.
 */
export function stubCanvas(): { calls: Call[] } {
  const { ctx, calls } = recorder()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(((cb: BlobCallback) =>
    cb(new Blob(['png'], { type: 'image/png' }))) as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => 'data:image/png;base64,AAAA')
  return { calls }
}
