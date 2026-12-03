-- Webgrit CRM Upgrade Migration (Idempotent)
-- Run this in Supabase Dashboard -> SQL Editor

-- 1. Team Profiles (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text unique not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (
    auth.uid() = id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- Backfill existing auth users into profiles
insert into public.profiles (id, full_name, email, role)
select
  id,
  coalesce(raw_user_meta_data->>'full_name', split_part(email, '@', 1)),
  email,
  'admin'
from auth.users
on conflict (id) do nothing;

-- Auto-create profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Extend Leads Table (CRM + Post-Sale Delivery & Billing)
alter table public.leads
  add column if not exists email text,
  add column if not exists company_name text,
  add column if not exists website_url text,
  add column if not exists lead_source text default 'Other',
  add column if not exists priority text default 'medium',
  add column if not exists assigned_to uuid references public.profiles(id) on delete set null,
  add column if not exists proposal_url text,
  add column if not exists expected_close_date date,
  add column if not exists lost_reason text,
  add column if not exists won_at timestamptz,
  add column if not exists lost_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists phone_normalized text,
  add column if not exists project_status text default 'Not Started',
  add column if not exists payment_status text default 'Unpaid',
  add column if not exists amount_paid numeric default 0,
  add column if not exists renewal_date date;

-- Normalize legacy 'New' stage to 'New Lead'
update public.leads
set pipeline_stage = 'New Lead'
where pipeline_stage = 'New';

-- Backfill normalized phone numbers
update public.leads
set phone_normalized = right(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g'), 10)
where phone_number is not null and phone_normalized is null;

-- Auto-update updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists leads_set_updated_at on public.leads;
create trigger leads_set_updated_at
  before update on public.leads
  for each row execute procedure public.set_updated_at();

-- 3. Lead Activities Timeline
create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in ('note', 'call', 'whatsapp', 'email', 'meeting', 'stage_change', 'system')),
  summary text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.lead_activities enable row level security;

drop policy if exists "Authenticated users can manage lead activities" on public.lead_activities;
create policy "Authenticated users can manage lead activities"
  on public.lead_activities for all
  to authenticated
  using (true)
  with check (true);

-- 4. Multi-Task Follow-ups
create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  title text not null,
  task_type text not null default 'follow_up' check (task_type in ('call', 'whatsapp', 'email', 'meeting', 'proposal', 'follow_up')),
  due_at timestamptz not null,
  completed_at timestamptz,
  outcome text,
  created_at timestamptz not null default now()
);

alter table public.follow_up_tasks enable row level security;

drop policy if exists "Authenticated users can manage follow up tasks" on public.follow_up_tasks;
create policy "Authenticated users can manage follow up tasks"
  on public.follow_up_tasks for all
  to authenticated
  using (true)
  with check (true);

-- 5. Synced CRM Settings
create table if not exists public.crm_settings (
  id text primary key default 'default',
  company_name text not null default 'Webgrit',
  services jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  whatsapp_templates jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.crm_settings enable row level security;

drop policy if exists "Authenticated users can read crm settings" on public.crm_settings;
create policy "Authenticated users can read crm settings"
  on public.crm_settings for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can upsert crm settings" on public.crm_settings;
create policy "Authenticated users can upsert crm settings"
  on public.crm_settings for all
  to authenticated
  using (true)
  with check (true);

-- 6. Indexes
create index if not exists idx_leads_active_stage on public.leads(is_deleted, pipeline_stage);
create index if not exists idx_leads_followup on public.leads(follow_up_date) where is_deleted = false;
create index if not exists idx_leads_phone_norm on public.leads(phone_normalized);
create index if not exists idx_activities_lead on public.lead_activities(lead_id, created_at desc);
create index if not exists idx_tasks_due on public.follow_up_tasks(due_at) where completed_at is null;
