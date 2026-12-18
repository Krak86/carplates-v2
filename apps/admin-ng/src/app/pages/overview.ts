import { Component } from '@angular/core'
import { RouterLink } from '@angular/router'

import { SITE_ADMIN_URL } from '@/core/urls'

type Tool = { path: string; title: string; text: string }

/** What this admin can do, one card per page (keep in step with `app.routes.ts` and the sidebar). */
const TOOLS: readonly Tool[] = [
  {
    path: '/data-status',
    title: 'Data status',
    text: 'How much data each source holds: the registry date span, row counts and the newest record per source, plus the last result of every scheduled job. Start here to see whether a source went stale.'
  },
  {
    path: '/ingest-runs',
    title: 'Ingest runs',
    text: 'The history of every import job (news, wanted, auctions, plates and more): status, start and finish time, exit code and the error text of a failed run. Filter by job and date range, open a run for the details.'
  },
  {
    path: '/refresh',
    title: 'Run refresh',
    text: 'Queue a rebuild of all derived statistics (catalog, fuel, safety, ownership and so on) without a full import. A worker on the server picks the request up within a minute; only one can be queued or running at a time.'
  },
  {
    path: '/playground',
    title: 'API playground',
    text: 'GraphiQL against the site GraphQL API, with the schema docs and autocomplete. Try queries such as makes or ingestRuns before using them in code. Admin only.'
  }
]

@Component({
  selector: 'adm-overview',
  imports: [RouterLink],
  templateUrl: './overview.html'
})
export class Overview {
  protected readonly tools = TOOLS
  protected readonly siteAdminUrl = SITE_ADMIN_URL
}
