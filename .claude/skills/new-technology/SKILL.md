---
name: new-technology
description: Checklist for adding a new technology - check what its vendor ships for agents (skills, MCP server, docs MCP, llms.txt) and record the verdict.
when_to_use: Use when adding a new app or service (apps/*, services/*), a new framework or major library, a hosted service (analytics, CDN, error tracking), or a new Docker image; when starting a stack-expansion phase; when bumping a framework major.
---

Goal: never add a technology without looking at what its team ships for agents. Do it **before** writing the code, not after someone asks.

1. **Look upstream, official sources first** (`gh api`, `npm view`, `curl`; never `git clone`):
   - an agent-skills repo (`<org>/skills`, `<org>/agent-skills`, or `.agents/skills` in the framework repo)
   - skills shipped inside the npm package (`node_modules/<pkg>/skills/`, like `@tanstack/react-table`)
   - an official MCP server: the vendor docs "AI / MCP" page, `registry.modelcontextprotocol.io`, a CLI subcommand (`ng mcp`), a dev-server endpoint (`/_next/mcp`)
   - a hosted docs MCP (kapa style: `strapi-docs`, Astro docs)
   - `llms.txt` / `llms-full.txt`
2. **Probe before trusting**: a remote MCP URL answers an `initialize` POST (200 = open, 401 = needs OAuth or a key); a stdio server answers `initialize` on stdin. Search results and old blog posts go stale (TanStack's stdio MCP was removed, its hosted one needs an account key).
3. **Reject** when it is: community-only (unless a strong reason), Python-only (no Python here), not pinnable (`@latest` only), able to write to prod or real data with no read-only mode or scopes, API-key auth where OAuth exists, or overlapping an existing skill or MCP server.
4. **Adopt**:
   - skill: vendor per `docs/vendored-skills.md` "Refreshing" (tarball by commit, read it fully, trims + `carsua` notes, license in `docs/vendored-skills-licenses/`, table row)
   - MCP: a **pinned** `.mcp.json` entry (exact version, never `latest`) + a row in `docs/vendored-skills.md` "Dev MCP servers"; read-only mode or scopes where it exists
   - area rule: `.claude/rules/<area>.md` with `paths:` and the overrides of any vendored skill
   - a new rule or skill file name includes its stack or library (`db-postgres`, `blazor-author-component`); only repo-wide process skills go without
5. **Always record the verdict, including "nothing found"**: an adopted row, or a "Deliberately not vendored" / "Dev MCP servers: not added" row with the date and the reason, so the check is not repeated.
6. **An AI / neural model or AI service** also goes on the `/ai` page (`.claude/rules/ai-models.md`).
7. **Ask before adding** a remote OAuth server or anything that can write; a docs-only or read-only stdio server goes in with a line in the final reply. `.mcp.json` servers are dev tools for Claude Code only: nothing ships to the app.
