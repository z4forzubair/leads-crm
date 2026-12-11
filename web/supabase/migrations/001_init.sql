-- Leads CRM: multi-workspace schema for Vercel + Supabase
-- Apply in Supabase SQL editor or via `supabase db push`.

create extension if not exists "pgcrypto";

create type member_role as enum ('owner', 'editor', 'contributor', 'viewer');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null default 'Leads CRM',
  you_name text,
  senders jsonb not null default '[]'::jsonb,
  default_sender text not null default '',
  pipelines jsonb not null default '[]'::jsonb,
  brands jsonb not null default '[]'::jsonb,
  timezone text not null default 'UTC',
  note_limit int not null default 300,
  rules text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  role member_role not null default 'contributor',
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index workspace_members_user_idx on workspace_members(user_id);
create index workspace_members_workspace_idx on workspace_members(workspace_id);

create table workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null,
  role member_role not null default 'contributor',
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (workspace_id, email)
);

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index api_keys_workspace_idx on api_keys(workspace_id);

create table leads (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  id text not null,
  n int not null default 0,
  demo boolean not null default false,
  name text,
  title text,
  company text,
  location text,
  website text,
  linkedin text,
  email text,
  phone text,
  sender text,
  brand text,
  pipeline text,
  campaign text,
  chat_url text,
  stage text not null default 'New',
  tags jsonb not null default '[]'::jsonb,
  refs jsonb not null default '[]'::jsonb,
  linkedin_key text,
  email_key text,
  phone_key text,
  search text[] not null default '{}',
  touches jsonb not null default '{}'::jsonb,
  connected boolean not null default false,
  next_due date,
  next_due_what text,
  last_in date,
  last_out date,
  needs_answer boolean not null default false,
  first_contact date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id)
);

create index leads_workspace_n_idx on leads(workspace_id, n desc);
create index leads_workspace_stage_idx on leads(workspace_id, stage);
create index leads_workspace_next_due_idx on leads(workspace_id, next_due);
create index leads_workspace_needs_answer_idx on leads(workspace_id, needs_answer) where needs_answer = true;
create index leads_workspace_linkedin_key_idx on leads(workspace_id, linkedin_key);
create index leads_workspace_email_key_idx on leads(workspace_id, email_key);
create index leads_workspace_phone_key_idx on leads(workspace_id, phone_key);
create index leads_workspace_search_idx on leads using gin (search);

create table lead_details (
  workspace_id uuid not null,
  id text not null,
  angle text,
  project text,
  context jsonb not null default '[]'::jsonb,
  timeline jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, id),
  foreign key (workspace_id, id) references leads(workspace_id, id) on delete cascade
);

-- Row level security: browser clients use the anon key + user JWT.
alter table workspaces enable row level security;
alter table workspace_members enable row level security;
alter table workspace_invites enable row level security;
alter table api_keys enable row level security;
alter table leads enable row level security;
alter table lead_details enable row level security;

create or replace function public.is_workspace_member(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid()
  );
$$;

create or replace function public.workspace_role(ws uuid)
returns member_role
language sql
stable
security definer
set search_path = public
as $$
  select m.role from workspace_members m
  where m.workspace_id = ws and m.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.can_write_leads(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.workspace_role(ws) in ('owner', 'editor', 'contributor'), false);
$$;

create or replace function public.can_admin(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.workspace_role(ws) in ('owner', 'editor'), false);
$$;

create policy workspaces_select on workspaces
  for select using (public.is_workspace_member(id));
create policy workspaces_update on workspaces
  for update using (public.can_admin(id));

create policy members_select on workspace_members
  for select using (public.is_workspace_member(workspace_id));
create policy members_insert on workspace_members
  for insert with check (public.can_admin(workspace_id) or user_id = auth.uid());
create policy members_update on workspace_members
  for update using (public.can_admin(workspace_id));
create policy members_delete on workspace_members
  for delete using (public.can_admin(workspace_id) or user_id = auth.uid());

create policy invites_select on workspace_invites
  for select using (public.can_admin(workspace_id) or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy invites_write on workspace_invites
  for all using (public.can_admin(workspace_id))
  with check (public.can_admin(workspace_id));

create policy api_keys_select on api_keys
  for select using (public.is_workspace_member(workspace_id));
create policy api_keys_write on api_keys
  for all using (user_id = auth.uid() or public.can_admin(workspace_id))
  with check (user_id = auth.uid() or public.can_admin(workspace_id));

create policy leads_select on leads
  for select using (public.is_workspace_member(workspace_id));
create policy leads_write on leads
  for all using (public.can_write_leads(workspace_id))
  with check (public.can_write_leads(workspace_id));

create policy details_select on lead_details
  for select using (public.is_workspace_member(workspace_id));
create policy details_write on lead_details
  for all using (public.can_write_leads(workspace_id))
  with check (public.can_write_leads(workspace_id));
