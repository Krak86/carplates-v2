-- NHTSA (US, public domain) recalls and owner complaints, loaded weekly from the ODI bulk files (`pnpm ingest:nhtsa-odi`,
-- scripts/src/nhtsa-odi.ts) so the API no longer depends on api.nhtsa.gov. The snapshot is replaced as a whole.
-- make_key / model_key are `makeKey` / `modelKey` of @carplates/shared over NHTSA's own spelling.

CREATE TABLE registry.nhtsa_recalls (
  campaign_no  text PRIMARY KEY,
  reported_at  date,
  summary      text,
  consequence  text,
  remedy       text,
  park_it      boolean NOT NULL DEFAULT false,
  park_outside boolean NOT NULL DEFAULT false,
  ota          boolean NOT NULL DEFAULT false
);

-- The make / model / model year each campaign covers; component and producer can differ per vehicle of one campaign.
CREATE TABLE registry.nhtsa_recall_models (
  make_key    text     NOT NULL,
  model_key   text     NOT NULL,
  model_year  smallint NOT NULL,
  campaign_no text     NOT NULL,
  component   text,
  producer    text,
  PRIMARY KEY (make_key, model_key, model_year, campaign_no),
  CONSTRAINT fk_nhtsa_recall_models_campaign_no FOREIGN KEY (campaign_no)
    REFERENCES registry.nhtsa_recalls (campaign_no) ON DELETE CASCADE
);

CREATE INDEX ix_nhtsa_recall_models_campaign_no ON registry.nhtsa_recall_models (campaign_no);

-- Owner complaints aggregated per vehicle at ingest: counts only, the narratives are never stored.
CREATE TABLE registry.nhtsa_complaint_stats (
  make_key     text     NOT NULL,
  model_key    text     NOT NULL,
  model_year   smallint NOT NULL,
  total        integer  NOT NULL,
  crashes      integer  NOT NULL,
  fires        integer  NOT NULL,
  injuries     integer  NOT NULL,
  deaths       integer  NOT NULL,
  latest_filed date,
  components   jsonb    NOT NULL,
  PRIMARY KEY (make_key, model_key, model_year)
);

-- Successful answers of NHTSA's SafetyRatings API (its bulk CSV lacks the vehicle ids, pictures and videos the page shows).
-- Failures are never stored. Rows untouched for 180 days are dropped by the ingest job.
CREATE TABLE registry.nhtsa_ratings_cache (
  cache_key  text PRIMARY KEY,
  response   jsonb       NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
