import { DatePipe } from '@angular/common'
import { Component, computed, inject, input, numberAttribute } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'
import { runsVariables } from '../core/runs'
import { IngestRunsDocument } from '../graphql/generated'

/** One run. The API has no single-run query, so it is picked from the cached list of the newest runs. */
@Component({
  selector: 'adm-ingest-run',
  imports: [DatePipe, RouterLink],
  template: `
    <p class="mb-3"><a routerLink="/ingest-runs">Back to runs</a></p>
    @if (runs.isLoading()) {
      <p role="status">Loading...</p>
    } @else if (runs.error()) {
      <p role="alert" class="bad">
        Could not load the run. <button type="button" class="btn-quiet" (click)="runs.reload()">Retry</button>
      </p>
    } @else if (run(); as r) {
      <h1>Run #{{ r.id }} - {{ r.job }}</h1>
      <dl class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5">
        <dt class="font-semibold">Status</dt>
        <dd [class.bad]="r.status === 'failed' || r.status === 'timeout'">{{ r.status }}</dd>
        <dt class="font-semibold">Started</dt>
        <dd>{{ r.startedAt | date: 'medium' }}</dd>
        <dt class="font-semibold">Finished</dt>
        <dd>{{ r.finishedAt ? (r.finishedAt | date: 'medium') : '-' }}</dd>
        <dt class="font-semibold">Exit code</dt>
        <dd>{{ r.exitCode ?? '-' }}</dd>
      </dl>
      @if (r.error) {
        <h2>Error</h2>
        <pre class="overflow-x-auto rounded-md bg-surface p-3 whitespace-pre-wrap">{{ r.error }}</pre>
      }
    } @else {
      <h1>Run #{{ id() }}</h1>
      <p>Not among the newest runs.</p>
    }
  `
})
export class IngestRun {
  private readonly apollo = inject(Apollo)

  /** Bound from the `:id` route parameter (`withComponentInputBinding`). */
  readonly id = input.required({ transform: numberAttribute })

  protected readonly runs = rxResource({
    stream: () =>
      this.apollo
        .query({ query: IngestRunsDocument, variables: runsVariables(undefined) })
        .pipe(map(r => r.data?.ingestRuns ?? []))
  })
  protected readonly run = computed(() =>
    this.runs.hasValue() ? this.runs.value().find(r => r.id === this.id()) : undefined
  )
}
