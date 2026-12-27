-- =========================================================
-- DormMate · Sprint 4 database
-- Run AFTER 01_sprint2_schema.sql and 03_sprint3_schema.sql.
-- SQL Editor → New query → paste the whole file → Run. Safe to run again.
-- =========================================================


-- ---------- Real map: each listing's position (latitude / longitude) ----------
alter table public.listings add column if not exists lat double precision;
alter table public.listings add column if not exists lng double precision;

-- Listings placed on the old demo map get a position worked out from their pin
-- (the demo map was a 6 km box centred on North South University).
update public.listings
set lat = round((23.8151 - ((pin_y - 50) / 50 * 3) / 110.574)::numeric, 6),
    lng = round((90.4255 + ((pin_x - 50) / 50 * 3) / (111.32 * cos(radians(23.8151))))::numeric, 6)
where lat is null and pin_x is not null and pin_y is not null;

-- Same listing rules as Sprint 2, but moving the map pin now sends a live listing back for review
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
         (new.title, new.type, new.gender, new.description, new.address, new.area, new.rent, new.photos, new.lat, new.lng)
         is distinct from
         (old.title, old.type, old.gender, old.description, old.address, old.area, old.rent, old.photos, old.lat, old.lng) then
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


-- =========================================================
-- Notifications (made automatically by the database, never by the website)
-- =========================================================
create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  link       text not null default '',
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "See your notifications" on public.notifications;
create policy "See your notifications" on public.notifications for select to authenticated using (user_id = auth.uid());

create or replace function public.notify(uid uuid, k text, t text, b text, l text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link) select uid, k, t, coalesce(b, ''), coalesce(l, '') where uid is not null
$$;
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- Visits and bookings
create or replace function public.notify_requests()
returns trigger language plpgsql security definer set search_path = public as $$
declare what text := case when tg_table_name = 'visits' then 'visit' else 'booking' end;
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.owner_id, what, 'New ' || what || ' request', coalesce(new.student_name, 'A student') || ' · ' || new.listing_title, 'owner-dashboard.html');
  elsif new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    perform public.notify(new.student_id, what, initcap(what) || ' ' || new.status, new.listing_title, 'listing.html?id=' || new.listing_id);
  end if;
  return new;
end $$;
drop trigger if exists notify_visits on public.visits;
create trigger notify_visits after insert or update on public.visits for each row execute function public.notify_requests();
drop trigger if exists notify_bookings on public.bookings;
create trigger notify_bookings after insert or update on public.bookings for each row execute function public.notify_requests();

-- Listing approved / rejected / removed by an admin
create or replace function public.notify_listing_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected', 'removed') then
    perform public.notify(new.owner_id, 'listing',
      case new.status when 'approved' then 'Your listing is live' when 'rejected' then 'Your listing wasn''t approved' else 'Your listing was removed' end,
      new.title || coalesce(' · ' || new.reject_reason, ''), 'owner-dashboard.html');
  end if;
  return new;
end $$;
drop trigger if exists notify_listing_status on public.listings;
create trigger notify_listing_status after update on public.listings for each row execute function public.notify_listing_status();

-- Admin asks the owner to check a reported listing
create or replace function public.notify_report()
returns trigger language plpgsql security definer set search_path = public as $$
declare l public.listings;
begin
  if new.status = 'owner_asked' and old.status is distinct from 'owner_asked' then
    select * into l from public.listings where id = new.listing_id;
    perform public.notify(l.owner_id, 'report', 'Please check your listing', l.title || ' · a student reported: ' || new.reason, 'add-listing.html?id=' || l.id);
  end if;
  return new;
end $$;
drop trigger if exists notify_report on public.reports;
create trigger notify_report after update on public.reports for each row execute function public.notify_report();


-- =========================================================
-- Complaints (only tenants, about the place they live in)
-- =========================================================
create table if not exists public.complaints (
  id            bigint generated always as identity primary key,
  tenancy_id    bigint references public.tenancies (id) on delete set null,
  listing_id    bigint references public.listings (id) on delete cascade,
  student_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  owner_id      uuid references public.profiles (id) on delete cascade,
  student_name  text,
  listing_title text,
  category      text not null default 'Other' check (category in ('Water', 'Electricity', 'Gas', 'Internet', 'Safety', 'Other')),
  title         text not null check (char_length(title) between 3 and 120),
  details       text not null default '',
  photo_path    text,
  status        text not null default 'submitted' check (status in ('submitted', 'in_progress', 'resolved')),
  owner_note    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  resolved_at   timestamptz
);
create index if not exists complaints_owner_idx on public.complaints (owner_id, status);
create index if not exists complaints_student_idx on public.complaints (student_id);
alter table public.complaints enable row level security;

create or replace function public.prepare_complaint()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.tenancies;
begin
  select * into t from public.tenancies where student_id = auth.uid() and status = 'active' order by created_at desc limit 1;
  if t.id is null then
    raise exception 'You can raise complaints once you live in a DormMate listing.';
  end if;
  new.student_id := auth.uid(); new.tenancy_id := t.id; new.listing_id := t.listing_id; new.owner_id := t.owner_id;
  new.student_name := public.display_name(auth.uid());
  select title into new.listing_title from public.listings where id = t.listing_id;
  new.status := 'submitted'; new.owner_note := null; new.created_at := now(); new.updated_at := now(); new.resolved_at := null;
  if new.photo_path is not null and split_part(new.photo_path, '/', 1) <> auth.uid()::text then
    raise exception 'Photo must be one you uploaded.';
  end if;
  perform public.notify(t.owner_id, 'complaint', 'New complaint: ' || new.title, coalesce(new.student_name, 'Your tenant') || ' · ' || new.listing_title, 'owner-dashboard.html');
  return new;
end $$;
drop trigger if exists prepare_complaint on public.complaints;
create trigger prepare_complaint before insert on public.complaints for each row execute function public.prepare_complaint();

drop policy if exists "Tenant, owner and admins see complaints" on public.complaints;
create policy "Tenant, owner and admins see complaints" on public.complaints
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());
drop policy if exists "Tenants raise complaints" on public.complaints;
create policy "Tenants raise complaints" on public.complaints
  for insert to authenticated with check (student_id = auth.uid());

-- Owner moves a complaint along (with a note the tenant sees)
create or replace function public.update_complaint(complaint_id bigint, new_status text, note text)
returns text language plpgsql security definer set search_path = public as $$
declare c public.complaints;
begin
  select * into c from public.complaints where id = complaint_id for update;
  if c.id is null or c.owner_id is distinct from auth.uid() then raise exception 'You can only update complaints about your own listings.'; end if;
  if new_status not in ('in_progress', 'resolved') then raise exception 'Status must be in progress or resolved.'; end if;
  update public.complaints set status = new_status, owner_note = nullif(trim(note), ''), updated_at = now(),
    resolved_at = case when new_status = 'resolved' then now() end
  where id = complaint_id;
  perform public.notify(c.student_id, 'complaint', 'Complaint ' || replace(new_status, '_', ' ') || ': ' || c.title, coalesce(nullif(trim(note), ''), c.listing_title), 'complaints.html');
  return new_status;
end $$;
-- Tenant reopens a resolved complaint
create or replace function public.reopen_complaint(complaint_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare c public.complaints;
begin
  select * into c from public.complaints where id = complaint_id for update;
  if c.id is null or c.student_id is distinct from auth.uid() then raise exception 'You can only reopen your own complaints.'; end if;
  if c.status <> 'resolved' then raise exception 'Only resolved complaints can be reopened.'; end if;
  update public.complaints set status = 'submitted', owner_note = null, resolved_at = null, updated_at = now() where id = complaint_id;
  perform public.notify(c.owner_id, 'complaint', 'Complaint reopened: ' || c.title, coalesce(c.student_name, 'Your tenant') || ' says it''s still a problem', 'owner-dashboard.html');
  return 'submitted';
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('complaint-photos', 'complaint-photos', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
drop policy if exists "Tenants upload complaint photos" on storage.objects;
create policy "Tenants upload complaint photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'complaint-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Tenant and owner see complaint photos" on storage.objects;
create policy "Tenant and owner see complaint photos" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-photos' and ((storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.complaints c where c.photo_path = name and (c.owner_id = auth.uid() or public.is_admin()))));


-- =========================================================
-- Rent invoices and payments
-- =========================================================
create table if not exists public.invoices (
  id            bigint generated always as identity primary key,
  tenancy_id    bigint not null references public.tenancies (id) on delete cascade,
  listing_id    bigint references public.listings (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  owner_id      uuid not null references public.profiles (id) on delete cascade,
  student_name  text,
  listing_title text,
  kind          text not null check (kind in ('move_in', 'rent')),
  period        date not null,                 -- first day of the month it is for
  amount        integer not null check (amount >= 0),
  due_date      date not null,
  status        text not null default 'due' check (status in ('due', 'paid')),
  method        text,
  txn_id        text,
  paid_at       timestamptz,
  created_at    timestamptz not null default now(),
  unique (tenancy_id, kind, period)
);
create index if not exists invoices_student_idx on public.invoices (student_id, status);
create index if not exists invoices_owner_idx on public.invoices (owner_id, status);
alter table public.invoices enable row level security;
drop policy if exists "Tenant, owner and admins see invoices" on public.invoices;
create policy "Tenant, owner and admins see invoices" on public.invoices
  for select to authenticated using (student_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

-- Move-in invoice when a booking is accepted (first month + advance)
create or replace function public.first_invoice()
returns trigger language plpgsql security definer set search_path = public as $$
declare l public.listings;
begin
  select * into l from public.listings where id = new.listing_id;
  insert into public.invoices (tenancy_id, listing_id, student_id, owner_id, student_name, listing_title, kind, period, amount, due_date)
  values (new.id, new.listing_id, new.student_id, new.owner_id, new.student_name, l.title, 'move_in',
          date_trunc('month', new.start_date)::date, new.rent * (1 + coalesce(l.advance_months, 0)), new.start_date)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists first_invoice on public.tenancies;
create trigger first_invoice after insert on public.tenancies for each row execute function public.first_invoice();

-- Monthly rent invoices up to this month (due on the 5th). Safe to call any time.
create or replace function public.ensure_invoices()
returns integer language plpgsql security definer set search_path = public as $$
declare t record; m date; n integer := 0; k integer;
begin
  for t in select tn.*, l.title from public.tenancies tn join public.listings l on l.id = tn.listing_id
           where tn.status = 'active' and (tn.student_id = auth.uid() or tn.owner_id = auth.uid()) loop
    m := (date_trunc('month', t.start_date) + interval '1 month')::date;
    while m <= date_trunc('month', current_date)::date loop
      insert into public.invoices (tenancy_id, listing_id, student_id, owner_id, student_name, listing_title, kind, period, amount, due_date)
      values (t.id, t.listing_id, t.student_id, t.owner_id, t.student_name, t.title, 'rent', m, t.rent, m + 4)
      on conflict do nothing;
      get diagnostics k = row_count; n := n + k;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return n;
end $$;

create or replace function public.notify_invoice()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.student_id, 'invoice', 'New invoice: ' || to_char(new.amount, 'FM999,999,999') || ' taka',
      new.listing_title || ' · due ' || to_char(new.due_date, 'DD Mon'), 'payments.html');
  elsif new.status = 'paid' and old.status = 'due' then
    perform public.notify(new.owner_id, 'payment', 'Rent received: ' || to_char(new.amount, 'FM999,999,999') || ' taka',
      coalesce(new.student_name, 'Your tenant') || ' · ' || new.listing_title, 'owner-dashboard.html');
  end if;
  return new;
end $$;
drop trigger if exists notify_invoice on public.invoices;
create trigger notify_invoice after insert or update on public.invoices for each row execute function public.notify_invoice();

-- TEST payment (no real money). The real SSLCommerz flow replaces this with a
-- server function that confirms the payment with SSLCommerz first.
create or replace function public.pay_invoice(invoice_id bigint, pay_method text)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  select * into i from public.invoices where id = invoice_id for update;
  if i.id is null or i.student_id is distinct from auth.uid() then raise exception 'You can only pay your own invoices.'; end if;
  if i.status = 'paid' then raise exception 'This invoice is already paid.'; end if;
  if pay_method not in ('bkash', 'nagad', 'rocket', 'card') then raise exception 'Choose bKash, Nagad, Rocket or card.'; end if;
  update public.invoices set status = 'paid', method = pay_method, paid_at = now(),
    txn_id = 'TEST-' || to_char(now(), 'YYMMDD') || '-' || lpad(i.id::text, 5, '0')
  where id = invoice_id returning * into i;
  return i;
end $$;

-- Who lives in my place and whether they paid this month (for "Rent split")
create or replace function public.house_rent_status()
returns table (first_name text, is_me boolean, amount integer, paid boolean)
language sql stable security definer set search_path = public as $$
  with mine as (select listing_id from public.tenancies where student_id = auth.uid() and status = 'active' order by created_at desc limit 1)
  select p.first_name, t.student_id = auth.uid(), t.rent,
         coalesce((select i.status = 'paid' from public.invoices i where i.tenancy_id = t.id and i.period = date_trunc('month', current_date)::date
                   order by i.kind = 'rent' desc limit 1), false)
  from public.tenancies t join public.profiles p on p.id = t.student_id
  where t.status = 'active' and t.listing_id = (select listing_id from mine)
$$;


-- =========================================================
-- Mess expenses (shared by the tenants of one place)
-- =========================================================
create or replace function public.lives_in(lid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tenancies where listing_id = lid and student_id = auth.uid() and status = 'active')
$$;
create table if not exists public.expenses (
  id           bigint generated always as identity primary key,
  listing_id   bigint not null references public.listings (id) on delete cascade,
  added_by     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  paid_by      uuid not null references public.profiles (id) on delete cascade,
  paid_by_name text,
  what         text not null check (char_length(what) between 1 and 60),
  amount       integer not null check (amount > 0),
  created_at   timestamptz not null default now(),
  settled_at   timestamptz
);
create index if not exists expenses_listing_idx on public.expenses (listing_id, settled_at);
alter table public.expenses enable row level security;

create or replace function public.prepare_expense()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.lives_in(new.listing_id) then raise exception 'You can only add expenses for the place you live in.'; end if;
  if not exists (select 1 from public.tenancies where listing_id = new.listing_id and student_id = new.paid_by and status = 'active') then
    raise exception 'The person who paid must live there too.';
  end if;
  new.added_by := auth.uid(); new.paid_by_name := public.display_name(new.paid_by); new.settled_at := null; new.created_at := now();
  return new;
end $$;
drop trigger if exists prepare_expense on public.expenses;
create trigger prepare_expense before insert on public.expenses for each row execute function public.prepare_expense();

drop policy if exists "Flatmates see expenses" on public.expenses;
create policy "Flatmates see expenses" on public.expenses for select to authenticated using (public.lives_in(listing_id));
drop policy if exists "Flatmates add expenses" on public.expenses;
create policy "Flatmates add expenses" on public.expenses for insert to authenticated with check (public.lives_in(listing_id));

create or replace function public.settle_expenses(lid bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.lives_in(lid) then raise exception 'You can only settle expenses for the place you live in.'; end if;
  update public.expenses set settled_at = now() where listing_id = lid and settled_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
-- Flatmates (id + name) for the "Paid by" list
create or replace function public.my_flatmates()
returns table (student_id uuid, first_name text, last_name text, listing_id bigint)
language sql stable security definer set search_path = public as $$
  select t.student_id, p.first_name, p.last_name, t.listing_id
  from public.tenancies t join public.profiles p on p.id = t.student_id
  where t.status = 'active' and t.listing_id = (select listing_id from public.tenancies where student_id = auth.uid() and status = 'active' order by created_at desc limit 1)
$$;


-- =========================================================
-- Messages (real-time chat)
-- =========================================================
create table if not exists public.conversations (
  id              bigint generated always as identity primary key,
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  a_name          text,
  b_name          text,
  a_role          text,
  b_role          text,
  listing_id      bigint references public.listings (id) on delete set null,
  listing_title   text,
  topic_key       bigint not null default 0,   -- listing id, or 0 for roommate chats
  last_message    text,
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  constraint ordered_pair check (user_a < user_b)
);
create unique index if not exists conversations_pair on public.conversations (user_a, user_b, topic_key);
alter table public.conversations enable row level security;
drop policy if exists "See your conversations" on public.conversations;
create policy "See your conversations" on public.conversations
  for select to authenticated using (auth.uid() in (user_a, user_b));

create table if not exists public.messages (
  id              bigint generated always as identity primary key,
  conversation_id bigint not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 2000),
  created_at      timestamptz not null default now(),
  read_at         timestamptz
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);
alter table public.messages enable row level security;

create or replace function public.in_conversation(cid bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations where id = cid and auth.uid() in (user_a, user_b))
$$;
drop policy if exists "See messages in your conversations" on public.messages;
create policy "See messages in your conversations" on public.messages
  for select to authenticated using (public.in_conversation(conversation_id));
drop policy if exists "Send messages in your conversations" on public.messages;
create policy "Send messages in your conversations" on public.messages
  for insert to authenticated with check (sender_id = auth.uid() and public.in_conversation(conversation_id));

-- Start (or reopen) a chat. Allowed: student ↔ owner about a listing (or a request / tenancy
-- between them), and student ↔ student who shared a roommate profile.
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
                  where t1.student_id = me and t2.student_id = other and t1.status = 'active' and t2.status = 'active');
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

create or replace function public.after_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.conversations; other uuid; sender_name text;
begin
  select * into c from public.conversations where id = new.conversation_id;
  update public.conversations set last_message = left(new.body, 120), last_message_at = new.created_at where id = c.id;
  other := case when c.user_a = new.sender_id then c.user_b else c.user_a end;
  sender_name := case when c.user_a = new.sender_id then c.a_name else c.b_name end;
  -- one unread "new message" notification per chat is enough
  if not exists (select 1 from public.notifications n where n.user_id = other and n.kind = 'message' and n.read_at is null and n.link = 'messages.html?c=' || c.id) then
    perform public.notify(other, 'message', 'New message from ' || coalesce(sender_name, 'someone'), left(new.body, 80), 'messages.html?c=' || c.id);
  end if;
  return new;
end $$;
drop trigger if exists after_message on public.messages;
create trigger after_message after insert on public.messages for each row execute function public.after_message();

create or replace function public.mark_read(cid bigint)
returns void language sql security definer set search_path = public as $$
  update public.messages set read_at = now() where conversation_id = cid and sender_id <> auth.uid() and read_at is null and public.in_conversation(cid);
  update public.notifications set read_at = now() where user_id = auth.uid() and kind = 'message' and link = 'messages.html?c=' || cid and read_at is null;
$$;

-- Live updates (Supabase Realtime) for new messages and notifications
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;


-- =========================================================
-- Let the website reach the new tables and functions
-- =========================================================
grant select on public.notifications, public.invoices, public.conversations to authenticated;
grant select, insert on public.complaints, public.expenses, public.messages to authenticated;
revoke execute on function public.notify(uuid, text, text, text, text), public.notify_requests(), public.notify_listing_status(),
  public.notify_report(), public.prepare_complaint(), public.first_invoice(), public.notify_invoice(), public.prepare_expense(),
  public.after_message() from public, anon, authenticated;
revoke execute on function public.mark_notifications_read(), public.update_complaint(bigint, text, text), public.reopen_complaint(bigint),
  public.ensure_invoices(), public.pay_invoice(bigint, text), public.house_rent_status(), public.lives_in(bigint), public.settle_expenses(bigint),
  public.my_flatmates(), public.in_conversation(bigint), public.start_conversation(uuid, bigint), public.mark_read(bigint) from public, anon;
grant execute on function public.mark_notifications_read(), public.update_complaint(bigint, text, text), public.reopen_complaint(bigint),
  public.ensure_invoices(), public.pay_invoice(bigint, text), public.house_rent_status(), public.lives_in(bigint), public.settle_expenses(bigint),
  public.my_flatmates(), public.in_conversation(bigint), public.start_conversation(uuid, bigint), public.mark_read(bigint) to authenticated;
