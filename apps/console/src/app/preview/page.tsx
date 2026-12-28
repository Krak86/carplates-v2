import 'server-only'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { ConsoleHeader } from '@/components/console-header'
import { PreviewNotConfigured, StoryListError, StoryListSkeleton, StoryListView } from '@/components/story-list'
import { getSessionUser } from '@/lib/session'
import { localeSchema } from '@/lib/stories'
import { fetchStoryListing, getCmsConfig } from '@/lib/strapi'
import type { StoryListing } from '@/lib/strapi'

export const metadata: Metadata = { title: 'Story preview' }

export default function PreviewPage({ searchParams }: PageProps<'/preview'>) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Checking your session...</p>}>
        <Preview searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

/** Session first; the drafts are request-time reads and never part of the static shell or a shared cache entry. */
async function Preview({ searchParams }: { searchParams: PageProps<'/preview'>['searchParams'] }) {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  return (
    <>
      <ConsoleHeader email={user.email} current="preview" />
      <Suspense fallback={<StoryListSkeleton />}>
        <Drafts searchParams={searchParams} />
      </Suspense>
    </>
  )
}

/** Uncached on purpose (no `use cache`): a draft changes with every save and is for the admin who asked, not for everyone. */
async function Drafts({ searchParams }: { searchParams: PageProps<'/preview'>['searchParams'] }) {
  const locale = localeSchema.parse((await searchParams).locale)
  const config = getCmsConfig()
  if (!config) return <PreviewNotConfigured />
  let listing: StoryListing
  try {
    listing = await fetchStoryListing(config, locale)
  } catch (error) {
    console.error('console story list failed:', error instanceof Error ? error.message : 'unknown error')
    return <StoryListError />
  }
  return <StoryListView listing={listing} locale={locale} />
}
