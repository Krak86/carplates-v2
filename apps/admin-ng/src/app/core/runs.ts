/** How many runs the admin loads; the API caps `ingestRuns(limit)` at 200. The list and the detail page share this cache entry. */
export const RUNS_LIMIT = 200

/** Variables of the `IngestRuns` query; `job` is left out when unset so every caller hits the same cache entry. */
export function runsVariables(job: string | undefined) {
  return job ? { limit: RUNS_LIMIT, job } : { limit: RUNS_LIMIT }
}
