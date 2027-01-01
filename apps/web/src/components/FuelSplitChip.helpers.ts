/** "8.4" when both ends agree, else "8.4–9.8". */
export function formatRange(min: number, max: number): string {
  return min === max ? min.toFixed(1) : `${min.toFixed(1)}–${max.toFixed(1)}`
}
