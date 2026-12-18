import { TestBed } from '@angular/core/testing'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { ApolloTestingController, ApolloTestingModule } from 'apollo-angular/testing'

import { routes } from '@/app.routes'
import { filterRuns } from '@/pages/ingest-runs'

const run = (id: number, job: string, day: string) => ({
  __typename: 'JobRun',
  id,
  job,
  status: 'ok',
  startedAt: `${day}T10:00:00Z`,
  finishedAt: null,
  exitCode: 0,
  error: null
})

describe('filterRuns', () => {
  const runs = [run(1, 'news', '2026-12-10'), run(2, 'news', '2026-12-15'), run(3, 'news', '2026-12-17')]

  it('keeps every run when both bounds are empty', () => {
    expect(filterRuns(runs, '', '')).toHaveLength(3)
  })

  it('treats both bounds as inclusive', () => {
    expect(filterRuns(runs, '2026-12-15', '2026-12-17').map(r => r.id)).toEqual([2, 3])
    expect(filterRuns(runs, '', '2026-12-10').map(r => r.id)).toEqual([1])
  })
})

describe('ingest runs filter bar', () => {
  async function open(url: string) {
    TestBed.configureTestingModule({
      imports: [ApolloTestingModule],
      providers: [provideRouter(routes, withComponentInputBinding())]
    })
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    harness.detectChanges()
    const controller = TestBed.inject(ApolloTestingController)
    return { harness, controller, el: harness.routeNativeElement as HTMLElement }
  }

  it('starts with the job from the ?job= query parameter and asks the server for it', async () => {
    const { harness, controller, el } = await open('/ingest-runs?job=news')
    const op = controller.expectOne('IngestRuns')
    expect(op.operation.variables).toEqual({ limit: 200, job: 'news' })
    op.flushData({ ingestRuns: [run(1, 'news', '2026-12-10')] })
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(el.querySelector<HTMLInputElement>('input[type=text]')?.value).toBe('news')
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('narrows the loaded runs by the date range without another request', async () => {
    const { harness, controller, el } = await open('/ingest-runs')
    controller
      .expectOne('IngestRuns')
      .flushData({ ingestRuns: [run(1, 'news', '2026-12-10'), run(2, 'news', '2026-12-17')] })
    await harness.fixture.whenStable()
    harness.detectChanges()
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2)

    const from = el.querySelector<HTMLInputElement>('input[type=date]')!
    from.value = '2026-12-15'
    from.dispatchEvent(new Event('input'))
    harness.detectChanges()
    expect([...el.querySelectorAll('tbody th')].map(t => t.textContent.trim())).toEqual(['#2'])
    controller.expectNone('IngestRuns')
  })

  it('flags an end date before the start date', async () => {
    const { harness, controller, el } = await open('/ingest-runs')
    controller.expectOne('IngestRuns').flushData({ ingestRuns: [] })
    await harness.fixture.whenStable()
    const [from, to] = [...el.querySelectorAll<HTMLInputElement>('input[type=date]')]
    from.value = '2026-12-15'
    from.dispatchEvent(new Event('input'))
    to.value = '2026-12-10'
    to.dispatchEvent(new Event('input'))
    harness.detectChanges()
    expect(el.querySelector('[role=alert]')?.textContent).toContain('before the start date')
  })
})
