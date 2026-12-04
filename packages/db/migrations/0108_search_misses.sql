-- Semantic-search queries that found nothing good (docs/ai-chat-plan.md "Missed searches"). New table only, safe for blue/green.
-- `registry.missed_lookups` stays plate / VIN only. One row per (normalized query, language); written by the API only when the best
-- chunk is farther than the cutoff (SEMANTIC_MISS_DISTANCE). No IP, no user id; plate- and VIN-looking text is masked before it
-- gets here. `best_score` is the cosine distance of the nearest chunk (0 = identical, lower is better), not a similarity.
-- It feeds corpus gaps and new catalog_alias rows. `nearest_chunk_id` is cleared when the indexer deletes that chunk.
CREATE TABLE app.search_misses (
  query_norm text NOT NULL,
  lang text NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  best_score real,
  nearest_chunk_id bigint,
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (query_norm, lang),
  CONSTRAINT ck_search_misses_lang CHECK (lang IN ('ua', 'ru', 'en')),
  CONSTRAINT fk_search_misses_nearest_chunk_id FOREIGN KEY (nearest_chunk_id) REFERENCES app.ai_chunks (id) ON DELETE SET NULL
);
CREATE INDEX ix_search_misses_last_seen ON app.search_misses (last_seen DESC);
