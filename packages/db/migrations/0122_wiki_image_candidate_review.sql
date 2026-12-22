-- Admin review of the extra Commons photos (registry.wiki_image_candidate, 0104) from the Next console (docs/stack-expansion-plan.md Phase 6.5).
-- One row per reviewed candidate, keyed like the candidate PK (lower-cased registry brand / model + Commons file title). NO row = pending.
-- Kept apart from wiki_image_candidate on purpose: scripts/src/wiki-candidates.ts replaces a model's rows (DELETE + INSERT) on every
-- rescan, which would reset a `review` column; this table survives it, and a rescanned title keeps its decision. No FK for the same reason
-- (a title the scan no longer finds just leaves an unused row). `rejected` hides the photo from the strip and the colour-matched hero;
-- `pending` and `approved` stay shown. `reviewed_by` = the admin's email (the console's acting email) or `service-token`.
-- New table only: backward-compatible with the previous api colour (blue/green), which never reads it.
CREATE TABLE registry.wiki_image_candidate_review (
  brand text NOT NULL,
  model text NOT NULL,
  title text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reviewed_by text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand, model, title)
);
