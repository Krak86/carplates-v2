import { DatePipe } from '@angular/common'
import { Component, computed, inject, input, numberAttribute } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'

import { runsVariables } from '@/core/runs'
import { IngestRunsDocument } from '@/graphql/generated'

/** One run. The API has no single-run query, so it is picked from the cached list of the newest runs. */
@Component({
  selector: 'adm-ingest-run',
  imports: [DatePipe, RouterLink],
  templateUrl: './ingest-run.html'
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
