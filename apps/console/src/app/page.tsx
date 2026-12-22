import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { signOut } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { getSessionUser } from '@/lib/session'

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-3 p-8">
      <h1 className="text-3xl font-semibold tracking-tight">Cars UA console</h1>
      <p className="text-muted-foreground">Dashboard, curation queue and draft preview arrive in Phase 6.</p>
      <Suspense fallback={<p className="text-muted-foreground text-sm">Checking your session...</p>}>
        <Account />
      </Suspense>
    </main>
  )
}

/** Request-time read of the session cookie, so it streams in behind the boundary above. */
async function Account() {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  return (
    <form action={signOut} className="flex items-center gap-3">
      <p className="text-sm">
        Signed in as <span className="font-medium">{user.email}</span>
      </p>
      <Button type="submit" variant="outline" size="sm">
        Sign out
      </Button>
    </form>
  )
}
