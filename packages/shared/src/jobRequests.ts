import { z } from 'zod'

/**
 * Jobs an admin may queue by hand from the admin UI (`refreshDerived` mutation). A small allowlist on purpose: the VPS worker
 * (`infra/vps/run-queued-job.sh`) repeats this list, and `scripts/src/jobs.test.ts` checks every entry is a real job.
 * Lives here, not in schemas.ts, whose hash busts users' offline caches.
 */
export const REQUESTABLE_JOBS = ['derived-refresh'] as const
export const requestableJobSchema = z.enum(REQUESTABLE_JOBS)
export type RequestableJob = z.infer<typeof requestableJobSchema>

export const JOB_REQUEST_STATUSES = ['queued', 'running', 'done', 'failed'] as const
export type JobRequestStatus = (typeof JOB_REQUEST_STATUSES)[number]
