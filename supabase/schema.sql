-- DC-BOT database schema
-- Run this once in the Supabase SQL Editor for the dedicated DC-BOT project.

create table if not exists public.guild_configs (
  guild_id text primary key,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint guild_configs_config_is_object check (jsonb_typeof(config) = 'object')
);

alter table public.guild_configs enable row level security;

-- The bot accesses this table only from the trusted Pella backend.
-- No browser role receives table access or an RLS policy.
revoke all on table public.guild_configs from public, anon, authenticated;
grant all on table public.guild_configs to service_role;
