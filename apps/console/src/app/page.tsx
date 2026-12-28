import 'server-only'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { ConsoleHeader } from '@/components/console-header'
import { DashboardError, DashboardSkeleton, DashboardView } from '@/components/dashboard'
import type { Dashboard } from '@/lib/dashboard'
import { getDashboard } from '@/lib/dashboard-data'
import { getSessionUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Dashboard' }

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Checking your session...</p>}>
        <Console />
      </Suspense>
    </main>
  )
}

/**
 * Request-time read of the session cookie, so everything below streams in behind the boundary above. The dashboard is
 * rendered only here, after the session check: its cached data must never end up in the static shell.
 */
async function Console() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  return (
    <>
      <ConsoleHeader email={user.email} current="dashboard" />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  )
}

/** The cached read (shared by every admin, see `getDashboard`); a failure shows the error card and is logged without the cause's details. */
async function Dashboard() {
  let data: Dashboard
  try {
    data = await getDashboard()
  } catch (error) {
    console.error('console dashboard failed:', error instanceof Error ? error.message : 'unknown error')
    return <DashboardError />
  }
  return <DashboardView data={data} />
}
