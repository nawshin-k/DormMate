-- =========================================================
-- DormMate · Sprint 3 database: choose and book
-- Run AFTER 01_sprint2_schema.sql. Paste the whole file into
-- SQL Editor → New query → Run. Safe to run again.
--
-- What it adds
--   saved_listings    students bookmark listings
--   visits            students ask to visit, owners accept or decline
--   bookings          students ask to book a seat, owners accept or decline
--   tenancies         made when an owner accepts a booking (takes one seat)
--   roommate_profiles students' roommate preferences, used for matching
--
-- Rules
--   • Only students save, visit, book and make a roommate profile.
--   • Owners only see requests for their own listings, and only they can accept or decline.
--   • Accepting a booking takes a seat. When no seats are left, no more bookings can be accepted.
--   • Changes to requests go through functions (respond_visit, respond_booking, cancel_request),
--     so nobody can edit a request directly.
-- =========================================================


-- ---------- Helpers ----------
create or replace function public.my_gender()
returns text language sql stable security definer set search_path = public as $$
  select lower(gender) from public.profiles where id = auth.uid()
$$;

-- Throws if the listing can't be visited or booked by this student
create or replace function public.check_listing_for_student(lid bigint, for_booking boolean)
returns public.listings language plpgsql stable security definer set search_path = public as $$
declare l public.listings; g text := public.my_gender();
begin
  select * into l from public.listings where id = lid;
  if l.id is null or l.status <> 'approved' then
    raise exception 'This listing isn''t available.';
  end if;
  if l.gender in ('female', 'male') and g in ('female', 'male') and g <> l.gender then
    raise exception 'This place is for % students only.', l.gender;
  end if;
  if for_booking and l.seats_left < 1 then
    raise exception 'Sorry, there are no seats left in this listing.';
  end if;
  return l;
end $$;


-- ---------- Saved listings ----------
create table if not exists public.saved_listings (
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  listing_id bigint not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, listing_id)
);
alter table public.saved_listings enable row level security;

drop policy if exists "Students see their saved listings" on public.saved_listings;
create policy "Students see their saved listings" on public.saved_listings
  for select to authenticated using (student_id = auth.uid());
drop policy if exists "Students save listings" on public.saved_listings;
create policy "Students save listings" on public.saved_listings
  for insert to authenticated with check (student_id = auth.uid() and public.my_role() = 'student');
drop policy if exists "Students unsave listings" on public.saved_listings;
create policy "Students unsave listings" on public.saved_listings
  for delete to authenticated using (student_id = auth.uid());


-- ---------- Visits ----------
create table if not exists public.visits (
  id            bigint generated always as identity primary key,
  listing_id    bigint not null references public.listings (id) on delete cascade,
  student_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  owner_id      uuid references public.profiles (id) on delete cascade,  -- filled in automatically
  student_name  text,
  listing_title text,
  visit_date    date not null,
  visit_time    text not null,
  note          text not null default '',
  status        text not null default 'requested' check (status in ('requested', 'accepted', 'declined', 'cancelled')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create index if not exists visits_owner_idx on public.visits (owner_id, status);
create index if not exists visits_student_idx on public.visits (student_id, status);
-- one open visit request per student per listing
create unique index if not exists visits_one_open on public.visits (listing_id, student_id) where status in ('requested', 'accepted');
alter table public.visits enable row level security;


-- ---------- Bookings ----------
create table if not exists public.bookings (
  id            bigint generated always as identity primary key,
  listing_id    bigint not null references public.listings (id) on delete cascade,
  student_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  owner_id      uuid references public.profiles (id) on delete cascade,
  student_name  text,
  listing_title text,
  move_in       date,
  note          text not null default '',
  status        text not null default 'requested' check (status in ('requested', 'accepted', 'declined', 'cancelled')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create index if not exists bookings_owner_idx on public.bookings (owner_id, status);
create index if not exists bookings_student_idx on public.bookings (student_id, status);
create unique index if not exists bookings_one_open on public.bookings (listing_id, student_id) where status in ('requested', 'accepted');
alter table public.bookings enable row level security;


-- Fill in owner, names and check the listing when a student sends a request
create or replace function public.prepare_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare l public.listings;
begin
  if public.my_role() is distinct from 'student' then
    raise exception 'Only students can send requests.';
  end if;
  l := public.check_listing_for_student(new.listing_id, tg_table_name = 'bookings');
  new.student_id := auth.uid();
  new.owner_id := l.owner_id;
  new.student_name := public.display_name(auth.uid());
  new.listing_title := l.title;
  new.status := 'requested';
  new.responded_at := null;
  new.created_at := now();
  if tg_table_name = 'visits' then
    if new.visit_date < current_date then
      raise exception 'Please pick today or a later date.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists prepare_visit on public.visits;
create trigger prepare_visit before insert on public.visits
  for each row execute function public.prepare_request();
drop trigger if exists prepare_booking on public.bookings;
create trigger prepare_booking before insert on public.bookings
  for each row execute function public.prepare_request();

-- Who can see and send requests (no update/delete rules: changes go through the functions below)
drop policy if exists "Student, owner and admins see visits" on public.visits;
create policy "Student, owner and admins see visits" on public.visits
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());
drop policy if exists "Students request visits" on public.visits;
create policy "Students request visits" on public.visits
  for insert to authenticated with check (student_id = auth.uid());

drop policy if exists "Student, owner and admins see bookings" on public.bookings;
create policy "Student, owner and admins see bookings" on public.bookings
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());
drop policy if exists "Students request bookings" on public.bookings;
create policy "Students request bookings" on public.bookings
  for insert to authenticated with check (student_id = auth.uid());


-- ---------- Tenancies ----------
create table if not exists public.tenancies (
  id           bigint generated always as identity primary key,
  listing_id   bigint not null references public.listings (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  booking_id   bigint references public.bookings (id) on delete set null,
  student_name text,
  rent         integer not null,
  start_date   date not null default current_date,
  status       text not null default 'active' check (status in ('active', 'ended')),
  created_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create index if not exists tenancies_student_idx on public.tenancies (student_id, status);
create index if not exists tenancies_owner_idx on public.tenancies (owner_id, status);
create unique index if not exists tenancies_one_active on public.tenancies (listing_id, student_id) where status = 'active';
alter table public.tenancies enable row level security;

drop policy if exists "Tenant, owner and admins see tenancies" on public.tenancies;
create policy "Tenant, owner and admins see tenancies" on public.tenancies
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());


-- ---------- Owner answers a visit ----------
create or replace function public.respond_visit(visit_id bigint, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v public.visits;
begin
  select * into v from public.visits where id = visit_id for update;
  if v.id is null or v.owner_id is distinct from auth.uid() then
    raise exception 'You can only answer visits to your own listings.';
  end if;
  if v.status <> 'requested' then
    raise exception 'This visit was already %.', v.status;
  end if;
  update public.visits set status = case when accept then 'accepted' else 'declined' end, responded_at = now()
  where id = visit_id returning status into v.status;
  return v.status;
end $$;

-- ---------- Owner answers a booking (accepting takes a seat and starts the tenancy) ----------
create or replace function public.respond_booking(booking_id bigint, accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare b public.bookings; l public.listings;
begin
  select * into b from public.bookings where id = booking_id for update;
  if b.id is null or b.owner_id is distinct from auth.uid() then
    raise exception 'You can only answer bookings for your own listings.';
  end if;
  if b.status <> 'requested' then
    raise exception 'This booking was already %.', b.status;
  end if;
  if not accept then
    update public.bookings set status = 'declined', responded_at = now() where id = booking_id;
    return 'declined';
  end if;
  select * into l from public.listings where id = b.listing_id for update;
  if l.seats_left < 1 then
    raise exception 'No seats left. Decline this request or add a seat to the listing first.';
  end if;
  update public.listings set seats_left = seats_left - 1 where id = l.id;
  insert into public.tenancies (listing_id, student_id, owner_id, booking_id, student_name, rent, start_date)
  values (l.id, b.student_id, b.owner_id, b.id, b.student_name, l.rent, greatest(coalesce(b.move_in, l.available_from, current_date), current_date));
  update public.bookings set status = 'accepted', responded_at = now() where id = booking_id;
  return 'accepted';
end $$;

-- ---------- Student cancels their own request ----------
create or replace function public.cancel_request(kind text, request_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if kind = 'visit' then
    update public.visits set status = 'cancelled', responded_at = now()
    where id = request_id and student_id = auth.uid() and status in ('requested', 'accepted');
  elsif kind = 'booking' then
    update public.bookings set status = 'cancelled', responded_at = now()
    where id = request_id and student_id = auth.uid() and status = 'requested';
  else
    raise exception 'Unknown request type.';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'This request can''t be cancelled.'; end if;
  return 'cancelled';
end $$;


-- ---------- Roommate profiles ----------
create table if not exists public.roommate_profiles (
  student_id   uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  visible      boolean not null default true,          -- show me to other students
  first_name   text,                                   -- copied from the profile
  last_initial text,
  gender       text,                                   -- copied from the profile: female / male / other
  university   text,
  area         text not null default 'Bashundhara R/A', -- or 'Any area'
  roommate_gender text not null default 'same' check (roommate_gender in ('female', 'male', 'same')),
  budget_min   integer not null default 4000 check (budget_min >= 0),
  budget_max   integer not null default 6000,
  sleep        text not null default 'early' check (sleep in ('early', 'late')),
  tidy         text not null default 'fairly' check (tidy in ('very', 'fairly', 'relaxed')),
  smoke        boolean not null default false,
  study        text not null default 'campus' check (study in ('home', 'campus')),
  about        text not null default '' check (char_length(about) <= 200),
  updated_at   timestamptz not null default now(),
  constraint budget_range check (budget_max >= budget_min)
);
alter table public.roommate_profiles enable row level security;

create or replace function public.prepare_roommate_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if auth.uid() is not null then
    new.student_id := auth.uid();   -- from the website: always your own profile
  end if;
  select * into p from public.profiles where id = new.student_id;
  if p.role is distinct from 'student' then
    raise exception 'Only students can make a roommate profile.';
  end if;
  new.first_name := p.first_name;
  new.last_initial := upper(left(coalesce(p.last_name, ''), 1));
  new.gender := case when lower(p.gender) in ('female', 'male') then lower(p.gender) else 'other' end;
  new.university := p.university;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists prepare_roommate_profile on public.roommate_profiles;
create trigger prepare_roommate_profile before insert or update on public.roommate_profiles
  for each row execute function public.prepare_roommate_profile();

drop policy if exists "Students see visible roommate profiles" on public.roommate_profiles;
create policy "Students see visible roommate profiles" on public.roommate_profiles
  for select to authenticated
  using (student_id = auth.uid() or (visible and public.my_role() = 'student') or public.is_admin());
drop policy if exists "Students make their roommate profile" on public.roommate_profiles;
create policy "Students make their roommate profile" on public.roommate_profiles
  for insert to authenticated with check (student_id = auth.uid());
drop policy if exists "Students edit their roommate profile" on public.roommate_profiles;
create policy "Students edit their roommate profile" on public.roommate_profiles
  for update to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "Students delete their roommate profile" on public.roommate_profiles;
create policy "Students delete their roommate profile" on public.roommate_profiles
  for delete to authenticated using (student_id = auth.uid());


-- ---------- Who already lives in a listing (for "Current flatmates") ----------
-- Shows first name and university of current tenants. Lifestyle answers only
-- for tenants whose roommate profile is visible.
create or replace function public.listing_flatmates(lid bigint)
returns table (first_name text, university text, has_profile boolean, gender text,
               sleep text, tidy text, smoke boolean, study text, budget_min integer, budget_max integer)
language sql stable security definer set search_path = public as $$
  select p.first_name, p.university, (r.student_id is not null and r.visible),
         case when r.visible then r.gender end, case when r.visible then r.sleep end, case when r.visible then r.tidy end,
         case when r.visible then r.smoke end, case when r.visible then r.study end,
         case when r.visible then r.budget_min end, case when r.visible then r.budget_max end
  from public.tenancies t
  join public.profiles p on p.id = t.student_id
  left join public.roommate_profiles r on r.student_id = t.student_id
  join public.listings l on l.id = t.listing_id
  where t.listing_id = lid and t.status = 'active' and t.student_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
    and (l.status = 'approved' or l.owner_id = auth.uid() or public.is_admin())
    and auth.uid() is not null
$$;


-- ---------- Let the website reach the new tables and functions ----------
grant select, insert, delete on public.saved_listings to authenticated;
grant select, insert on public.visits, public.bookings to authenticated;
grant select on public.tenancies to authenticated;
grant select, insert, update, delete on public.roommate_profiles to authenticated;
revoke execute on function public.respond_visit(bigint, boolean), public.respond_booking(bigint, boolean),
  public.cancel_request(text, bigint), public.listing_flatmates(bigint) from public, anon;
grant execute on function public.respond_visit(bigint, boolean), public.respond_booking(bigint, boolean),
  public.cancel_request(text, bigint), public.listing_flatmates(bigint), public.my_gender() to authenticated;
revoke execute on function public.prepare_request(), public.prepare_roommate_profile(),
  public.check_listing_for_student(bigint, boolean) from public, anon, authenticated;
