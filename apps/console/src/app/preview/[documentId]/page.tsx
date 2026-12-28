import 'server-only'
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'

import { ConsoleHeader } from '@/components/console-header'
import { PreviewNotConfigured } from '@/components/story-list'
import { DraftModeOff, StoryError, StoryNotFound, StorySkeleton, StoryView } from '@/components/story-preview'
import { getSessionUser } from '@/lib/session'
import { documentIdSchema, localeSchema } from '@/lib/stories'
import type { Story } from '@/lib/stories'
import { fetchDraftStory, getCmsConfig } from '@/lib/strapi'

type Props = PageProps<'/preview/[documentId]'>

export const metadata: Metadata = { title: 'Draft' }

export default function StoryPreviewPage({ params, searchParams }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Checking your session...</p>}>
        <StoryPreview params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

/** Session first, then Draft Mode; the draft is read at request time, uncached, and only when both say yes. */
async function StoryPreview({ params, searchParams }: Pick<Props, 'params' | 'searchParams'>) {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  return (
    <>
      <ConsoleHeader email={user.email} current="preview" />
      <Suspense fallback={<StorySkeleton />}>
        <Draft params={params} searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Draft({ params, searchParams }: Pick<Props, 'params' | 'searchParams'>) {
  const documentId = documentIdSchema.safeParse((await params).documentId)
  if (!documentId.success) notFound()
  const locale = localeSchema.parse((await searchParams).locale)

  // Opened by hand or after "Exit preview": the way in is /api/draft (it re-checks the admin), so no draft is read.
  if (!(await draftMode()).isEnabled) return <DraftModeOff documentId={documentId.data} locale={locale} />

  const config = getCmsConfig()
  if (!config) return <PreviewNotConfigured />
  let story: Story | null
  try {
    story = await fetchDraftStory(config, documentId.data, locale)
  } catch (error) {
    console.error('console story preview failed:', error instanceof Error ? error.message : 'unknown error')
    return <StoryError />
  }
  if (!story) return <StoryNotFound documentId={documentId.data} locale={locale} />
  return <StoryView story={story} locale={locale} cmsUrl={config.cmsUrl} />
}
