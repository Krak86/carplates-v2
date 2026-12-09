-- A5b: "Common faults" chunks (UK MOT, one per model x mileage band) join the semantic index as source `mot`. Widens the source
-- CHECK of 0107 only; the `models` column of 0109 carries the one `<make>/<model>` key of the chunk. Both statements in one
-- ALTER (one lock, one table scan); the old API never writes `mot`, so the swap is safe for blue/green.
ALTER TABLE app.ai_chunks
  DROP CONSTRAINT ck_ai_chunks_source,
  ADD CONSTRAINT ck_ai_chunks_source CHECK (source IN ('help', 'law', 'catalog', 'recall', 'mot'));
