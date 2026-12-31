export type TimePoint = { at: number; value: number }

/** Index of the sample closest to `at` in a list ordered by time; -1 for an empty list. */
export function nearestIndex(points: readonly TimePoint[], at: number): number {
  let best = -1
  let distance = Infinity
  points.forEach((point, i) => {
    const d = Math.abs(point.at - at)
    if (d < distance) {
      best = i
      distance = d
    }
  })
  return best
}
