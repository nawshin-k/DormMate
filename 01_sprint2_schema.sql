-- =========================================================
-- DormMate · Sprint 2 database
-- Run this whole file once in Supabase: SQL Editor → New query → paste → Run.
-- It is safe to run again: it updates functions and rules without deleting data.
--
-- What it creates
--   profiles  one row per account (role: student, owner or admin)
--   listings  rooms, seats, hostels and messes posted by owners
--   reports   "Report this listing" from students, handled by admins
--   storage   listing-photos (public) and ownership-proofs (private)
--
-- Security rules (Row Level Security)
--   • Nobody can make themselves an admin. Admins are set by the team (see the end of this file).
--   • Students see approved listings only. Owners also see their own. Admins see everything.
--   • Only owners can add listings, and every new listing waits for an admin.
--   • Only admins can approve, reject or remove a listing.
-- =========================================================


-- ---------- Profiles ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  role        text not null default 'student' check (role in ('student', 'owner', 'admin')),
  role_chosen boolean not null default false,       -- false only for a new Google account that hasn't picked student/owner yet
  first_name  text,
  last_name   text,
  dob         date,
  gender      text,
  phone       text,
  university  text default 'North South University',
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Helpers used by the security rules. "security definer" lets them read profiles
-- without being blocked by the rules they are part of.
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create or replace function public.display_name(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '')
  from public.profiles where id = uid
$$;

-- When someone signs up (email or Google), create their profile.
-- The role comes from the sign-up form, but only student or owner is accepted: never admin.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted text := m ->> 'role';
  whole_name text := coalesce(m ->> 'full_name', m ->> 'name', '');
begin
  insert into public.profiles (id, email, role, role_chosen, first_name, last_name, dob, gender, phone)
  values (
    new.id,
    new.email,
    case when wanted in ('student', 'owner') then wanted else 'student' end,
    coalesce(wanted in ('student', 'owner'), false),
    coalesce(nullif(m ->> 'first_name', ''), nullif(split_part(whole_name, ' ', 1), '')),
    coalesce(nullif(m ->> 'last_name', ''), nullif(trim(substr(whole_name, length(split_part(whole_name, ' ', 1)) + 1)), '')),
    case when (m ->> 'dob') ~ '^\d{4}-\d{2}-\d{2}$' then (m ->> 'dob')::date end,
    nullif(m ->> 'gender', ''),
    nullif(m ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit their own name, phone etc., but not their role or email.
create or replace function public.protect_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.role is distinct from old.role
       or new.role_chosen is distinct from old.role_chosen
       or new.id is distinct from old.id
       or new.email is distinct from old.email then
      raise exception 'You can''t change your role or email here.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile();

-- A new Google account picks student or owner once (the tab they chose on the login page).
create or replace function public.choose_role(new_role text)
returns text language plpgsql security definer set search_path = public as $$
declare result text;
begin
  if new_role not in ('student', 'owner') then
    raise exception 'Role must be student or owner.';
  end if;
  update public.profiles set role = new_role, role_chosen = true
  where id = auth.uid() and role_chosen = false
  returning role into result;
  return coalesce(result, public.my_role());
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.choose_role(text) from public, anon;
grant execute on function public.choose_role(text) to authenticated;

drop policy if exists "Read own profile, admins read all" on public.profiles;
create policy "Read own profile, admins read all" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "Edit own profile, admins edit all" on public.profiles;
create policy "Edit own profile, admins edit all" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());


-- ---------- Listings ----------
create table if not exists public.listings (
  id             bigint generated always as identity primary key,
  owner_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  owner_name     text,                                  -- filled in automatically, shown on the listing page
  title          text not null check (char_length(title) between 3 and 120),
  type           text not null check (type in ('seat', 'flat', 'hostel', 'mess')),
  gender         text not null default 'any' check (gender in ('female', 'male', 'any')),
  description    text not null default '',
  address        text not null default '',
  area           text not null default 'Bashundhara R/A',
  pin_x          numeric,                               -- map pin, % across the demo map
  pin_y          numeric,
  distance_km    numeric(4, 1),
  rent           integer not null default 0 check (rent >= 0),
  total_seats    integer not null default 1 check (total_seats >= 1),
  seats_left     integer not null default 1 check (seats_left >= 0),
  advance_months integer not null default 1 check (advance_months between 0 and 12),
  available_from date,
  gate_time      time,
  amenities      text[] not null default '{}',
  photos         text[] not null default '{}',          -- paths in the listing-photos bucket, first one is the cover
  proof_path     text,                                  -- path in the ownership-proofs bucket
  status         text not null default 'pending' check (status in ('draft', 'pending', 'approved', 'rejected', 'removed')),
  reject_reason  text,
  last_confirmed timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint seats_left_not_more_than_total check (seats_left <= total_seats)
);
create index if not exists listings_status_idx on public.listings (status);
create index if not exists listings_owner_idx on public.listings (owner_id);
alter table public.listings enable row level security;

-- Rules the database enforces on every listing change, whatever the website sends.
create or replace function public.guard_listing()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();

  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.owner_id := auth.uid();
      if new.status is distinct from 'draft' then new.status := 'pending'; end if;
      new.last_confirmed := now();
    else
      if old.status = 'removed' then
        raise exception 'This listing was removed by an admin.';
      end if;
      if new.owner_id is distinct from old.owner_id then
        raise exception 'You can''t move a listing to another owner.';
      end if;
      if new.status is distinct from old.status and new.status not in ('draft', 'pending') then
        raise exception 'Only an admin can approve or reject a listing.';
      end if;
      -- Changing what students see on a live listing sends it back for review.
      if old.status = 'approved' and new.status = 'approved' and
         (new.title, new.type, new.gender, new.description, new.address, new.area, new.rent, new.photos, new.pin_x, new.pin_y)
         is distinct from
         (old.title, old.type, old.gender, old.description, old.address, old.area, old.rent, old.photos, old.pin_x, old.pin_y) then
        new.status := 'pending';
      end if;
      -- "Still available" can only stamp the current time.
      if new.last_confirmed is distinct from old.last_confirmed then new.last_confirmed := now(); end if;
    end if;
  end if;

  if tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id then
    new.owner_name := public.display_name(new.owner_id);
  end if;
  if new.status <> 'rejected' then new.reject_reason := null; end if;
  return new;
end $$;

drop trigger if exists guard_listing on public.listings;
create trigger guard_listing
  before insert or update on public.listings
  for each row execute function public.guard_listing();

drop policy if exists "See approved listings, your own, or all if admin" on public.listings;
create policy "See approved listings, your own, or all if admin" on public.listings
  for select to anon, authenticated
  using (status = 'approved' or owner_id = auth.uid() or public.is_admin());

drop policy if exists "Owners add listings" on public.listings;
create policy "Owners add listings" on public.listings
  for insert to authenticated
  with check (owner_id = auth.uid() and public.my_role() = 'owner');

drop policy if exists "Owners edit their listings, admins edit all" on public.listings;
create policy "Owners edit their listings, admins edit all" on public.listings
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "Owners delete their listings, admins delete all" on public.listings;
create policy "Owners delete their listings, admins delete all" on public.listings
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());


-- ---------- Reports ----------
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  listing_id  bigint not null references public.listings (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason      text not null,
  details     text not null default '',
  status      text not null default 'open' check (status in ('open', 'dismissed', 'owner_asked', 'listing_removed')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz
);
create index if not exists reports_status_idx on public.reports (status);
alter table public.reports enable row level security;

drop policy if exists "Anyone logged in can report" on public.reports;
create policy "Anyone logged in can report" on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');

drop policy if exists "See your own reports, admins see all" on public.reports;
create policy "See your own reports, admins see all" on public.reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

drop policy if exists "Admins handle reports" on public.reports;
create policy "Admins handle reports" on public.reports
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- ---------- Storage (photos and ownership proof) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg', 'image/png']),
  ('ownership-proofs', 'ownership-proofs', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

-- Files go in a folder named after the user's id: <user id>/<file name>
drop policy if exists "Owners upload listing photos" on storage.objects;
create policy "Owners upload listing photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Anyone can see listing photos" on storage.objects;
create policy "Anyone can see listing photos" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'listing-photos');

drop policy if exists "Owners delete their listing photos" on storage.objects;
create policy "Owners delete their listing photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owners upload ownership proof" on storage.objects;
create policy "Owners upload ownership proof" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ownership-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owner and admins see ownership proof" on storage.objects;
create policy "Owner and admins see ownership proof" on storage.objects
  for select to authenticated
  using (bucket_id = 'ownership-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));


-- ---------- Let the website reach the tables ----------
-- (Needed when "Grant API access to new tables automatically" was off
--  when the project was created. Harmless if it was on.)
grant usage on schema public to anon, authenticated;
grant select on public.listings to anon;
grant select, insert, update, delete on public.profiles, public.listings, public.reports to authenticated;
grant execute on function public.my_role(), public.is_admin(), public.display_name(uuid) to anon, authenticated;


-- =========================================================
-- Making someone an admin (the team does this, never the website)
--   1. Authentication → Users → Add user → enter email + password, tick "Auto Confirm User"
--   2. Run this here, with their email:
--        update public.profiles set role = 'admin', role_chosen = true
--        where email = 'dormmate.admin@gmail.com';
-- =========================================================
