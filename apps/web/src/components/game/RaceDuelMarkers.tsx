import type { ReactNode } from 'react'

type Racer = { km: number; color: string }

type Props = {
  you: Racer
  opponent: Racer
  /** The race distance in km. */
  total: number
}

const share = (km: number, total: number): number => Math.max(0, Math.min(1, km / total)) * 100

/** Two dots on a progress bar (position: relative parent, any height): each racer's place on the way to the finish, in their car colour. */
export default function RaceDuelMarkers({ you, opponent, total }: Props): ReactNode {
  return (
    <>
      {[opponent, you].map((racer, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${share(racer.km, total)}%`, backgroundColor: racer.color }}
        />
      ))}
    </>
  )
}
