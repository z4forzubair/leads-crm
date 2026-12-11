# Leads CRM (hosted)

Shared lead CRM for Claude, Grok, ChatGPT, and teammates. Deploy on **Vercel** with **Supabase**.

## Why this shape

The old Claude-only CRM was cheap because it used a **tiny intent surface** and a **two-tier data model** (compact lists vs full details). This app keeps that:

- 8 MCP tools / REST endpoints (`whats_due`, `find_lead`, `get_lead`, …)
- Compact JSON for lists; full timeline only on `get_lead`
- Server-side stage / due / needsAnswer derivation

## Setup

1. Create a Supabase project. In the SQL editor, run `supabase/migrations/001_init.sql`.
2. Enable Email auth (magic link) in Supabase Auth.
3. In Vercel, import this `web/` directory (or the monorepo with Root Directory = `web`).
4. Set env vars from `.env.example`.
5. Deploy. Open the app, sign in, invite teammates, create an **AI key**.

### Local without Supabase

```bash
cd web
npm install
npm run dev
```

With no Supabase env vars, the API uses an in-memory store. Open `/login` → **Enter demo CRM**.

## Connect AIs

1. Create a key under **AI keys** (`lcrm_…`).
2. **MCP** (Claude Desktop / Cowork, Cursor, Grok): point at `https://<host>/api/mcp` with `Authorization: Bearer lcrm_…` (see **Connect** in the app).
3. **Claude skill**: upload/update `skills/leads-crm` from the repo root.
4. **ChatGPT Actions**: import `/openapi.yaml`.

## Import from Claude CRM

Prefer **Export backup** (JSON) on the Claude page so timelines survive. CSV import works for summaries only.

## Scripts

```bash
npm test          # vitest (derive, CRM ops, CSV import)
npm run build     # next build
npm run lint
```
