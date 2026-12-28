import 'server-only'
import type { Metadata } from 'next'
import { Suspense } from 'react'

import { signInWithGoogle } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { signInErrorMessage } from '@/lib/admission'

export const metadata: Metadata = { title: 'Sign in' }

export default function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Cars UA console</h1>
      <p className="text-muted-foreground text-sm">Sign in with the Google account of a carsua.app admin.</p>
      <Suspense>
        <SignInError searchParams={searchParams} />
      </Suspense>
      <form action={signInWithGoogle}>
        <Button type="submit" className="w-full">
          Sign in with Google
        </Button>
      </form>
    </main>
  )
}

async function SignInError({ searchParams }: Pick<PageProps<'/sign-in'>, 'searchParams'>) {
  const { error } = await searchParams
  const message = signInErrorMessage(typeof error === 'string' ? error : undefined)
  if (!message) return null
  return (
    <p role="alert" className="text-destructive text-sm">
      {message}
    </p>
  )
}
