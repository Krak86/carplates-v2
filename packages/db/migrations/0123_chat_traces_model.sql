-- Who wrote each chat answer (docs/local-llm-plan.md session 5): the model side, its name, and why a second model took over.
-- All three stay NULL for rows written before this, for a fixed reply (no model wrote it: provider and model) and in dev with the fake chat.
-- Nullable columns without a default, so it is safe for blue/green (the old API keeps inserting without them). The table holds 90 days of rows.
ALTER TABLE app.chat_traces
  ADD COLUMN provider text,
  ADD COLUMN model text,
  ADD COLUMN fallback_reason text,
  ADD CONSTRAINT ck_chat_traces_provider CHECK (provider IS NULL OR provider IN ('local', 'cloud')),
  ADD CONSTRAINT ck_chat_traces_fallback_reason
    CHECK (fallback_reason IS NULL OR fallback_reason IN ('slow', 'unavailable', 'not_found', 'live_data', 'budget'));
