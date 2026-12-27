-- =========================================================
-- DormMate · Roommate requests (run AFTER 01, 03, 04, 05 and 06)
-- Supabase → SQL Editor → New query → paste all → Run. Safe to run again.
--
--   A student sends a roommate request to a match → the other student
--   accepts or declines → accepted pairs appear under "My roommates" and
--   can always message each other. Both sides get notifications.
-- Requests can only be made and answered through the functions below,
-- so nobody can accept a request on someone else's behalf.
-- =========================================================

create table if not exists public.roommate_requests (
  id           bigint generated always as identity primary key,
  from_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  to_id        uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'ended')),
  note         text not null default '' check (char_length(note) <= 200),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (from_id <> to_id)
);
-- Only one open request (or roommate pair) between two students at a time
create unique index if not exists roommate_requests_open_pair
  on public.roommate_requests (least(from_id, to_id), greatest(from_id, to_id))
  where status in ('pending', 'accepted');
create index if not exists roommate_requests_to_idx on public.roommate_requests (to_id, status);
create index if not exists roommate_requests_from_idx on public.roommate_requests (from_id, status);

alter table public.roommate_requests enable row level security;
drop policy if exists "See your own roommate requests" on public.roommate_requests;
create policy "See your own roommate requests" on public.roommate_requests
  for select to authenticated using (from_id = auth.uid() or to_id = auth.uid() or public.is_admin());

-- Short name used in notifications and lists: "Nawshin K."
create or replace function public.short_name(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select trim(coalesce(first_name, 'A student') || ' ' || coalesce(upper(left(last_name, 1)) || '.', ''))
  from public.profiles where id = uid
$$;

-- Send a request to a student you matched with
create or replace function public.send_roommate_request(other uuid, note text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.roommate_requests; new_id bigint;
begin
  if me is null then raise exception 'Please log in again.'; end if;
  if public.my_role() <> 'student' then raise exception 'Only students can send roommate requests.'; end if;
  if other is null or other = me then raise exception 'Choose a student to send the request to.'; end if;
  if (select role from public.profiles where id = other) is distinct from 'student' then raise exception 'That student doesn''t exist.'; end if;
  if not exists (select 1 from public.roommate_profiles where student_id = me) then
    raise exception 'Fill in your roommate preferences first.';
  end if;
  if not exists (select 1 from public.roommate_profiles where student_id = other and visible) then
    raise exception 'This student isn''t looking for roommates right now.';
  end if;
  select * into r from public.roommate_requests
  where least(from_id, to_id) = least(me, other) and greatest(from_id, to_id) = greatest(me, other)
    and status in ('pending', 'accepted');
  if r.id is not null then
    if r.status = 'accepted' then raise exception 'You''re already roommates.'; end if;
    if r.from_id = me then raise exception 'You already sent a request to this student.'; end if;
    raise exception 'This student already sent you a request. Accept it under Roommate requests.';
  end if;
  if (select count(*) from public.roommate_requests where from_id = me and status = 'pending') >= 10 then
    raise exception 'You have 10 requests waiting for an answer. Wait for replies or cancel some first.';
  end if;
  insert into public.roommate_requests (from_id, to_id, note) values (me, other, left(trim(coalesce(note, '')), 200))
  returning id into new_id;
  perform public.notify(other, 'roommate', public.short_name(me) || ' wants to be your roommate',
                        left(trim(coalesce(note, '')), 80), 'roommates.html#requests');
  return new_id;
end $$;

-- Accept or decline a request sent to you
create or replace function public.respond_roommate_request(request_id bigint, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r public.roommate_requests;
begin
  select * into r from public.roommate_requests where id = request_id for update;
  if r.id is null or r.to_id is distinct from auth.uid() then raise exception 'You can only answer requests sent to you.'; end if;
  if r.status <> 'pending' then raise exception 'This request was already answered.'; end if;
  update public.roommate_requests set status = case when accept then 'accepted' else 'declined' end, responded_at = now()
  where id = r.id;
  if accept then
    perform public.notify(r.from_id, 'roommate', public.short_name(r.to_id) || ' accepted your roommate request',
                          'You can now plan where to live together. Send a message.', 'roommates.html#mine');
  end if;
end $$;

-- Take back a request you sent (only while it's waiting)
create or replace function public.cancel_roommate_request(request_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare r public.roommate_requests;
begin
  update public.roommate_requests set status = 'cancelled', responded_at = now()
  where id = request_id and from_id = auth.uid() and status = 'pending'
  returning * into r;
  if r.id is null then raise exception 'You can only cancel your own requests that are still waiting.'; end if;
  -- take back the unread "wants to be your roommate" notification too
  delete from public.notifications
  where user_id = r.to_id and kind = 'roommate' and read_at is null and link = 'roommates.html#requests'
    and title = public.short_name(r.from_id) || ' wants to be your roommate';
end $$;

-- Stop being roommates (either student can do this)
create or replace function public.end_roommate(request_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.roommate_requests set status = 'ended', responded_at = now()
  where id = request_id and status = 'accepted' and auth.uid() in (from_id, to_id);
  if not found then raise exception 'You can only remove your own roommates.'; end if;
end $$;

-- Your requests and roommates, with the other student's details
create or replace function public.my_roommate_requests()
returns table (id bigint, status text, direction text, other_id uuid, other_name text,
               other_university text, other_area text, note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.status, case when r.from_id = auth.uid() then 'out' else 'in' end,
         o.id, public.short_name(o.id), o.university, rp.area, r.note, r.created_at
  from public.roommate_requests r
  join public.profiles o on o.id = case when r.from_id = auth.uid() then r.to_id else r.from_id end
  left join public.roommate_profiles rp on rp.student_id = o.id
  where auth.uid() in (r.from_id, r.to_id)
    and (r.status in ('pending', 'accepted') or (r.status = 'declined' and r.from_id = auth.uid() and r.responded_at > now() - interval '14 days'))
  order by r.created_at desc
$$;

-- Roommates (and students with a waiting request) can always message each other,
-- even if one of them later hides their roommate profile.
create or replace function public.start_conversation(other uuid, lid bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_role text := public.my_role(); other_role text; ok boolean := false;
        a uuid; b uuid; cid bigint; l public.listings; key bigint := coalesce(lid, 0);
begin
  if me is null or other is null or other = me then raise exception 'Choose someone to message.'; end if;
  select role into other_role from public.profiles where id = other;
  if other_role is null then raise exception 'That person doesn''t exist.'; end if;
  if lid is not null then select * into l from public.listings where id = lid; end if;
  if my_role = 'student' and other_role = 'owner' then
    ok := l.id is not null and l.owner_id = other and l.status = 'approved';
  elsif my_role = 'owner' and other_role = 'student' then
    ok := exists (select 1 from public.visits v where v.owner_id = me and v.student_id = other)
       or exists (select 1 from public.bookings bk where bk.owner_id = me and bk.student_id = other)
       or exists (select 1 from public.tenancies tn where tn.owner_id = me and tn.student_id = other);
  elsif my_role = 'student' and other_role = 'student' then
    ok := exists (select 1 from public.roommate_profiles r where r.student_id = other and r.visible)
       or exists (select 1 from public.tenancies t1 join public.tenancies t2 on t1.listing_id = t2.listing_id
                  where t1.student_id = me and t2.student_id = other and t1.status = 'active' and t2.status = 'active')
       or exists (select 1 from public.roommate_requests rr where rr.status in ('pending', 'accepted')
                  and least(rr.from_id, rr.to_id) = least(me, other) and greatest(rr.from_id, rr.to_id) = greatest(me, other));
    key := 0;
  end if;
  if not ok then raise exception 'You can''t message this person yet.'; end if;
  a := least(me, other); b := greatest(me, other);
  select id into cid from public.conversations where user_a = a and user_b = b and topic_key = key;
  if cid is null then
    insert into public.conversations (user_a, user_b, a_name, b_name, a_role, b_role, listing_id, listing_title, topic_key)
    values (a, b, public.display_name(a), public.display_name(b),
            (select role from public.profiles where id = a), (select role from public.profiles where id = b),
            case when key = 0 then null else lid end, case when key = 0 then null else l.title end, key)
    returning id into cid;
  end if;
  return cid;
end $$;

-- The roommate profile always belongs to whoever made it (an update never moves it to someone else)
create or replace function public.prepare_roommate_profile()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if tg_op = 'UPDATE' then
    new.student_id := old.student_id;
  elsif auth.uid() is not null then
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

-- Keep the copy on the roommate profile up to date when a student changes
-- their name or university (so "same university" matching stays right)
create or replace function public.sync_roommate_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.university is distinct from old.university or new.first_name is distinct from old.first_name
     or new.last_name is distinct from old.last_name or new.gender is distinct from old.gender then
    update public.roommate_profiles set
      university = new.university, first_name = new.first_name,
      last_initial = upper(left(coalesce(new.last_name, ''), 1)),
      gender = case when lower(new.gender) in ('female', 'male') then lower(new.gender) else 'other' end
    where student_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists sync_roommate_profile on public.profiles;
create trigger sync_roommate_profile after update on public.profiles
  for each row execute function public.sync_roommate_profile();
-- Fix copies that are already out of date
update public.roommate_profiles rp set university = p.university from public.profiles p
where p.id = rp.student_id and rp.university is distinct from p.university;

-- Who may do what
revoke all on public.roommate_requests from anon;
revoke insert, update, delete on public.roommate_requests from authenticated;
grant select on public.roommate_requests to authenticated;
revoke execute on function public.send_roommate_request(uuid, text), public.respond_roommate_request(bigint, boolean),
  public.cancel_roommate_request(bigint), public.end_roommate(bigint), public.my_roommate_requests(),
  public.short_name(uuid), public.sync_roommate_profile() from public, anon;
grant execute on function public.send_roommate_request(uuid, text), public.respond_roommate_request(bigint, boolean),
  public.cancel_roommate_request(bigint), public.end_roommate(bigint), public.my_roommate_requests() to authenticated;
revoke execute on function public.start_conversation(uuid, bigint) from public, anon;
grant execute on function public.start_conversation(uuid, bigint) to authenticated;
