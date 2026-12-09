-- Recall chunks cover several models, but `url` links only the most common one. `models` lists every `<make>/<model>` slug a chunk's
-- document covers (NULL for help / catalog chunks), so the model page can search the recalls of one model (A4b). Nullable column
-- plus an index only, safe for blue/green. Filled by `pnpm ai:index` (also for rows whose text is unchanged); until it runs the
-- scoped search finds nothing.
ALTER TABLE app.ai_chunks ADD COLUMN models text[];
CREATE INDEX ix_ai_chunks_models ON app.ai_chunks USING gin (models);
