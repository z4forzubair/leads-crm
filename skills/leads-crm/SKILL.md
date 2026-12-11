---
name: leads-crm
description: "The user's shared lead CRM (hosted). Use whenever a lead or prospect comes up: add or find leads, log messages and replies, plan follow-ups, see what's due, or connect to the CRM."
---

# Leads CRM (hosted)

Leads CRM is a shared workspace (Vercel + Supabase) that holds every lead: who they are, what was found about them, every message planned, sent and received, and the stage. Claude, Grok, and teammates all use the same store. The user should never have to paste a lead's details again: when a lead comes up, load it from the CRM first.

## Connect
Prefer the **leads-crm MCP** tools when they are available (`whats_due`, `find_lead`, `get_lead`, `add_or_update_lead`, `plan_outreach`, `mark_sent`, `log_event`, `get_settings`).

If MCP is not available but the user gave a CRM base URL and API key (`lcrm_…`), call the REST API with `Authorization: Bearer <key>`:

| Intent | Call |
| --- | --- |
| Settings (once/conversation) | `GET /api/v1/settings` |
| What's due | `GET /api/v1/due` |
| Find | `GET /api/v1/find?email=&linkedin=&phone=&q=` |
| Get one lead | `GET /api/v1/leads/<ID>` |
| Add/update | `POST /api/v1/leads` |
| Plan outreach | `POST /api/v1/plan` |
| Mark sent | `POST /api/v1/mark-sent` |
| Log reply/event | `POST /api/v1/log` |

If neither MCP nor URL+key is available, ask for the CRM URL and an API key (from the CRM's **AI keys** page), and never guess lead data.

## Saving tokens
1. Call `whats_due` / `find_lead` / list first — they return **compact** summaries only.
2. Call `get_lead` only for the lead in focus.
3. Load `get_settings` once per conversation (senders, pipelines, timezone, rules).
4. Never dump every lead's timeline into the chat.

## The user's rules
`settings.rules` is free text from the user (e.g. "Mark emails sent only when I say so"). Follow it whenever you work on leads. Where it conflicts with a default here, it wins.

## Data model (same as before)
Dates are `YYYY-MM-DD` in the workspace timezone. Lead IDs look like `L12`.

**Summary fields:** name, title, company, location, website, linkedin, email, phone, sender, brand, pipeline, campaign, chatUrl, stage, tags, refs, plus derived `touches`, `connected`, `nextDue`, `nextDueWhat`, `lastIn`, `lastOut`, `needsAnswer`, `firstContact`.

**Details (on get_lead only):** `angle`, `project`, `context` (`[{heading, link, text}]`), `timeline` items (`kind`, `round`, `label`, `channel`, `subject`, `body`, `planned`, `date`, `status`).

Timeline `kind`: `invite`, `inmail`, `email`, `dm`, `message`, `call`, `reply`, `note`, `event`.  
Statuses: `draft`, `scheduled`, `sent`, `skipped`, `received`, `done`.

Stages: New → Initiated → Contacted → Replied; then Meeting, Proposal, Client, Lost, Not interested (manual).

## Operations
**Find a lead.** Use the strongest key: email, LinkedIn URL, phone, external ref, else one distinctive search token. If several match, show ID/name/company/stage and ask which. Then `get_lead`.

**Add a lead.** Dedupes automatically. Include profile text in `context` under "LinkedIn profile" (verbatim, drop page boilerplate).

**Plan outreach.** `plan_outreach` with draft/scheduled items. Connection notes must stay within `noteLimit`.

**Mark sent.** When you hand the user a message to send now, mark it sent unless their rules say otherwise.

**Log reply.** `log_event` with `kind: "reply"` and their exact words, then draft the next response from history.

**What's due.** `whats_due` — show ID, name, what is due; open details only for leads they pick.

**Change stage.** Client / Lost / Not interested skips pending drafts.

## After each change
Reply in a line or two: what changed, stage, what is due next, and the lead ID.
