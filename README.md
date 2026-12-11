# Leads CRM

A lead CRM you can use from **Claude, Grok, ChatGPT, and a web UI** — same data everywhere.

Outreach usually ends up spread across chats, so when a lead replies you can't find what you sent them. This CRM keeps it in one place and stays **token-cheap for AIs**: a handful of intent tools, compact list payloads, and full history only for the lead in focus.

## What's in this repo

| Path | Purpose |
| --- | --- |
| `web/` | Hosted app (Next.js on Vercel + Supabase): UI, REST API, MCP endpoint |
| `skills/leads-crm/` | Claude skill that talks to the hosted CRM via MCP/REST |
| `skills/leads-crm/assets/` | Legacy Claude artifact page (optional; export from here to migrate) |

## Quick start (hosted)

See [`web/README.md`](web/README.md).

1. Apply `web/supabase/migrations/001_init.sql` in Supabase.
2. Deploy `web/` to Vercel with the env vars in `web/.env.example`.
3. Sign in, invite teammates, create an AI key.
4. Connect Claude / Grok MCP to `https://<your-app>/api/mcp`.
5. Import a **JSON backup** (or CSV) from your old Claude CRM.

## Using it from chat

| You say | The AI |
| --- | --- |
| "Add this lead" + profile | Dedupes, saves context |
| "Write a connection note and email for L12" | Drafts + plans send dates |
| "Maya replied: …" | Logs reply, loads history, drafts next message |
| "What's due today?" | Due follow-ups + leads waiting on you |

## Claude-only legacy

The original Claude artifact CRM still lives under `skills/leads-crm/assets/`. Prefer the hosted app when you use more than one AI. Export **backup (JSON)** from the Claude page before switching so timelines come along.

## License

MIT
