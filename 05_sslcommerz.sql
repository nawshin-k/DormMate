-- =========================================================
-- DormMate · SSLCommerz payments (run AFTER 01, 03 and 04)
-- Supabase → SQL Editor → New query → paste all → Run
--
-- How a real payment works:
--   1. The student clicks Pay. The website asks the "sslcommerz" server
--      function to start a checkout. The function calls gateway_start()
--      below, which checks the invoice and records a payment session.
--   2. The student pays on SSLCommerz's own page (bKash, Nagad, card...).
--   3. SSLCommerz tells the server function the result. The function asks
--      SSLCommerz's validation API to confirm it, and only then calls
--      gateway_finish(), which marks the invoice paid.
-- The website itself can never mark an invoice paid through this route:
-- these two functions can only be run by the server (service role).
-- Safe to run more than once.
-- =========================================================

-- Which payment route each paid invoice used ('test' = the Sprint 4 test mode)
alter table public.invoices add column if not exists gateway text;
update public.invoices set gateway = 'test' where status = 'paid' and gateway is null;

-- The Sprint 4 test payment now records gateway = 'test'
create or replace function public.pay_invoice(invoice_id bigint, pay_method text)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  select * into i from public.invoices where id = invoice_id for update;
  if i.id is null or i.student_id is distinct from auth.uid() then raise exception 'You can only pay your own invoices.'; end if;
  if i.status = 'paid' then raise exception 'This invoice is already paid.'; end if;
  if pay_method not in ('bkash', 'nagad', 'rocket', 'card') then raise exception 'Choose bKash, Nagad, Rocket or card.'; end if;
  update public.invoices set status = 'paid', method = pay_method, paid_at = now(), gateway = 'test',
    txn_id = 'TEST-' || to_char(now(), 'YYMMDD') || '-' || lpad(i.id::text, 5, '0')
  where id = invoice_id returning * into i;
  return i;
end $$;

-- One row per checkout attempt
create table if not exists public.payment_sessions (
  tran_id       text primary key,                  -- our ID, sent to SSLCommerz
  invoice_id    bigint not null references public.invoices (id) on delete cascade,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  amount        integer not null,
  status        text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled')),
  return_url    text,                              -- the payments page to send the student back to
  val_id        text,                              -- SSLCommerz validation ID
  bank_tran_id  text,                              -- SSLCommerz / bank transaction ID (shown on the receipt)
  card_type     text,                              -- e.g. BKASH-BKash, VISA-Dutch Bangla
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists payment_sessions_invoice_idx on public.payment_sessions (invoice_id);
alter table public.payment_sessions enable row level security;
drop policy if exists "Students see their own payment attempts" on public.payment_sessions;
create policy "Students see their own payment attempts" on public.payment_sessions
  for select to authenticated using (student_id = auth.uid() or public.is_admin());

-- 1) Start: check the invoice is this student's and still due, then record the session.
--    Returns what SSLCommerz needs to show on its checkout page.
create or replace function public.gateway_start(p_invoice bigint, p_student uuid, p_tran text, p_return text)
returns json language plpgsql security definer set search_path = public as $$
declare i public.invoices; p public.profiles; u_email text;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if i.id is null or i.student_id is distinct from p_student then raise exception 'You can only pay your own invoices.'; end if;
  if i.status = 'paid' then raise exception 'This invoice is already paid.'; end if;
  if i.amount < 10 then raise exception 'SSLCommerz needs at least 10 taka.'; end if;
  if p_return is not null and p_return !~ '^https?://' then raise exception 'Bad return address.'; end if;
  select * into p from public.profiles where id = p_student;
  select email into u_email from auth.users where id = p_student;
  insert into public.payment_sessions (tran_id, invoice_id, student_id, amount, return_url)
  values (p_tran, i.id, p_student, i.amount, p_return);
  return json_build_object(
    'amount', i.amount, 'kind', i.kind, 'period', i.period, 'listing_title', i.listing_title,
    'name', trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')),
    'email', u_email, 'phone', p.phone);
end $$;

-- 2) Finish: called only AFTER the server function has confirmed the payment with
--    SSLCommerz's validation API. Safe to call twice (IPN and the browser return
--    can both arrive): the invoice is only marked paid once.
create or replace function public.gateway_finish(p_tran text, p_result text, p_val_id text default null,
  p_amount numeric default null, p_card_type text default null, p_bank_tran text default null)
returns json language plpgsql security definer set search_path = public as $$
declare s public.payment_sessions; i public.invoices; m text; outcome text;
begin
  select * into s from public.payment_sessions where tran_id = p_tran for update;
  if s.tran_id is null then raise exception 'Unknown payment %', p_tran; end if;

  if p_result = 'paid' then
    if p_amount is null or round(p_amount) <> s.amount then raise exception 'Paid amount does not match the invoice.'; end if;
    m := case when p_card_type ilike '%bkash%' then 'bkash'
              when p_card_type ilike '%nagad%' then 'nagad'
              when p_card_type ilike '%dbblmobile%' or p_card_type ilike '%rocket%' then 'rocket'
              when p_card_type ilike '%upay%' then 'upay'
              else 'card' end;
    update public.payment_sessions set status = 'paid', val_id = p_val_id, card_type = p_card_type,
      bank_tran_id = p_bank_tran, updated_at = now() where tran_id = p_tran;
    select * into i from public.invoices where id = s.invoice_id for update;
    if i.status = 'due' then
      update public.invoices set status = 'paid', method = m, paid_at = now(), gateway = 'sslcommerz',
        txn_id = coalesce(nullif(p_bank_tran, ''), p_val_id, p_tran)
      where id = i.id;
      outcome := 'paid';
    elsif i.txn_id in (p_bank_tran, p_val_id, p_tran) then
      outcome := 'paid';                       -- the same payment arriving a second time
    else
      outcome := 'already_paid';               -- paid some other way first
    end if;
  elsif p_result in ('failed', 'cancelled') then
    update public.payment_sessions set status = p_result, updated_at = now()
    where tran_id = p_tran and status = 'pending';
    outcome := p_result;
  else
    raise exception 'Unknown result %', p_result;
  end if;
  return json_build_object('outcome', outcome, 'invoice_id', s.invoice_id, 'return_url', s.return_url);
end $$;

-- Only the server function (service role) may start or finish a gateway payment
revoke insert, update, delete on public.payment_sessions from anon, authenticated;
grant select on public.payment_sessions to authenticated;
grant select, insert, update on public.payment_sessions to service_role;
revoke execute on function public.gateway_start(bigint, uuid, text, text),
  public.gateway_finish(text, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.gateway_start(bigint, uuid, text, text),
  public.gateway_finish(text, text, text, numeric, text, text) to service_role;
revoke execute on function public.pay_invoice(bigint, text) from public, anon;
grant execute on function public.pay_invoice(bigint, text) to authenticated;
