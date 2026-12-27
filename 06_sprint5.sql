-- =========================================================
-- DormMate · Sprint 5 (run AFTER 01, 03, 04 and 05)
-- Supabase → SQL Editor → New query → paste all → Run. Safe to run again.
--
-- Students now pick their university when they sign up (or later on their
-- dashboard). Before this, every new account was given North South University.
-- =========================================================

-- No more automatic "North South University"
alter table public.profiles alter column university drop default;

-- Owners and admins don't belong to a university
update public.profiles set university = null where role in ('owner', 'admin');

-- Save the university chosen on the sign-up form
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted text := m ->> 'role';
  whole_name text := coalesce(m ->> 'full_name', m ->> 'name', '');
begin
  insert into public.profiles (id, email, role, role_chosen, first_name, last_name, dob, gender, phone, university)
  values (
    new.id,
    new.email,
    case when wanted in ('student', 'owner') then wanted else 'student' end,
    coalesce(wanted in ('student', 'owner'), false),
    coalesce(nullif(m ->> 'first_name', ''), nullif(split_part(whole_name, ' ', 1), '')),
    coalesce(nullif(m ->> 'last_name', ''), nullif(trim(substr(whole_name, length(split_part(whole_name, ' ', 1)) + 1)), '')),
    case when (m ->> 'dob') ~ '^\d{4}-\d{2}-\d{2}$' then (m ->> 'dob')::date end,
    nullif(m ->> 'gender', ''),
    nullif(m ->> 'phone', ''),
    case when wanted = 'owner' then null else nullif(left(trim(m ->> 'university'), 120), '') end
  )
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
