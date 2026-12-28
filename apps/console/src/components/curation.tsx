import 'server-only'

import { ReviewForm } from '@/components/review-form'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import type { CurationCandidate, CurationQueue } from '@/lib/curation'
import { formatCount } from '@/lib/format'

/** The Commons file title without its `File:` prefix and extension, for display. */
function photoName(title: string): string {
  return title.replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '')
}

function CandidateCard({ candidate }: { candidate: CurationCandidate }) {
  const license = candidate.attrLicense ?? 'license unknown'
  return (
    <Card>
      <CardHeader>
        <CardTitle className="truncate" title={candidate.title}>
          {candidate.brand} {candidate.model}
        </CardTitle>
        <CardDescription className="truncate" title={candidate.title}>
          {photoName(candidate.title)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* A Commons thumbnail: a plain img (no next/image optimisation quota, nothing to allow-list), lazy and without a referrer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={candidate.imageUrl}
          alt={`${candidate.brand} ${candidate.model}: ${photoName(candidate.title)}`}
          width={candidate.imageWidth}
          height={candidate.imageHeight}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-video w-full rounded-md bg-muted object-contain"
        />
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {candidate.bucket ? <Badge variant="secondary">{candidate.bucket}</Badge> : null}
          {candidate.photoYear ? <Badge variant="outline">{candidate.photoYear}</Badge> : null}
          <span className="text-muted-foreground">
            {candidate.imageWidth}x{candidate.imageHeight}, quality {candidate.quality.toFixed(1)}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          {candidate.attrAuthor ? `${candidate.attrAuthor}, ` : ''}
          {license}
        </p>
      </CardContent>
      <CardFooter>
        <ReviewForm candidate={candidate} />
      </CardFooter>
    </Card>
  )
}

/** Pure view of the review queue (the form inside is the only client piece), so it renders from a fixture too. */
export function CurationView({ queue }: { queue: CurationQueue }) {
  const { pending, candidates } = queue
  if (candidates.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Nothing to review</CardTitle>
          <CardDescription>
            Every scanned photo has a decision. New candidates appear after the next scan.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {formatCount(pending)} waiting, showing {candidates.length}. A rejected photo disappears from the site; an
        approved one stays and leaves this queue.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {candidates.map(candidate => (
          <CandidateCard key={`${candidate.brand}/${candidate.model}/${candidate.title}`} candidate={candidate} />
        ))}
      </div>
    </div>
  )
}

export function CurationSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading the review queue">
      {[0, 1, 2].map(i => (
        <div key={i} className="h-72 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  )
}

export function CurationError() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The review queue is unavailable</CardTitle>
        <CardDescription>The API did not answer or refused the request. Reload in a moment.</CardDescription>
      </CardHeader>
    </Card>
  )
}
