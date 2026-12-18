import { TestBed } from '@angular/core/testing'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { ApolloTestingController, ApolloTestingModule } from 'apollo-angular/testing'

import { routes } from '@/app.routes'
import { Toast } from '@/core/toast'

const run = (id: number, job: string, status: string) => ({
  __typename: 'JobRun',
  id,
  job,
  status,
  startedAt: '2026-12-17T10:00:00Z',
  finishedAt: null,
  exitCode: null,
  error: status === 'failed' ? 'boom' : null
})

async function open(url: string, opName: string, data: unknown) {
  TestBed.configureTestingModule({
    imports: [ApolloTestingModule],
    providers: [provideRouter(routes, withComponentInputBinding())]
  })
  const harness = await RouterTestingHarness.create()
  const nav = harness.navigateByUrl(url)
  await nav
  harness.detectChanges()
  TestBed.inject(ApolloTestingController)
    .expectOne(opName)
    .flushData(data as never)
  await harness.fixture.whenStable()
  harness.detectChanges()
  return harness.routeNativeElement as HTMLElement
}

describe('admin pages', () => {
  it('lists the registry span, sources and jobs on the data status page', async () => {
    const el = await open('/data-status', 'DataStatus', {
      dataStatus: {
        registry: { firstDate: '2020-01-01', lastDate: '2026-12-01' },
        sources: [{ id: 'mot', count: 10, latest: '2026-12-01', gaps: 2 }],
        jobs: [
          {
            job: 'news',
            lastStatus: 'failed',
            lastStartedAt: '2026-12-17T10:00:00Z',
            lastOkAt: null
          }
        ]
      }
    })
    expect(el.textContent).toContain('2020-01-01 to 2026-12-01')
    expect(el.querySelector('tbody th')?.textContent.trim()).toBe('mot')
    expect(el.querySelector('.bad')?.textContent.trim()).toBe('failed')
  })

  it('lists runs and links each one to its detail page', async () => {
    const el = await open('/ingest-runs', 'IngestRuns', {
      ingestRuns: [run(7, 'news', 'ok'), run(6, 'mot', 'failed')]
    })
    const links = [...el.querySelectorAll('tbody th a')].map(a => a.getAttribute('href'))
    expect(links).toEqual(['/ingest-runs/7', '/ingest-runs/6'])
  })

  it('binds the :id route parameter and shows the run error', async () => {
    const el = await open('/ingest-runs/6', 'IngestRuns', {
      ingestRuns: [run(7, 'news', 'ok'), run(6, 'mot', 'failed')]
    })
    expect(el.querySelector('h1')?.textContent).toContain('Run #6 - mot')
    expect(el.querySelector('pre')?.textContent.trim()).toBe('boom')
  })

  it('says so when the run is not among the newest', async () => {
    const el = await open('/ingest-runs/999', 'IngestRuns', { ingestRuns: [run(7, 'news', 'ok')] })
    expect(el.textContent).toContain('Not among the newest runs')
  })
})

/** Apollo delivers results on a later tick; let them land. */
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0))

describe('refresh page', () => {
  const request = (id: number, status: string) => ({
    __typename: 'JobRequest',
    id,
    job: 'derived-refresh',
    requestedBy: 'a@b.c',
    requestedAt: '2026-12-18T10:00:00Z',
    claimedAt: null,
    finishedAt: null,
    status
  })

  async function openRefresh(requests: unknown[]) {
    TestBed.configureTestingModule({
      imports: [ApolloTestingModule],
      providers: [provideRouter(routes, withComponentInputBinding())]
    })
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl('/refresh')
    harness.detectChanges()
    const controller = TestBed.inject(ApolloTestingController)
    controller.expectOne('JobRequests').flushData({ jobRequests: requests })
    await harness.fixture.whenStable()
    harness.detectChanges()
    return { harness, controller, el: harness.routeNativeElement as HTMLElement }
  }

  it('lets an admin queue a refresh and toasts it', async () => {
    const { harness, controller, el } = await openRefresh([request(1, 'done')])
    const button = el.querySelector('button')
    expect(button?.disabled).toBe(false)
    button?.click()
    harness.detectChanges()
    expect(el.querySelector('button')?.disabled).toBe(true)
    controller.expectOne('RefreshDerived').flushData({ refreshDerived: request(2, 'queued') })
    await settle()
    expect(TestBed.inject(Toast).message()?.text).toContain('queued')
  })

  it('disables the button while a request is queued or running', async () => {
    const { el } = await openRefresh([request(3, 'running')])
    expect(el.querySelector('button')?.disabled).toBe(true)
    expect(el.textContent).toContain('running')
  })

  it('says so when a refresh is already queued', async () => {
    const { harness, controller, el } = await openRefresh([request(1, 'done')])
    el.querySelector('button')?.click()
    harness.detectChanges()
    controller
      .expectOne('RefreshDerived')
      .graphqlErrors([{ message: 'already', extensions: { code: 'ALREADY_QUEUED' } }])
    await settle()
    expect(TestBed.inject(Toast).message()).toEqual({ text: 'A refresh is already queued or running.', kind: 'error' })
  })
})

describe('overview page', () => {
  it('describes each tool and links to the classic admin', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] })
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl('/overview')
    const el = harness.routeNativeElement as HTMLElement
    expect(el.querySelectorAll('li')).toHaveLength(4)
    expect(el.textContent).toContain('Run refresh')
    expect(el.querySelector('a[href$="/admin"]')).not.toBeNull()
  })
})
