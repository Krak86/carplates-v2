import { describe, expect, it } from 'vitest'

import { decodeYunet, letterbox } from './face-detector.helpers'
import { FACE_INPUT_SIZE } from './face-detector-types'

type Cell = { col: number; row: number; score: number; size: number }

/** Model outputs with the given stride-32 cells filled; a box is centred on its cell, `size` input pixels wide. */
function outputs(cells: Cell[]): Record<string, Float32Array> {
  const grid = FACE_INPUT_SIZE / 32
  const cls = new Float32Array(grid * grid)
  const obj = new Float32Array(grid * grid)
  const bbox = new Float32Array(grid * grid * 4)
  for (const { col, row, score, size } of cells) {
    const i = row * grid + col
    cls[i] = score
    obj[i] = score
    bbox[i * 4 + 2] = bbox[i * 4 + 3] = Math.log(size / 32)
  }
  return { cls_32: cls, obj_32: obj, bbox_32: bbox }
}

describe('decodeYunet', () => {
  it('maps a box out of the letterbox into source pixels', () => {
    // 1280x640 is halved and padded by 160 above and below.
    const [face] = decodeYunet(outputs([{ col: 10, row: 10, score: 0.9, size: 64 }]), letterbox(1280, 640))
    expect([face?.x, face?.y, face?.width, face?.height].map(v => Math.round(v ?? 0))).toEqual([576, 256, 128, 128])
    expect(face?.score).toBeCloseTo(0.9)
  })

  it('drops weak and overlapping boxes and lists the largest face first', () => {
    const faces = decodeYunet(
      outputs([
        { col: 3, row: 3, score: 0.9, size: 64 },
        { col: 4, row: 3, score: 0.8, size: 128 },
        { col: 12, row: 12, score: 0.7, size: 160 },
        { col: 18, row: 2, score: 0.4, size: 200 },
        { col: 3, row: 4, score: 0.6, size: 66 }
      ]),
      letterbox(640, 640)
    )
    const widths = faces.map(f => Math.round(f.width))
    expect(widths[0]).toBe(160)
    expect(widths).toEqual([...widths].sort((a, b) => b - a))
    expect(faces.some(f => Math.round(f.width) === 200)).toBe(false)
  })

  it('keeps one box of two that cover the same face', () => {
    const faces = decodeYunet(
      outputs([
        { col: 5, row: 5, score: 0.9, size: 200 },
        { col: 6, row: 5, score: 0.8, size: 200 }
      ]),
      letterbox(640, 640)
    )
    expect(faces).toHaveLength(1)
    expect(faces[0]?.score).toBeCloseTo(0.9)
  })
})
