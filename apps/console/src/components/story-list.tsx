import 'server-only'

import { LocaleNav } from '@/components/locale-nav'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCount, formatTimestamp } from '@/lib/format'
import { draftEnablePath, PREVIEW_PATH } from '@/lib/stories'
import type { PreviewLocale, StoryState } from '@/lib/stories'
import type { StoryListing } from '@/lib/strapi'

const STATE_LABEL: Record<StoryState, string> = {
  new: 'Never published',
  changed: 'Unpublished changes',
  published: 'Same as live'
}

const STATE_VARIANT: Record<StoryState, 'default' | 'secondary' | 'outline'> = {
  new: 'outline',
  changed: 'default',
  published: 'secondary'
}

/** Pure view of the draft stories of one locale (renders from a fixture too); each row opens the preview through `/api/draft`. */
export function StoryListView({ listing, locale }: { listing: StoryListing; locale: PreviewLocale }) {
  return (
    <div className="flex flex-col gap-4">
      <LocaleNav current={locale} hrefFor={next => `${PREVIEW_PATH}?locale=${next}`} />
      {listing.rows.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No stories in this locale</CardTitle>
            <CardDescription>Create a data story in the CMS, or pick another locale.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {listing.total > listing.rows.length
              ? `Showing the ${formatCount(listing.rows.length)} most recently edited of ${formatCount(listing.total)} stories.`
              : `${formatCount(listing.total)} ${listing.total === 1 ? 'story' : 'stories'}, newest edit first.`}{' '}
            The preview shows the working copy, which visitors do not see until it is published.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Story</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Edited</TableHead>
                <TableHead className="text-right">Preview</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listing.rows.map(row => (
                <TableRow key={row.documentId}>
                  <TableCell>
                    <div className="font-medium">{row.title}</div>
                    <div className="text-muted-foreground font-mono text-xs">{row.slug}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATE_VARIANT[row.state]}>{STATE_LABEL[row.state]}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatTimestamp(row.updatedAt)}</TableCell>
                  <TableCell className="text-right">
                    {/* A plain anchor, not next/link: opening the link enables Draft Mode, a prefetch must never do that. */}
                    <a href={draftEnablePath(row.documentId, locale)} className={buttonVariants({ size: 'sm' })}>
                      Open draft
                    </a>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  )
}

export function StoryListSkeleton() {
  return (
    <div className="h-64 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Loading the draft stories" />
  )
}

export function StoryListError() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The draft stories are unavailable</CardTitle>
        <CardDescription>The CMS did not answer or refused the request. Reload in a moment.</CardDescription>
      </CardHeader>
    </Card>
  )
}

/** `CMS_URL` or `CMS_PREVIEW_TOKEN` is unset (both are optional so the other pages work without them). */
export function PreviewNotConfigured() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The story preview is not configured</CardTitle>
        <CardDescription>
          Set CMS_URL and CMS_PREVIEW_TOKEN (a read-only Strapi content API token) in the console environment.
        </CardDescription>
      </CardHeader>
    </Card>
  )
}
