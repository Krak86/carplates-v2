-- Partner API keys (docs/stack-expansion-plan.md 11.8), written by the API only (apps/api/src/partners/). The key itself is
-- shown once and never stored: `key_hash` is its SHA-256, `key_prefix` the first characters, so the owner can tell keys apart.
-- A revoked key keeps its row (and usage history). `daily_quota` is raised per partner by hand, never through the API.
CREATE TABLE app.partner_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL,
  daily_quota integer NOT NULL DEFAULT 10000 CHECK (daily_quota > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT fk_partner_api_keys_user_id FOREIGN KEY (user_id) REFERENCES app.users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ux_partner_api_keys_hash ON app.partner_api_keys (key_hash);
CREATE INDEX ix_partner_api_keys_user ON app.partner_api_keys (user_id, created_at DESC);

-- Requests per key and UTC day.
CREATE TABLE app.api_key_usage (
  key_id uuid NOT NULL,
  day date NOT NULL,
  count bigint NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (key_id, day),
  CONSTRAINT fk_api_key_usage_key_id FOREIGN KEY (key_id) REFERENCES app.partner_api_keys (id) ON DELETE CASCADE
);
