/** Where a key moves the focus in a row of `count` map dots (one Tab stop, arrows inside); null when the key is not a move. */
export function stepIndex(key: string, index: number, count: number): number | null {
  if (count <= 0) return null
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return Math.min(index + 1, count - 1)
    case 'ArrowLeft':
    case 'ArrowUp':
      return Math.max(index - 1, 0)
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

/** Leaflet draws a circle marker as an SVG path: not focusable, no role. This makes the dots one roving Tab stop (arrows,
 *  Home/End move, Enter/Space open the popup) with a text name each. `onFocusDot` lets the map follow the focus. */
export function makeDotsKeyboardReachable(
  dots: ReadonlyArray<{ el: Element | undefined; label: string; open: () => void }>,
  onFocusDot: (index: number) => void
): void {
  const stops = dots.flatMap(d => (d.el ? [{ ...d, el: d.el }] : []))
  stops.forEach((stop, i) => {
    stop.el.setAttribute('tabindex', i === 0 ? '0' : '-1')
    stop.el.setAttribute('role', 'button')
    stop.el.setAttribute('aria-label', stop.label)
    stop.el.addEventListener('focus', () => {
      for (const other of stops) other.el.setAttribute('tabindex', other === stop ? '0' : '-1')
      onFocusDot(i)
    })
    stop.el.addEventListener('keydown', event => {
      const key = (event as KeyboardEvent).key
      if (key === 'Enter' || key === ' ') {
        event.preventDefault()
        event.stopPropagation()
        stop.open()
        return
      }
      const next = stepIndex(key, i, stops.length)
      if (next === null) return
      // Leaflet pans the map on arrow keys from the container: the dots keep them
      event.preventDefault()
      event.stopPropagation()
      ;(stops[next]?.el as SVGElement | undefined)?.focus()
    })
  })
}
