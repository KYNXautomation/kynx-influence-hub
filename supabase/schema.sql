-- KYNX creator database. Paste into Supabase: SQL Editor > New query > Run.
-- Safe to run again: it only creates what is missing.
-- Only Google accounts listed in `staff` can read or write anything (row-level security), except that visitors read published open_campaigns.

create table if not exists staff (
  email text primary key,
  role text not null default 'specialists'
);

create table if not exists creators (
  id uuid primary key default gen_random_uuid(),
  tiktok_username text unique not null,
  name text,
  tiktok_url text,
  tiktok_followers bigint,
  ig_url text,
  ig_followers bigint,
  fb_url text,
  fb_followers bigint,
  tier text,
  niche text[] not null default '{}',
  content_style text,
  rate_tt_video numeric,
  contact text,
  response_speed text,
  pic text,
  remarks text,
  followers_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  brand text,
  objective text,
  start_date date,
  end_date date,
  status text
);

create table if not exists creator_campaigns (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references creators(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  platform text,
  pic text,
  stage text,
  progress text,
  risk_level text,
  deliverables_required int,
  deliverables_completed int,
  creator_cost numeric,
  draft_due date,
  post_due date,
  post_date date,
  unique (creator_id, campaign_id)
);

create table if not exists lists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by text default (auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);

create table if not exists list_items (
  list_id uuid not null references lists(id) on delete cascade,
  creator_id uuid not null references creators(id) on delete cascade,
  primary key (list_id, creator_id)
);

-- Campaigns on the public Campaigns page, edited by staff on /workspace/open-campaigns (data: the shape lib/campaignRules.js checks).
create table if not exists open_campaigns (
  id text primary key,
  position int not null default 0,
  published boolean not null default false,
  data jsonb not null,
  -- An uploaded poster is kept inside data; this keeps one campaign under about 500 KB.
  constraint open_campaigns_size check (pg_column_size(data) < 500000)
);
alter table open_campaigns enable row level security;
-- Visitors (not signed in) read published campaigns only; staff read and change all of them (staff_all below).
drop policy if exists open_campaigns_public on open_campaigns;
create policy open_campaigns_public on open_campaigns for select to anon, authenticated using (published);

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists creators_touch on creators;
create trigger creators_touch before update on creators for each row execute function touch_updated_at();

-- TikTok profile picture, copied into the public "avatars" Storage bucket by the tiktok-followers function.
alter table creators add column if not exists avatar_url text;
-- TikTok bio and latest video captions, also saved by tiktok-followers; scripts/niche_guess.py reads them to suggest niches.
alter table creators add column if not exists tiktok_bio text;
alter table creators add column if not exists tiktok_captions text;
-- KYNX roster from "KYNX Creator's Information and Campaigns" (synced hourly by supabase/functions/creators-sheet): Exclusive or Non-exclusive, and the talent manager.
alter table creators add column if not exists kynx_contract text;
alter table creators add column if not exists talent_manager text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 300000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Every tracker row in the Lark export is POSTED. A campaign logged as PITCHED, or a TTO KOL who fell out (DROPPED), does not count as working with KYNX.
-- Dropped and made again so c.* picks up new creator columns (a view keeps the column list it was made with).
drop view if exists creator_summary;
create view creator_summary with (security_invoker = on) as
select c.*,
  coalesce(h.n, 0)::int as campaign_count,
  coalesce(h.worked, 0) > 0 as worked_with_us
from creators c
left join (
  select creator_id, count(*) as n, count(*) filter (where coalesce(stage, 'POSTED') not in ('PITCHED', 'DROPPED')) as worked
  from creator_campaigns group by creator_id
) h on h.creator_id = c.id;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  -- Google sign-ins only: an email/password account could claim a staff address without owning it.
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'google'
    and exists (select 1 from staff where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function is_staff() from public, anon;
grant execute on function is_staff() to authenticated;

alter table staff enable row level security;
alter table creators enable row level security;
alter table campaigns enable row level security;
alter table creator_campaigns enable row level security;
alter table lists enable row level security;
alter table list_items enable row level security;

-- Staff list, edited by admins on the site's Staff page. person pins a specialist or talent manager to their own name.
alter table staff add column if not exists person text;
do $$ begin
  alter table staff add constraint staff_role check (role in ('admin', 'finance', 'talents', 'specialists'));
exception when duplicate_object then null;
end $$;

create or replace function staff_clean() returns trigger language plpgsql as $$
begin
  new.email = lower(trim(new.email));
  new.person = nullif(trim(new.person), '');
  return new;
end $$;
drop trigger if exists staff_clean on staff;
create trigger staff_clean before insert or update on staff for each row execute function staff_clean();

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'google'
    and exists (select 1 from staff where email = lower(auth.jwt() ->> 'email') and role = 'admin');
$$;
revoke execute on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated;

-- Nobody locks the team out: an admin cannot remove or demote their own account, and the last admin always stays.
create or replace function staff_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' and old.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and (tg_op = 'DELETE' or new.role <> 'admin' or new.email <> old.email) then
    raise exception 'You cannot remove or change your own account.';
  end if;
  if not exists (select 1 from staff where role = 'admin') then
    raise exception 'Keep at least one admin.';
  end if;
  return null;
end $$;
drop trigger if exists staff_guard on staff;
create trigger staff_guard after update or delete on staff for each row execute function staff_guard();

-- Each person reads only their own row; admins read and change everyone.
drop policy if exists staff_read on staff;
create policy staff_read on staff for select to authenticated using (is_staff() and email = lower(auth.jwt() ->> 'email'));
drop policy if exists staff_admin on staff;
create policy staff_admin on staff for all to authenticated using (is_admin()) with check (is_admin());

do $$
declare t text;
begin
  foreach t in array array['creators', 'campaigns', 'creator_campaigns', 'lists', 'list_items', 'open_campaigns'] loop
    execute format('drop policy if exists staff_all on %I', t);
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

-- New Supabase projects may not expose new tables to the API; row-level security above still decides what each row shows.
grant usage on schema public to authenticated, service_role;
grant usage on schema public to anon;
grant select, insert, update, delete on staff, creators, campaigns, creator_campaigns, lists, list_items, open_campaigns to authenticated, service_role;
grant select on open_campaigns to anon;
grant select on creator_summary to authenticated, service_role;
notify pgrst, 'reload schema';

-- Add the first admin once here; after that, admins manage everyone on the site's Staff page:
-- insert into staff (email, role) values ('name@gmail.com', 'admin') on conflict (email) do update set role = excluded.role;

-- TikTok refresh (followers, tier, profile picture): run this block once, after deploying the Edge Function "tiktok-followers"
-- with "Verify JWT" turned off (it takes no input). Running it again replaces the schedule.
-- The dashboard may give the function its own name (live: swift-task); the URL below must use that name.
-- create extension if not exists pg_cron;
-- create extension if not exists pg_net;
-- select cron.schedule('tiktok-followers', '*/20 * * * *',
--   $$ select net.http_post(url := 'https://qbihptzuxlmzwsovjcrm.supabase.co/functions/v1/swift-task', timeout_milliseconds := 150000) $$);
