import { DatePipe } from '@angular/common'
import { Component, computed, inject, input, linkedSignal } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { debounce, form, FormField, validate } from '@angular/forms/signals'
import { RouterLink } from '@angular/router'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'

import { runsVariables } from '@/core/runs'
import { IngestRunsDocument } from '@/graphql/generated'

/** The filter bar: `job` is the source (asked of the server), the dates (UTC, `yyyy-mm-dd`) narrow the loaded runs here. */
export type RunsFilter = { job: string; from: string; to: string }

const JOB_DEBOUNCE_MS = 300

/** Keeps only runs that started on or between the two UTC dates; an empty bound is open. ISO dates compare as strings. */
export function filterRuns<T extends { startedAt: string }>(runs: T[], from: string, to: string): T[] {
  return runs.filter(r => {
    const day = r.startedAt.slice(0, 10)
    return (!from || day >= from) && (!to || day <= to)
  })
}

@Component({
  selector: 'adm-ingest-runs',
  imports: [DatePipe, RouterLink, FormField],
  templateUrl: './ingest-runs.html'
})
export class IngestRuns {
  private readonly apollo = inject(Apollo)

  /** Bound from the `?job=` query parameter (`withComponentInputBinding`); a new value resets the filter. */
  readonly job = input<string>()

  private readonly model = linkedSignal<RunsFilter>(() => ({ job: this.job() ?? '', from: '', to: '' }))
  protected readonly filter = form(this.model, path => {
    debounce(path.job, JOB_DEBOUNCE_MS)
    validate(path.to, ({ value, valueOf }) =>
      value() && valueOf(path.from) && value() < valueOf(path.from)
        ? { kind: 'range', message: 'The end date is before the start date.' }
        : undefined
    )
  })

  /** A string, so a date edit (which changes the model) does not re-ask the server. */
  private readonly jobParam = computed(() => this.model().job.trim() || undefined)

  protected readonly runs = rxResource({
    params: () => ({ job: this.jobParam() }),
    stream: ({ params }) =>
      this.apollo
        .query({ query: IngestRunsDocument, variables: runsVariables(params.job), fetchPolicy: 'network-only' })
        .pipe(map(r => r.data?.ingestRuns ?? []))
  })
  protected readonly rows = computed(() => {
    const { from, to } = this.model()
    return filterRuns(this.runs.hasValue() ? this.runs.value() : [], from, to)
  })

  protected clear(): void {
    this.model.set({ job: '', from: '', to: '' })
  }
}
