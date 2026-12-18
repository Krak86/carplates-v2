import { DatePipe } from '@angular/common'
import { Component, computed, inject } from '@angular/core'
import { rxResource } from '@angular/core/rxjs-interop'
import { Apollo } from 'apollo-angular'
import { map } from 'rxjs'

import { DataStatusDocument } from '@/graphql/generated'

@Component({
  selector: 'adm-data-status',
  imports: [DatePipe],
  templateUrl: './data-status.html'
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
