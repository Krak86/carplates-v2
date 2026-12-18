-- Indexes for foreign-key columns that had none (docs/rules-audit-plan.md item 7). Without them, deleting a user (ON DELETE CASCADE)
-- seq-scans email_challenges and digest_sends, and every ai_chunks re-index (ON DELETE SET NULL) seq-scans search_misses.
-- Index only, nothing existing is rewritten, so blue/green safe. Small app.* tables: a plain CREATE INDEX inside the migration
-- transaction is fine (CONCURRENTLY is not allowed there, and is not needed at this size).
CREATE INDEX ix_email_challenges_user_id ON app.email_challenges (user_id);

-- The PK is (period, user_id): it serves the per-period claim, not a lookup by user.
CREATE INDEX ix_digest_sends_user_id ON app.digest_sends (user_id);

-- Partial: the column is NULL for most rows (only rows whose nearest chunk still exists point at one).
CREATE INDEX ix_search_misses_nearest_chunk_id ON app.search_misses (nearest_chunk_id) WHERE nearest_chunk_id IS NOT NULL;
