import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { signOut } from '@/app/actions'
import { DashboardError, DashboardSkeleton, DashboardView } from '@/components/dashboard'
import { Button } from '@/components/ui/button'
import type { Dashboard } from '@/lib/dashboard'
import { getDashboard } from '@/lib/dashboard-data'
import { getSessionUser } from '@/lib/session'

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
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Cars UA console</h1>
        <form action={signOut} className="flex items-center gap-3">
          <p className="text-sm">
            Signed in as <span className="font-medium">{user.email}</span>
          </p>
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </form>
      </header>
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
