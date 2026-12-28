import 'server-only'
import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Dashboard } from '@/lib/dashboard'
import { formatCount, formatDate, formatDuration, formatTimestamp, statusVariant } from '@/lib/format'

function StatusBadge({ status }: { status: string }) {
  return <Badge variant={statusVariant(status)}>{status}</Badge>
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>
}

/** Pure view of the dashboard data (a Server Component with no data access of its own, so it renders from a fixture too). */
export function DashboardView({ data }: { data: Dashboard }) {
  const { dataStatus, ingestRuns, jobRequests } = data
  const failedJobs = dataStatus.jobs.filter(job => job.lastStatus === 'failed' || job.lastStatus === 'timeout').length
  const gaps = dataStatus.sources.reduce((sum, source) => sum + source.gaps, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Registry from" value={formatDate(dataStatus.registry.firstDate)} />
        <Stat label="Registry to" value={formatDate(dataStatus.registry.lastDate)} />
        <Stat
          label="Jobs failing"
          value={String(failedJobs)}
          note={`of ${dataStatus.jobs.length} scheduled`}
          alert={failedJobs > 0}
        />
        <Stat
          label="Source gaps"
          value={formatCount(gaps)}
          note={`in ${dataStatus.sources.length} sources`}
          alert={gaps > 0}
        />
      </div>

      <Section title="Sources" description="Newest record date, rows held and items needing manual attention.">
        {dataStatus.sources.length === 0 ? (
          <Empty>No sources reported.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Latest</TableHead>
                <TableHead className="text-right">Rows</TableHead>
                <TableHead className="text-right">Gaps</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dataStatus.sources.map(source => (
                <TableRow key={source.id}>
                  <TableCell className="font-medium">{source.id}</TableCell>
                  <TableCell>{formatDate(source.latest)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(source.count)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(source.gaps)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Scheduled jobs" description="The last run of each ingest job.">
        {dataStatus.jobs.length === 0 ? (
          <Empty>No scheduled job has run yet.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead>Last status</TableHead>
                <TableHead>Last started</TableHead>
                <TableHead>Last ok</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dataStatus.jobs.map(job => (
                <TableRow key={job.job}>
                  <TableCell className="font-medium">{job.job}</TableCell>
                  <TableCell>
                    <StatusBadge status={job.lastStatus} />
                  </TableCell>
                  <TableCell>{formatTimestamp(job.lastStartedAt)}</TableCell>
                  <TableCell>{formatTimestamp(job.lastOkAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="Recent ingest runs" description={`The newest ${ingestRuns.length} runs of the scheduled jobs.`}>
        {ingestRuns.length === 0 ? (
          <Empty>No runs logged.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Took</TableHead>
                <TableHead>Error</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ingestRuns.map(run => (
                <TableRow key={run.id}>
                  <TableCell className="font-medium">{run.job}</TableCell>
                  <TableCell>
                    <StatusBadge status={run.status} />
                  </TableCell>
                  <TableCell>{formatTimestamp(run.startedAt)}</TableCell>
                  <TableCell className="tabular-nums">{formatDuration(run.startedAt, run.finishedAt)}</TableCell>
                  <TableCell className="text-muted-foreground max-w-xs truncate" title={run.error ?? undefined}>
                    {run.error ?? (run.exitCode ? `exit ${run.exitCode}` : '-')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section
        title="Manual job requests"
        description="Runs an admin queued by hand; a VPS worker claims them within a minute."
      >
        {jobRequests.length === 0 ? (
          <Empty>No manual request yet.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Took</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobRequests.map(request => (
                <TableRow key={request.id}>
                  <TableCell className="font-medium">{request.job}</TableCell>
                  <TableCell>
                    <StatusBadge status={request.status} />
                  </TableCell>
                  <TableCell>{formatTimestamp(request.requestedAt)}</TableCell>
                  <TableCell>{request.requestedBy}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatDuration(request.claimedAt, request.finishedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  )
}

function Stat({ label, value, note, alert = false }: { label: string; value: string; note?: string; alert?: boolean }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={alert ? 'text-destructive text-2xl tabular-nums' : 'text-2xl tabular-nums'}>
          {value}
        </CardTitle>
        {note ? <CardDescription>{note}</CardDescription> : null}
      </CardHeader>
    </Card>
  )
}

/** Shown when the API call failed or was refused; says nothing about the cause (the server log has it). */
export function DashboardError() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Dashboard unavailable</CardTitle>
        <CardDescription>
          The API did not answer or refused the console&apos;s service token. Reload in a minute; if it persists, check
          the API and CONSOLE_SERVICE_TOKEN.
        </CardDescription>
      </CardHeader>
    </Card>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading the dashboard">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map(index => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}
