-- Manual job requests from the admin UI (apps/admin-ng "Run refresh"): the API only inserts a row, a VPS cron worker
-- (infra/vps/run-queued-job.sh) claims it and runs the job through run-ingest.sh. Backward compatible (blue/green): new table only.
CREATE TABLE registry.job_requests (
  id           bigserial PRIMARY KEY,
  job          text        NOT NULL,
  requested_by text        NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  claimed_at   timestamptz,
  finished_at  timestamptz,
  status       text        NOT NULL DEFAULT 'queued',
  CONSTRAINT ck_job_requests_status CHECK (status IN ('queued', 'running', 'done', 'failed'))
);

-- One active request per job: a double click collapses (23505 -> "already queued").
CREATE UNIQUE INDEX ux_job_requests_active ON registry.job_requests (job) WHERE status IN ('queued', 'running');
CREATE INDEX ix_job_requests_requested ON registry.job_requests (requested_at DESC);
