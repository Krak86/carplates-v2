import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useCardMotion } from '@/hooks/useCardMotion'

function Card({ tilt, max }: { tilt: boolean; max?: number }): ReactNode {
  const ref = useCardMotion<HTMLDivElement>(tilt, max)
  return <div ref={ref} data-testid="card" />
}

function mockReducedMotion(matches: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  )
}

function movePointerOverCard(card: HTMLElement): void {
  card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 90, clientY: 10 }))
}

afterEach(() => vi.unstubAllGlobals())

describe('useCardMotion tilt', () => {
  it('scales the swing with maxTiltDeg', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<Card tilt max={18} />)
    movePointerOverCard(getByTestId('card'))
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).toBe('14.40deg')
  })

  it('defaults to a 1 degree swing so the result cards stay subtle', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<Card tilt />)
    movePointerOverCard(getByTestId('card'))
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).toBe('0.80deg')
    expect(getByTestId('card').style.getPropertyValue('--glow-x')).toBe('90%')
  })

  it('tilts when enabled and motion is allowed', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<Card tilt />)
    movePointerOverCard(getByTestId('card'))
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).not.toBe('')
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).not.toBe('0deg')
  })

  it('never tilts under prefers-reduced-motion, even when the toggle is on', () => {
    mockReducedMotion(true)
    const { getByTestId } = render(<Card tilt />)
    movePointerOverCard(getByTestId('card'))
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).toBe('')
    expect(getByTestId('card').style.getPropertyValue('--tilt-x')).toBe('')
  })

  it('stays flat when the toggle is off', () => {
    mockReducedMotion(false)
    const { getByTestId } = render(<Card tilt={false} />)
    movePointerOverCard(getByTestId('card'))
    expect(getByTestId('card').style.getPropertyValue('--tilt-y')).toBe('0deg')
  })
})
