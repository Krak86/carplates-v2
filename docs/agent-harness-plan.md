# Agent harness plan: 2 hooks + 2 reviewer subagents, in 4 sessions + 1 optional

## Context

The repo guides agents well (CLAUDE.md, path rules, skills), but nothing enforces those rules or checks the result. The clearest gap:
CLAUDE.md requires a row count before `db:seed`, while `.claude/settings.json` auto-allows `Bash(pnpm db:seed*)`. `pnpm format` is also only
a written rule. Outcome: risky database commands always ask, edited files are always formatted, and migration / deploy changes get an
independent read-only review.

This only uses Claude Code's built-in hooks and subagents: no new framework, service or dependency. Sessions 1-4 run **locally**, in the
developer's Claude Code session, not on GitHub Actions or the VPS; only optional session 5 adds a reviewer on GitHub. The files are committed, so everyone using Claude Code here gets them.

## Status and handoff

**2027-01-02:** plan written, no session started. Next: session 1.

- Hooks test: `pnpm exec vitest run --project scripts claude-hooks` (the Vitest project is `scripts`, not the package name).
- Sessions 1 and 2 edit `.claude/settings.json` (hooks, permissions). If that edit is denied, do not work around it: show the owner the exact change.
- A new hook or agent file may not load until the session restarts. Leave the `/hooks`, `/agents` and live checks to the owner if so, and say which are left.
- Not verified yet: that a hook's `"ask"` still prompts in auto mode. If it does not, report it before marking session 1 done.
- Each session updates this section: date, what is done, what is left.

## Session rules

- Start each in a fresh chat with: _"Do session N of docs/agent-harness-plan.md"_.
- Budget: under 150k tokens per session, including the startup context. Estimates below are rough, not measured.
- Read only the files that session lists. Grep headings in large docs, limit long outputs. No subagents, except the reviewer runs in sessions 3 and 4.
- If a session nears 120k, finish the current step, note what is left under that session, and stop.
- At the end: tick the boxes, give a commit message, then **stop and wait for approval**. Never start the next session alone.

| Session      | Result                             | Depends on                              | Estimate |
| ------------ | ---------------------------------- | --------------------------------------- | -------- |
| 1            | Database guard hook                | -                                       | 60-90k   |
| 2            | Format hook                        | 1 (shared test file and settings block) | 60-90k   |
| 3            | `migration-reviewer`               | -                                       | 70-110k  |
| 4            | `deploy-reviewer` + CLAUDE.md line | 3 (same file pattern)                   | 80-120k  |
| 5 (optional) | Free PR reviewer trial             | 3, 4 in use                             | 60-90k   |

## Session 1 - database guard

Read: `.claude/settings.json`, `scripts/src/deploy-llm.test.ts` (existing test style).

- [ ] `.claude/hooks/guard-db.mjs` (PreToolUse): read the hook JSON from stdin, check `tool_input.command`, return
      `hookSpecificOutput.permissionDecision: "ask"` with a reason for:
  - `db:seed`, `db:reset`, and the direct form `--filter @carplates/scripts seed`
  - `docker compose … down` with `-v` / `--volumes`, `docker volume rm|prune`
  - `TRUNCATE`, `DROP`, `DELETE FROM` (any case), only when the command also calls `psql`
  - The reason names the operation and the rule: run `SELECT count(*) FROM registry.registrations` first; thousands = synthetic, millions = real.
  - Anything else, or invalid JSON: exit 0, no output.
- [ ] `.claude/settings.json`: `PreToolUse`, matcher `Bash|PowerShell`, exec form (`"command": "node"`,
      `"args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/guard-db.mjs"]`), timeout 10 s. Remove `Bash(pnpm db:seed*)` from `allow`; keep every `deny` entry.
- [ ] `scripts/src/claude-hooks.test.ts`: start the hook with `node`, JSON on stdin. Every pattern asks; `pnpm db:migrate`, `pnpm test`,
      `grep "DROP TABLE"` and a `psql` SELECT stay silent.

Done when: tests, lint and type-check pass; `/hooks` lists it; the harmless command `echo "pnpm db:seed"` prompts, in auto mode too. Never run the real seed for this.

Limit: a text match is a safety net, not a security boundary. SQL inside a script file is not seen.

## Session 2 - format on edit

Read: `.prettierrc`, `.prettierignore`, the files from session 1.

- [ ] `.claude/hooks/format-file.mjs` (PostToolUse): take `tool_input.file_path`; skip paths outside the project and missing files. Prettier JS API:
      `getFileInfo` with `.prettierignore` and `.gitignore`, then `resolveConfig` + `format`; write only if changed. A syntax error never blocks: exit 0.
- [ ] `.claude/settings.json`: `PostToolUse`, matcher `Edit|Write`, same exec form, timeout 30 s.
- [ ] Tests: an unformatted `.ts` file is fixed; an ignored path, an unknown type and broken syntax are left untouched.

Done when: tests, lint and type-check pass; a badly formatted live edit is fixed and a second edit to the same file still works. Delete the scratch file.

## Session 3 - migration reviewer

Read: `.claude/rules/db-postgres.md`, the newest migration.

- [ ] `.claude/agents/migration-reviewer.md`: `tools: Read, Grep, Glob` (no shell, so read-only); no `model` field, so the local subagent default
      applies; `skills: postgres-best-practices`. The caller passes the changed paths, plus the diff for edited files.
  - Points to the rule file, does not copy it. Checks: blue/green compatible, applied migration not edited, no `CONCURRENTLY` / `VACUUM`, blocking
    index on `registry.registrations`, named table-level FKs, `regions.ts` in sync, `packages/db/src/schema.ts` matches.
  - Report: findings by severity with `file:line`, rule broken, fix; or "no findings". No style remarks.
- [ ] `.claude/rules/db-postgres.md`: one line - after writing a migration, run `migration-reviewer` before the final reply.

Done when: `/agents` lists it; on a temporary bad migration (inline FK + `CREATE INDEX CONCURRENTLY`) it reports both; on the newest real migration its
findings are checked by hand. Delete the temporary file without running it.

## Session 4 - deploy reviewer

Read: `.claude/rules/ci-docker-vps.md`, `.claude/skills/vps-deploy-change/SKILL.md`, `.claude/agents/migration-reviewer.md`.

- [ ] `.claude/agents/deploy-reviewer.md`: same pattern, `skills: vps-deploy-change`. Checks: exact image tags, env var in all required places,
      service limits and healthcheck, no `${{ }}` in scripts, `pull_image` in CI, admin catalog entries.
- [ ] `.claude/skills/vps-deploy-change/SKILL.md` (our own, not vendored): one line - run `deploy-reviewer` before the final reply.
- [ ] `CLAUDE.md`, "Rules and skills": one line naming `.claude/hooks/` and `.claude/agents/`.

Done when: `/agents` lists it; on a sample change passed as text (`image: redis:latest`, env var missing from the docs) it reports both.

## Session 5 (optional) - free reviewer on pull requests

Decide after using sessions 3 and 4 for a while. The repo is public and MIT, and `stage` reaches `main` by PR, so free open-source access is possible.

- [ ] Re-check CodeRabbit's current open-source terms, limits and requested permissions; run the `new-technology` checklist.
- [ ] Owner: install the CodeRabbit GitHub app for this repository only.
- [ ] `.coderabbit.yaml`: point it at our rule files for migrations and deploy files, if the open-source access supports that (not confirmed yet).
- [ ] Try it on 3 `stage` → `main` PRs. With under 10 stars, each review may need a manual trigger.

Rules: advisory only, never a required check. No secrets for PRs from forks, no `pull_request_target`.

Fallback if the comments are too generic: the Claude Code GitHub Action with the owner's subscription token (repository secret, uses the plan's
limits), running `.claude/agents/*` from sessions 3 and 4.

Done when: a keep / switch / remove decision is written here.

## Not included

- Stop hook running tests or type-check: too slow for every turn, and CI covers it.
- Role agents such as "frontend developer": path rules and skills already do this.
- Gemini free tier, GitHub Models, Copilot review in CI: more upkeep, tight limits, or not free (checked 2027-01-02).
