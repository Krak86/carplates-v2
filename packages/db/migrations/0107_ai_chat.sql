-- AI chat + semantic search (docs/ai-chat-plan.md section 1). New tables only, so it is safe for blue/green.
-- Needs the pgvector image (pgvector/pgvector:*-pg18) in dev, CI and prod; swap the prod image BEFORE this migration runs.
CREATE EXTENSION IF NOT EXISTS vector;

-- One row per embedded chunk. `content_hash` = sha256 of (source, doc_id, lang, content): the indexer re-embeds only changed text.
-- `model` is the embedder id (multilingual-e5-small); the API compares it at query time, a model change means re-embedding all rows.
CREATE TABLE app.ai_chunks (
  id bigserial PRIMARY KEY,
  source text NOT NULL,
  doc_id text NOT NULL,
  lang text NOT NULL,
  title text NOT NULL,
  url text,
  content text NOT NULL,
  content_hash text NOT NULL,
  model text NOT NULL,
  embedding vector(384) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_ai_chunks_source CHECK (source IN ('help', 'law', 'catalog', 'recall')),
  CONSTRAINT ck_ai_chunks_lang CHECK (lang IN ('ua', 'ru', 'en')),
  CONSTRAINT ux_ai_chunks_content_hash UNIQUE (content_hash)
);
CREATE INDEX ix_ai_chunks_embedding ON app.ai_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ix_ai_chunks_source_doc ON app.ai_chunks (source, doc_id);

-- Global daily budget counter for the Gemini chat (Phase B); created now so the schema lands in one migration.
CREATE TABLE app.ai_usage (
  day date PRIMARY KEY,
  requests integer NOT NULL DEFAULT 0,
  tokens integer NOT NULL DEFAULT 0
);
