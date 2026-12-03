-- Webgrit CRM Follow-Up Engine Upgrade (Idempotent)
-- Run in Supabase Dashboard -> SQL Editor (after 001_crm_upgrade.sql)

-- 1. Follow-up cadence & attempt tracking on leads
alter table public.leads
  add column if not exists followup_attempts int not null default 0,
  add column if not exists snooze_count int not null default 0,
  add column if not exists last_contacted_at timestamptz;

-- 2. Attempt & snooze tracking on follow_up_tasks
alter table public.follow_up_tasks
  add column if not exists attempt_number int not null default 1,
  add column if not exists snooze_count int not null default 0,
  add column if not exists priority text not null default 'medium';

-- 3. Index for stale/high-attempt follow-up queries
create index if not exists idx_leads_last_contacted on public.leads(last_contacted_at) where is_deleted = false;
