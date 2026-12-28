import 'server-only'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { ConsoleHeader } from '@/components/console-header'
import { CurationError, CurationSkeleton, CurationView } from '@/components/curation'
import type { CurationQueue } from '@/lib/curation'
import { getCurationQueue } from '@/lib/curation-data'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Curation' }

export default function CurationPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Checking your session...</p>}>
        <Curation />
      </Suspense>
    </main>
  )
}

/** Session first, then the cached queue: the admin data must never be part of the static shell (same pattern as the dashboard). */
async function Curation() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  return (
    <>
      <ConsoleHeader email={user.email} current="curation" />
      <Suspense fallback={<CurationSkeleton />}>
        <Queue />
      </Suspense>
    </>
  )
}

/** The cached read (shared by every admin, see `getCurationQueue`); a failure shows the error card and is logged without the cause's details. */
async function Queue() {
  let queue: CurationQueue
  try {
    queue = await getCurationQueue()
  } catch (error) {
    console.error('console curation queue failed:', error instanceof Error ? error.message : 'unknown error')
    return <CurationError />
  }
  return <CurationView queue={queue} />
}
