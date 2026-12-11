-- Admin Vectors tab "Misses" triage queue (docs/ai-chat-plan.md 6b, B3a). Additive columns only, safe for blue/green.
-- `triage_label`: one label per missed query (NULL = not triaged yet). `promoted_at` / `promote_expect` mark a row the owner wants in
-- the golden set: `pnpm ai:golden:export` prints it as an `ai-golden-set.ts` entry (`promote_expect` = expected docId prefix, or
-- 'miss'). The UI never writes the golden-set file. Labels and counters only, no user identifiers.
ALTER TABLE app.search_misses
  ADD COLUMN triage_label text,
  ADD COLUMN triaged_at timestamptz,
  ADD COLUMN promoted_at timestamptz,
  ADD COLUMN promote_expect text,
  ADD CONSTRAINT ck_search_misses_triage_label CHECK (
    triage_label IS NULL OR triage_label IN ('off_topic', 'needs_chunk', 'needs_alias', 'real_fault', 'ignore')
  ),
  ADD CONSTRAINT ck_search_misses_promoted CHECK (promoted_at IS NULL OR promote_expect IS NOT NULL);
CREATE INDEX ix_search_misses_promoted ON app.search_misses (promoted_at) WHERE promoted_at IS NOT NULL;
