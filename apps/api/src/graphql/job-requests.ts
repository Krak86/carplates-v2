import { jobRequests } from '@carplates/db'
import type { Db } from '@carplates/db'
import type { RequestableJob } from '@carplates/shared'
import { desc } from 'drizzle-orm'

/** One row of `registry.job_requests`, the manual-job queue the VPS worker drains. */
export type JobRequestRow = typeof jobRequests.$inferSelect

/**
 * Queues a manual job run. The API never starts a process: it only inserts a row that `infra/vps/run-queued-job.sh` claims.
 * The partial unique index allows one queued or running request per job, so `ON CONFLICT DO NOTHING` makes a double click collapse
 * atomically (no 23505 to map). Returns `null` when the job is already queued or running.
 */
export async function insertJobRequest(
  db: Db,
  job: RequestableJob,
  requestedBy: string
): Promise<JobRequestRow | null> {
  const [row] = await db.insert(jobRequests).values({ job, requestedBy }).onConflictDoNothing().returning()
  return row ?? null
}

/** The newest requests first, for the admin UI to poll queued / running / done. */
export function listJobRequests(db: Db, limit: number): Promise<JobRequestRow[]> {
  return db.select().from(jobRequests).orderBy(desc(jobRequests.requestedAt), desc(jobRequests.id)).limit(limit)
}
