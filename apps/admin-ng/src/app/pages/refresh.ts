import { DatePipe } from '@angular/common'
import { Component, computed, inject, signal } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { CombinedGraphQLErrors } from '@apollo/client'
import { Apollo } from 'apollo-angular'
import { interval, map, startWith, switchMap } from 'rxjs'
import { Toast } from '../core/toast'
import { JobRequestsDocument, RefreshDerivedDocument } from '../graphql/generated'
import type { JobRequestFieldsFragment } from '../graphql/generated'

/** How often the request list is re-read while the page is open (a worker claims a request within a minute). */
const POLL_MS = 5000
const ACTIVE = new Set(['queued', 'running'])

@Component({
  selector: 'adm-refresh',
  imports: [DatePipe],
  template: `
    <h1>Run refresh</h1>
    <p>
      Rebuilds every derived statistic (catalog, fuel, safety, ownership and so on). A worker on the server picks the
      request up within a minute and the run can take a long while. Only one refresh can be queued or running at a time.
    </p>
    <p>
      <button type="button" class="btn" (click)="run()" [disabled]="busy() || active()">
        {{ active() ? 'Refresh queued or running' : busy() ? 'Requesting...' : 'Run refresh' }}
      </button>
    </p>

    <h2>Requests</h2>
    @if (requests.isLoading()) {
      <p role="status">Loading...</p>
    } @else if (requests.error()) {
      <p role="alert" class="bad">
        Could not load the requests. <button type="button" class="btn-quiet" (click)="requests.reload()">Retry</button>
      </p>
    } @else {
      <table class="data-table">
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">Status</th>
            <th scope="col">By</th>
            <th scope="col">Requested</th>
            <th scope="col">Finished</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id) {
            <tr>
              <th scope="row">{{ r.job }} #{{ r.id }}</th>
              <td [class.bad]="r.status === 'failed'">{{ r.status }}</td>
              <td>{{ r.requestedBy }}</td>
              <td>{{ r.requestedAt | date: 'medium' }}</td>
              <td>{{ r.finishedAt ? (r.finishedAt | date: 'medium') : '-' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5">No requests yet.</td>
            </tr>
          }
        </tbody>
      </table>
    }
  `
})
export class Refresh {
  private readonly apollo = inject(Apollo)
  private readonly toast = inject(Toast)

  protected readonly busy = signal(false)
  /** Optimistic row: shown as `queued` the moment the button is pressed, until the server's row replaces it. */
  private readonly optimistic = signal<JobRequestFieldsFragment | null>(null)

  protected readonly requests = rxResource({
    stream: () =>
      interval(POLL_MS).pipe(
        startWith(0),
        switchMap(() =>
          this.apollo.query({ query: JobRequestsDocument, variables: { limit: 20 }, fetchPolicy: 'network-only' })
        ),
        map(r => r.data?.jobRequests ?? [])
      )
  })

  protected readonly rows = computed(() => {
    const server = this.requests.hasValue() ? this.requests.value() : []
    const pending = this.optimistic()
    return pending && !server.some(r => ACTIVE.has(r.status)) ? [pending, ...server] : server
  })
  protected readonly active = computed(() => this.rows().some(r => ACTIVE.has(r.status)))

  protected run(): void {
    this.busy.set(true)
    this.optimistic.set({
      id: 0,
      job: 'derived-refresh',
      requestedBy: 'you',
      requestedAt: new Date().toISOString(),
      claimedAt: null,
      finishedAt: null,
      status: 'queued'
    })
    this.apollo.mutate({ mutation: RefreshDerivedDocument, variables: { job: 'DERIVED_REFRESH' } }).subscribe({
      next: () => {
        this.busy.set(false)
        this.optimistic.set(null)
        this.toast.show('Refresh queued. It starts within a minute.')
        this.requests.reload()
      },
      error: (e: unknown) => {
        this.busy.set(false)
        this.optimistic.set(null)
        const already = CombinedGraphQLErrors.is(e) && e.errors.some(x => x.extensions?.['code'] === 'ALREADY_QUEUED')
        this.toast.show(already ? 'A refresh is already queued or running.' : 'Could not queue the refresh.', 'error')
        this.requests.reload()
      }
    })
  }
}
