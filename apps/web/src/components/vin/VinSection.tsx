import type { ReactNode } from 'react'

type Props = {
  icon: string
  title: string
  children: ReactNode
}

export default function VinSection({ icon, title, children }: Props): ReactNode {
  return (
    <section className="mt-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-base font-semibold">
        <span aria-hidden>{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}
