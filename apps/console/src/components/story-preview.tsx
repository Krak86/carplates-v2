import 'server-only'

import { exitPreview } from '@/app/actions'
import { LocaleNav } from '@/components/locale-nav'
import { RichText } from '@/components/rich-text'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatTimestamp } from '@/lib/format'
import { absoluteMediaUrl, draftEnablePath, PREVIEW_PATH, previewPath } from '@/lib/stories'
import type { PreviewLocale, Story, StoryBlock } from '@/lib/stories'

function StatBlock({ block }: { block: Extract<StoryBlock, { __component: 'blocks.stat' }> }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{block.label}</CardDescription>
        <CardTitle className="text-2xl">
          {block.value}
          {block.unit ? <span className="text-muted-foreground ml-1 text-base font-normal">{block.unit}</span> : null}
        </CardTitle>
      </CardHeader>
      {block.note ? (
        <CardContent>
          <p className="text-muted-foreground text-sm">{block.note}</p>
        </CardContent>
      ) : null}
    </Card>
  )
}

function Block({ block, mediaUrl }: { block: StoryBlock; mediaUrl: (url: string) => string }) {
  switch (block.__component) {
    case 'blocks.rich-text':
      return <RichText nodes={block.body} mediaUrl={mediaUrl} />
    case 'blocks.stat':
      return <StatBlock block={block} />
    case 'unsupported':
      return (
        <p className="text-muted-foreground rounded-md border border-dashed p-3 text-sm">
          Unsupported block: {block.name}
        </p>
      )
  }
}

/** Says the page shows the working copy, and ends the preview (a Server Action: disabling Draft Mode is a cookie write, not a GET). */
export function DraftBanner() {
  return (
    <aside
      role="status"
      className="bg-secondary text-secondary-foreground flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-2 text-sm"
    >
      <p>
        <span className="font-medium">Draft preview.</span> This is the working copy in the CMS, not what visitors see.
      </p>
      <form action={exitPreview} className="flex gap-2">
        <Button type="submit" variant="outline" size="sm">
          Exit preview
        </Button>
      </form>
    </aside>
  )
}

/** Pure view of one draft story. `cmsUrl` only resolves media urls; nothing here reads env or the network. */
export function StoryView({ story, locale, cmsUrl }: { story: Story; locale: PreviewLocale; cmsUrl: string }) {
  const mediaUrl = (url: string) => absoluteMediaUrl(cmsUrl, url)
  const cover = story.cover ? mediaUrl(story.cover.url) : ''
  return (
    <div className="flex flex-col gap-4">
      <DraftBanner />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LocaleNav current={locale} hrefFor={next => previewPath(story.documentId, next)} />
        <a href={PREVIEW_PATH} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          All stories
        </a>
      </div>
      <article className="flex max-w-3xl flex-col gap-5">
        <header className="flex flex-col gap-2">
          <h2 className="text-3xl font-semibold tracking-tight">{story.title}</h2>
          {story.summary ? <p className="text-muted-foreground text-lg leading-7">{story.summary}</p> : null}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant="outline" className="uppercase">
              {locale}
            </Badge>
            <Badge variant="secondary" className="font-mono">
              {story.slug}
            </Badge>
            {story.brandSlug ? <Badge variant="outline">brand: {story.brandSlug}</Badge> : null}
            {story.regionSlug ? <Badge variant="outline">region: {story.regionSlug}</Badge> : null}
            <span className="text-muted-foreground">Edited {formatTimestamp(story.updatedAt)}</span>
          </div>
        </header>
        {cover ? (
          // A CMS upload, like the curation photos: a plain lazy img with no referrer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt={story.cover?.alternativeText ?? ''}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-auto max-h-96 w-full rounded-xl bg-muted object-cover"
          />
        ) : null}
        {story.blocks?.length ? (
          story.blocks.map((block, index) => <Block key={index} block={block} mediaUrl={mediaUrl} />)
        ) : (
          <p className="text-muted-foreground text-sm">This draft has no content blocks yet.</p>
        )}
        {story.seo?.metaTitle || story.seo?.metaDescription ? (
          <Card size="sm">
            <CardHeader>
              <CardDescription>Search result (SEO)</CardDescription>
              <CardTitle>{story.seo.metaTitle ?? story.title}</CardTitle>
            </CardHeader>
            {story.seo.metaDescription ? (
              <CardContent>
                <p className="text-muted-foreground text-sm">{story.seo.metaDescription}</p>
              </CardContent>
            ) : null}
          </Card>
        ) : null}
      </article>
    </div>
  )
}

/** The detail page was opened without going through `/api/draft` (or after "Exit preview"): offer the way in instead of showing the draft. */
export function DraftModeOff({ documentId, locale }: { documentId: string; locale: PreviewLocale }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Draft preview is off</CardTitle>
        <CardDescription>Turn it on to read the working copy of this story.</CardDescription>
      </CardHeader>
      <CardContent className="flex gap-2">
        {/* A plain anchor, not next/link: following it enables Draft Mode, a prefetch must never do that. */}
        <a href={draftEnablePath(documentId, locale)} className={buttonVariants({ size: 'sm' })}>
          Open draft
        </a>
        <a href={PREVIEW_PATH} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          All stories
        </a>
      </CardContent>
    </Card>
  )
}

export function StoryNotFound({ documentId, locale }: { documentId: string; locale: PreviewLocale }) {
  return (
    <div className="flex flex-col gap-4">
      <LocaleNav current={locale} hrefFor={next => previewPath(documentId, next)} />
      <Card>
        <CardHeader>
          <CardTitle>No draft in this locale</CardTitle>
          <CardDescription>
            This story has no working copy in the selected locale, or it does not exist. Try another locale or go back
            to the list.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a href={PREVIEW_PATH} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            All stories
          </a>
        </CardContent>
      </Card>
    </div>
  )
}

export function StoryError() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The draft is unavailable</CardTitle>
        <CardDescription>
          The CMS did not answer, refused the request or sent an unexpected shape. Reload in a moment.
        </CardDescription>
      </CardHeader>
    </Card>
  )
}

export function StorySkeleton() {
  return <div className="h-96 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Loading the draft" />
}
