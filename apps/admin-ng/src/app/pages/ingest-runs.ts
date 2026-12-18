import { DatePipe } from '@angular/common'
import { Component, computed, inject, input, linkedSignal } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { debounce, form, FormField, validate } from '@angular/forms/signals'
import { RouterLink } from '@angular/router'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'
import { runsVariables } from '../core/runs'
import { IngestRunsDocument } from '../graphql/generated'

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
  template: `
    <h1>Ingest runs</h1>

    <form class="mb-4 flex flex-wrap items-end gap-4" (submit)="$event.preventDefault()" aria-label="Filter runs">
      <label class="field">
        Source (job)
        <input type="text" autocomplete="off" placeholder="all" [formField]="filter.job" />
      </label>
      <label class="field">
        From (UTC)
        <input type="date" [formField]="filter.from" />
      </label>
      <label class="field">
        To (UTC)
        <input type="date" [formField]="filter.to" />
      </label>
      <button type="button" class="btn-quiet" (click)="clear()">Clear</button>
    </form>
    @for (e of filter.to().errors(); track e.kind) {
      <p role="alert" class="bad mb-3">{{ e.message }}</p>
    }

    @if (runs.isLoading()) {
      <p role="status">Loading...</p>
    } @else if (runs.error()) {
      <p role="alert" class="bad">
        Could not load the runs. <button type="button" class="btn-quiet" (click)="runs.reload()">Retry</button>
      </p>
    } @else {
      <table class="data-table">
        <thead>
          <tr>
            <th scope="col">Run</th>
            <th scope="col">Job</th>
            <th scope="col">Status</th>
            <th scope="col">Started</th>
            <th scope="col">Finished</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id) {
            <tr>
              <th scope="row">
                <a [routerLink]="[r.id]">#{{ r.id }}</a>
              </th>
              <td>{{ r.job }}</td>
              <td [class.bad]="r.status === 'failed' || r.status === 'timeout'">{{ r.status }}</td>
              <td>{{ r.startedAt | date: 'medium' }}</td>
              <td>{{ r.finishedAt ? (r.finishedAt | date: 'medium') : '-' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5">No runs.</td>
            </tr>
          }
        </tbody>
      </table>
    }
  `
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
