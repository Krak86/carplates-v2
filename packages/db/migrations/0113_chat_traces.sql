-- B3b step 1: one trace row per finished chat answer. Ids and counters only, never message text (the chat is "not stored by carsua").
-- `id` is the answer id the client gets in the `done` event; the later thumbs / citation click update `rating`, `reason`, `cited_click`.
-- `chunk_ids` are the retrieved doc ids (`help/...`, `catalog/...`), `tools` is [{name, ms, ok}]. Rows older than 90 days are deleted by the API.
-- New table only, so it is safe for blue/green.
CREATE TABLE app.chat_traces (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  day date NOT NULL DEFAULT CURRENT_DATE,
  lang text NOT NULL,
  chunk_ids text[] NOT NULL DEFAULT '{}',
  distances real[] NOT NULL DEFAULT '{}',
  tools jsonb NOT NULL DEFAULT '[]'::jsonb,
  gemini_calls integer NOT NULL DEFAULT 0,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  error_code text,
  ms_first_token integer,
  ms_done integer,
  rating text,
  reason text,
  cited_click boolean NOT NULL DEFAULT false,
  CONSTRAINT ck_chat_traces_lang CHECK (lang IN ('ua', 'ru', 'en')),
  CONSTRAINT ck_chat_traces_rating CHECK (rating IS NULL OR rating IN ('up', 'down')),
  CONSTRAINT ck_chat_traces_reason CHECK (reason IS NULL OR reason IN ('wrong', 'outdated', 'unhelpful', 'off-topic'))
);
CREATE INDEX ix_chat_traces_day ON app.chat_traces (day);
