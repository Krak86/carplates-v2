-- B1 step 2: the Gemini chat counts its day. `requests` (0107) is the number of Gemini calls and is what AI_DAILY_BUDGET limits;
-- these columns are counters only (never message text) for the later admin "AI usage" tab. `day` is the America/Los_Angeles
-- date, so it resets together with Google's own quota. All new columns have defaults, so the old API keeps working during blue/green.
ALTER TABLE app.ai_usage
  ADD COLUMN messages integer NOT NULL DEFAULT 0,
  ADD COLUMN tool_calls integer NOT NULL DEFAULT 0,
  ADD COLUMN input_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN output_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN errors jsonb NOT NULL DEFAULT '{}'::jsonb;
