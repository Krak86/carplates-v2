import { DatePipe } from '@angular/common'
import { Component, computed, inject } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'
import { DataStatusDocument } from '../graphql/generated'

@Component({
  selector: 'adm-data-status',
  imports: [DatePipe],
  template: `
    <h1>Data status</h1>
    @if (status.isLoading()) {
      <p role="status">Loading...</p>
    } @else if (status.error()) {
      <p role="alert" class="bad">
        Could not load the data status.
        <button type="button" class="btn-quiet" (click)="status.reload()">Retry</button>
      </p>
    } @else if (data(); as d) {
      <p class="flex items-center gap-3">
        <span>Registry covers {{ d.registry.firstDate ?? '?' }} to {{ d.registry.lastDate ?? '?' }}.</span>
        <button type="button" class="btn-quiet" (click)="status.reload()">Refresh</button>
      </p>

      <h2>Sources</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Rows</th>
            <th scope="col">Newest record</th>
            <th scope="col">Needs attention</th>
          </tr>
        </thead>
        <tbody>
          @for (s of d.sources; track s.id) {
            <tr>
              <th scope="row">{{ s.id }}</th>
              <td>{{ s.count ?? '-' }}</td>
              <td>{{ s.latest ?? '-' }}</td>
              <td>{{ s.gaps }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4">No sources.</td>
            </tr>
          }
        </tbody>
      </table>

      <h2>Scheduled jobs</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th scope="col">Job</th>
            <th scope="col">Last status</th>
            <th scope="col">Last started</th>
            <th scope="col">Last ok</th>
          </tr>
        </thead>
        <tbody>
          @for (j of d.jobs; track j.job) {
            <tr>
              <th scope="row">{{ j.job }}</th>
              <td [class.bad]="j.lastStatus !== 'ok' && j.lastStatus !== 'running'">{{ j.lastStatus }}</td>
              <td>{{ j.lastStartedAt | date: 'medium' }}</td>
              <td>{{ j.lastOkAt ? (j.lastOkAt | date: 'medium') : '-' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4">No jobs have run.</td>
            </tr>
          }
        </tbody>
      </table>
    } @else {
      <p>No data.</p>
    }
  `
})
export class DataStatus {
  private readonly apollo = inject(Apollo)

  protected readonly status = rxResource({
    stream: () =>
      this.apollo
        .query({ query: DataStatusDocument, fetchPolicy: 'network-only' })
        .pipe(map(r => r.data?.dataStatus ?? null))
  })
  protected readonly data = computed(() => (this.status.hasValue() ? this.status.value() : null))
}
