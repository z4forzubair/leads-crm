# Deploy Leads CRM (Vercel + Supabase)

## 1. Supabase

1. Create a project.
2. SQL editor → run `web/supabase/migrations/001_init.sql`.
3. Authentication → enable **Email** (magic link).
4. Add your Vercel URL to Auth → URL configuration → Redirect URLs:
   - `https://YOUR_APP.vercel.app/api/auth/callback`

## 2. Vercel

1. Import the GitHub repo.
2. Set **Root Directory** to `web`.
3. Environment variables:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (server only) |

4. Deploy.

## 3. First use

1. Open the site → Sign in with email.
2. **Team** → invite teammates.
3. **AI keys** → create `lcrm_…` key.
4. **Connect** → copy MCP config into Claude / Cursor / Grok.
5. **Import** → upload Claude CRM **JSON backup** (preferred) or CSV.

## 4. Claude skill

Re-upload `skills/leads-crm` (or the zip from `python3 tools/build.py`) so Claude uses MCP/REST instead of the old artifact database.
