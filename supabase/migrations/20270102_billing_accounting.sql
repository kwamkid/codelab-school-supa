-- 2 Jan 2027 · Billing part 2 (after 20270101_billing.sql)
--   1. Deposits get their own paper: tax_invoices/receipts.is_deposit → printed as "ใบรับเงินมัดจำ". A VAT company still
--      owes VAT on a deposit, so that paper is a tax invoice at the same time and keeps the tax-invoice number series.
--   2. Overseas trips: a confirmed slip or money taken by staff issues a paper like every other payment.
--   3. vex.trip_payouts: money we send abroad for a trip (entry fee, hotel …), with currency, rate and bank fee.
--   4. Quotations → one press makes the draft bill.
--   5. billing_create_paid: a new receipt / tax invoice / deposit paper straight from its own page.
-- Replaces billing functions that no released page uses yet.

begin;

alter table tax_invoices add column if not exists is_deposit boolean not null default false;
alter table receipts add column if not exists is_deposit boolean not null default false;
-- no cascade: a trip with issued papers must not disappear
alter table tax_invoices add column if not exists trip_registration_id uuid references vex.trip_registrations(id);
alter table receipts add column if not exists trip_registration_id uuid references vex.trip_registrations(id);
create index if not exists tax_invoices_trip on tax_invoices (trip_registration_id) where trip_registration_id is not null;
create index if not exists receipts_trip on receipts (trip_registration_id) where trip_registration_id is not null;

-- none = plain receipt · inclusive = price includes VAT, tax invoice
alter table vex.trips add column if not exists vat_mode text not null default 'none' check (vat_mode in ('none', 'inclusive'));
alter table vex.trip_payments add column if not exists method text;
alter table vex.trip_payments add column if not exists tax_invoice_id uuid references tax_invoices(id);
alter table vex.trip_payments add column if not exists receipt_id uuid references receipts(id);

create table if not exists vex.trip_payouts (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references vex.trips(id),
  branch_id uuid references branches(id),
  category text not null,
  payee text not null,
  payee_bank text,
  description text,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount numeric(14,2) not null check (amount > 0),
  fx_rate numeric(14,6) not null check (fx_rate > 0),
  fee_thb numeric(12,2) not null default 0 check (fee_thb >= 0),
  total_thb numeric(14,2) generated always as (round(amount * fx_rate, 2) + fee_thb) stored,
  status text not null default 'planned' check (status in ('planned', 'paid', 'cancelled')),
  due_date date,
  paid_on date,
  method text,
  reference text,
  files jsonb not null default '[]',
  note text,
  cancel_reason text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'paid' or paid_on is not null)
);
create index if not exists trip_payouts_trip on vex.trip_payouts (trip_id, created_at);
alter table vex.trip_payouts enable row level security;
revoke all on vex.trip_payouts from anon, authenticated;
grant all on vex.trip_payouts to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payout-files', 'payout-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create or replace function billing_payment_words(p_deposit boolean, p_closing boolean) returns text language sql immutable set search_path = public as $$
  select case when p_deposit then 'มัดจำ' when p_closing then 'ชำระส่วนที่เหลือ' else 'ชำระบางส่วน' end
$$;

create or replace function billing_issue_document(p_doc jsonb, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare
  c jsonb := p_doc->'customer';
  v_company uuid := (p_doc->>'companyId')::uuid;
  v_paid timestamptz := ((p_doc->>'paidOn')::date + time '12:00') at time zone 'Asia/Bangkok';
  v_total numeric := (p_doc->>'total')::numeric;
  v_no text;
  v_id uuid;
begin
  if (p_doc->>'taxed')::boolean then
    v_no := next_document_number(v_company, 'tax-invoice');
    insert into tax_invoices (tax_invoice_number, invoice_company_id, enrollment_id, bill_id, trip_registration_id, is_deposit, branch_id, billing_type, billing_name, billing_address,
      billing_tax_id, billing_company_branch, customer_name, customer_phone, customer_email, customer_address, customer_tax_id, items, subtotal,
      vat_amount, discount_type, discount_value, discount_amount, total_amount, payment_method, payment_type, paid_amount, payment_date,
      original_payment_date, status, issued_at, created_by)
    values (v_no, v_company, (p_doc->>'enrollmentId')::uuid, (p_doc->>'billId')::uuid, (p_doc->>'tripRegistrationId')::uuid, coalesce((p_doc->>'deposit')::boolean, false), (p_doc->>'branchId')::uuid, coalesce(c->>'billingType','personal'),
      coalesce(c->>'name',''), coalesce(c->'address','{}'), c->>'taxId', c->>'branchLabel', coalesce(c->>'name',''), c->>'phone', c->>'email',
      coalesce(c->'address','{}'), c->>'taxId', p_doc->'items', (p_doc->>'net')::numeric, (p_doc->>'vat')::numeric, 'fixed',
      (p_doc->>'discount')::numeric, (p_doc->>'discount')::numeric, v_total, p_doc->>'method', p_doc->>'paymentType', v_total, v_paid, v_paid,
      'active', now(), p_admin)
    returning id into v_id;
    return jsonb_build_object('kind', 'tax-invoice', 'id', v_id, 'number', v_no);
  end if;
  v_no := next_document_number(v_company, 'receipt');
  insert into receipts (receipt_number, invoice_company_id, enrollment_id, bill_id, trip_registration_id, is_deposit, branch_id, customer_name, customer_phone, customer_email,
    customer_address, customer_tax_id, items, subtotal, vat_amount, discount_type, discount_value, discount_amount, total_amount, payment_method,
    payment_type, paid_amount, payment_date, status, issued_at, created_by)
  values (v_no, v_company, (p_doc->>'enrollmentId')::uuid, (p_doc->>'billId')::uuid, (p_doc->>'tripRegistrationId')::uuid, coalesce((p_doc->>'deposit')::boolean, false), (p_doc->>'branchId')::uuid, coalesce(c->>'name',''), c->>'phone',
    c->>'email', coalesce(c->'address','{}'), c->>'taxId', p_doc->'items', (p_doc->>'net')::numeric, 0, 'fixed', (p_doc->>'discount')::numeric,
    (p_doc->>'discount')::numeric, v_total, p_doc->>'method', p_doc->>'paymentType', v_total, v_paid, 'active', now(), p_admin)
  returning id into v_id;
  return jsonb_build_object('kind', 'receipt', 'id', v_id, 'number', v_no);
end $$;

drop function if exists billing_receive_bill(uuid, numeric, numeric, text, date, text, uuid);
create or replace function billing_receive_bill(p_bill uuid, p_amount numeric, p_wht numeric, p_method text, p_paid_on date, p_note text, p_admin uuid, p_deposit boolean default null)
returns jsonb language plpgsql set search_path = public as $$
declare
  b bills;
  v_left numeric;
  v_vat numeric := 0;
  v_taxed boolean;
  v_whole boolean;
  v_items jsonb;
  v_doc jsonb;
  v_pay uuid;
  v_deposit boolean;
  v_prior text;
begin
  select * into b from bills where id = p_bill for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status <> 'issued' then raise exception 'BILL:ต้องออกบิลก่อนจึงรับเงินได้'; end if;
  v_left := b.total_amount - b.paid_amount;
  if p_amount <= 0 or p_amount > v_left then raise exception 'BILL:ยอดรับต้องไม่เกินยอดค้าง'; end if;
  if p_wht < 0 or p_wht >= p_amount then raise exception 'BILL:ยอดหัก ณ ที่จ่ายไม่ถูกต้อง'; end if;

  v_taxed := b.price_mode <> 'none' and (select is_vat_registered from invoice_companies where id = b.invoice_company_id);
  v_whole := b.paid_amount = 0 and p_amount = b.total_amount;
  v_deposit := coalesce(p_deposit, b.paid_amount = 0) and p_amount < v_left;
  select string_agg(coalesce(t.tax_invoice_number, r.receipt_number) || ' ' || to_char(p.amount, 'FM999,999,990.00'), ', ' order by p.created_at) into v_prior
  from bill_payments p left join tax_invoices t on t.id = p.tax_invoice_id left join receipts r on r.id = p.receipt_id
  where p.bill_id = b.id and p.status = 'active' and (t.is_deposit or r.is_deposit);
  if v_taxed then
    if p_amount = v_left then -- last payment takes the rest, so the VAT of all papers adds up to the bill's
      v_vat := b.vat_amount - coalesce((select sum(t.vat_amount) from bill_payments p join tax_invoices t on t.id = p.tax_invoice_id
        where p.bill_id = b.id and p.status = 'active'), 0);
    else
      v_vat := round(p_amount * b.vat_amount / b.total_amount, 2);
    end if;
  end if;

  if v_whole then
    select jsonb_agg(jsonb_build_object('description', i->>'description', 'studentName', '', 'className', '', 'qty', i->'qty', 'unit', i->>'unit',
      'unitPrice', i->'unitPrice', 'amount', round((i->>'qty')::numeric * (i->>'unitPrice')::numeric, 2)) order by o)
    into v_items from jsonb_array_elements(b.items) with ordinality x(i, o);
  else
    v_items := jsonb_build_array(jsonb_build_object(
      'description', billing_payment_words(v_deposit, p_amount = v_left) || ' ตามใบแจ้งหนี้ ' || b.bill_number || coalesce(' · ' || nullif(b.title, ''), '')
        || case when p_amount = v_left then coalesce(' (หักมัดจำแล้ว ' || v_prior || ')', '') else '' end,
      'studentName', '', 'className', '', 'amount', case when b.price_mode = 'exclusive' then p_amount - v_vat else p_amount end));
  end if;

  v_doc := billing_issue_document(jsonb_build_object(
    'deposit', v_deposit, 'companyId', b.invoice_company_id, 'branchId', b.branch_id, 'billId', b.id, 'taxed', v_taxed,
    'customer', b.customer || jsonb_build_object('billingType', case when coalesce(b.customer->>'taxId','') <> '' then 'company' else 'personal' end,
      'address', jsonb_build_object('street', coalesce(b.customer->>'address',''))),
    'items', v_items, 'net', p_amount - v_vat, 'vat', v_vat, 'total', p_amount, 'discount', case when v_whole then b.discount_amount else 0 end,
    'method', p_method, 'paymentType', case when v_whole then 'full' else 'deposit' end, 'paidOn', p_paid_on), p_admin);

  insert into bill_payments (bill_id, amount, wht_amount, method, paid_on, note, tax_invoice_id, receipt_id, recorded_by)
  values (b.id, p_amount, p_wht, p_method, p_paid_on, p_note,
    case when v_doc->>'kind' = 'tax-invoice' then (v_doc->>'id')::uuid end, case when v_doc->>'kind' = 'receipt' then (v_doc->>'id')::uuid end, p_admin)
  returning id into v_pay;
  update bills set paid_amount = paid_amount + p_amount, revision = revision + 1, updated_at = now() where id = b.id;
  insert into bill_history (bill_id, action, detail, actor_id)
  values (b.id, 'payment', jsonb_build_object('amount', p_amount, 'wht', p_wht, 'number', v_doc->>'number'), p_admin);
  return jsonb_build_object('paymentId', v_pay, 'document', v_doc);
end $$;

drop function if exists billing_receive_enrollment(uuid, numeric, text, date, text, uuid);
create or replace function billing_receive_enrollment(p_enrollment uuid, p_amount numeric, p_method text, p_paid_on date, p_note text, p_admin uuid, p_deposit boolean default null)
returns jsonb language plpgsql set search_path = public as $$
declare
  e enrollments;
  pr parents;
  co invoice_companies;
  last tax_invoices;
  v_paid numeric;
  v_first text;
  v_vat numeric := 0;
  v_doc jsonb;
  v_pay uuid;
  v_student text;
  v_class text;
  v_deposit boolean;
  v_closing boolean;
  v_prior text;
begin
  select * into e from enrollments where id = p_enrollment for update;
  if not found then raise exception 'BILL:ไม่พบการลงทะเบียนนี้'; end if;
  select coalesce(sum(amount), 0) into v_paid from payment_transactions where enrollment_id = e.id;
  if p_amount <= 0 or p_amount > e.final_price - v_paid then raise exception 'BILL:ยอดรับต้องไม่เกินยอดค้าง'; end if;

  v_closing := p_amount = e.final_price - v_paid;
  v_deposit := coalesce(p_deposit, v_paid = 0) and not v_closing;

  select c.* into co from branches b join invoice_companies c on c.id = b.invoice_company_id where b.id = e.branch_id;
  if co.id is not null then
    select * into pr from parents where id = e.parent_id;
    select coalesce(nullif(nickname, ''), name) into v_student from students where id = e.student_id;
    select name into v_class from classes where id = e.class_id;
    -- the family's latest paper keeps its tax details on the next one
    select * into last from tax_invoices where enrollment_id = e.id and status = 'active' order by created_at desc limit 1;
    select tax_invoice_number into v_first from tax_invoices where enrollment_id = e.id and status = 'active' order by created_at limit 1;
    select string_agg(coalesce(t.tax_invoice_number, r.receipt_number) || ' ' || to_char(p.amount, 'FM999,999,990.00'), ', ' order by p.created_at) into v_prior
    from payment_transactions p left join tax_invoices t on t.id = p.tax_invoice_id left join receipts r on r.id = p.receipt_id
    where p.enrollment_id = e.id and (t.is_deposit or r.is_deposit);
    if co.is_vat_registered then v_vat := round(p_amount - p_amount / 1.07, 2); end if;
    v_doc := billing_issue_document(jsonb_build_object(
      'deposit', v_deposit, 'companyId', co.id, 'branchId', e.branch_id, 'enrollmentId', e.id, 'taxed', co.is_vat_registered,
      'customer', jsonb_build_object(
        'billingType', coalesce(last.billing_type, 'personal'),
        'name', coalesce(nullif(last.billing_name, ''), pr.display_name),
        'address', coalesce(nullif(last.billing_address, '{}'::jsonb), jsonb_strip_nulls(jsonb_build_object('houseNumber', pr.address_house_number,
          'street', pr.address_street, 'subDistrict', pr.address_sub_district, 'district', pr.address_district, 'province', pr.address_province,
          'postalCode', pr.address_postal_code))),
        'taxId', last.billing_tax_id, 'branchLabel', last.billing_company_branch, 'phone', pr.phone, 'email', pr.email),
      'items', jsonb_build_array(jsonb_build_object(
        'description', case when v_deposit then 'มัดจำค่าเรียน' when v_closing and v_paid > 0 then 'ชำระค่าเรียนส่วนที่เหลือ' else 'ชำระค่าเรียน' end
          || case when v_closing and v_prior is not null then ' (หักมัดจำแล้ว ' || v_prior || ')' else coalesce(' (อ้างอิง ' || v_first || ')', '') end,
        'studentName', v_student, 'className', v_class, 'amount', p_amount)),
      'net', p_amount - v_vat, 'vat', v_vat, 'total', p_amount, 'discount', 0, 'method', p_method,
      'paymentType', case when v_paid = 0 and p_amount = e.final_price then 'full' else 'deposit' end, 'paidOn', p_paid_on), p_admin);
  end if;

  insert into payment_transactions (enrollment_id, amount, method, transaction_date, note, recorded_by, tax_invoice_id, receipt_id)
  values (e.id, p_amount, p_method, (p_paid_on + time '12:00') at time zone 'Asia/Bangkok', p_note, p_admin,
    case when v_doc->>'kind' = 'tax-invoice' then (v_doc->>'id')::uuid end, case when v_doc->>'kind' = 'receipt' then (v_doc->>'id')::uuid end)
  returning id into v_pay;
  perform billing_recount_enrollment(e.id);
  return jsonb_build_object('paymentId', v_pay, 'document', v_doc);
end $$;

-- ── Overseas trips ──────────────────────────────────────────────────────────
-- paid = confirmed − refunded (same rule as tripBalance in lib/vex/trip-pricing.ts)
create or replace function vex.trip_money(p_registration uuid) returns table (paid numeric, waiting numeric)
language sql stable set search_path = vex, public as $$
  select coalesce(sum(case when kind = 'refund' then -amount else amount end) filter (where status = 'confirmed'), 0),
    coalesce(sum(amount) filter (where status = 'pending' and kind = 'payment'), 0)
  from vex.trip_payments where registration_id = p_registration
$$;
revoke execute on function vex.trip_money(uuid) from public, anon, authenticated;
grant execute on function vex.trip_money(uuid) to service_role;

-- p_payment = a parent's slip being confirmed (its own amount counts) · null = money staff took themselves
create or replace function billing_receive_trip(p_registration uuid, p_payment uuid, p_amount numeric, p_method text, p_paid_on date, p_note text,
  p_admin uuid, p_admin_name text, p_deposit boolean default null)
returns jsonb language plpgsql set search_path = public as $$
declare
  g vex.trip_registrations;
  t vex.trips;
  s vex.trip_payments;
  pr parents;
  co invoice_companies;
  m record;
  v_amount numeric := p_amount;
  v_left numeric;
  v_deposit boolean;
  v_prior text;
  v_taxed boolean;
  v_vat numeric := 0;
  v_doc jsonb;
  v_pay uuid;
begin
  select * into g from vex.trip_registrations where id = p_registration for update;
  if not found then raise exception 'BILL:ไม่พบการลงทะเบียนทริปนี้'; end if;
  if g.is_test then raise exception 'BILL:ข้อมูลทดสอบออกเอกสารไม่ได้'; end if;
  if g.status <> 'submitted' or g.approved_at is null then raise exception 'BILL:ต้องอนุมัติรายการของครอบครัวนี้ก่อนรับเงิน'; end if;
  select * into m from vex.trip_money(g.id);
  v_left := g.total_amount - m.paid;
  if p_payment is not null then
    select * into s from vex.trip_payments where id = p_payment and registration_id = g.id and kind = 'payment' for update;
    if not found then raise exception 'BILL:ไม่พบสลิปนี้'; end if;
    if s.status = 'confirmed' then raise exception 'BILL:สลิปนี้ยืนยันแล้ว'; end if;
    v_amount := s.amount;
  else
    if m.waiting > 0 then raise exception 'BILL:ครอบครัวนี้มีสลิปรอตรวจ ให้ตรวจสลิปในหน้าทริปก่อน'; end if;
    if v_amount <= 0 or v_amount > v_left then raise exception 'BILL:ยอดรับต้องไม่เกินยอดค้าง'; end if;
  end if;

  select * into t from vex.trips where id = g.trip_id;
  select c.* into co from branches b join invoice_companies c on c.id = b.invoice_company_id where b.id = g.branch_id;
  v_deposit := coalesce(p_deposit, m.paid <= 0) and v_amount < v_left;
  if co.id is not null then
    select * into pr from parents where id = g.parent_id;
    select string_agg(coalesce(x.tax_invoice_number, r.receipt_number) || ' ' || to_char(p.amount, 'FM999,999,990.00'), ', ' order by p.created_at) into v_prior
    from vex.trip_payments p left join tax_invoices x on x.id = p.tax_invoice_id left join receipts r on r.id = p.receipt_id
    where p.registration_id = g.id and p.status = 'confirmed' and (x.is_deposit or r.is_deposit);
    v_taxed := co.is_vat_registered and t.vat_mode = 'inclusive';
    if v_taxed then v_vat := round(v_amount - v_amount / 1.07, 2); end if;
    v_doc := billing_issue_document(jsonb_build_object(
      'deposit', v_deposit, 'companyId', co.id, 'branchId', g.branch_id, 'tripRegistrationId', g.id, 'taxed', v_taxed,
      'customer', jsonb_build_object('billingType', 'personal', 'name', coalesce(nullif(pr.display_name, ''), g.contact_name),
        'address', jsonb_strip_nulls(jsonb_build_object('houseNumber', pr.address_house_number, 'street', pr.address_street,
          'subDistrict', pr.address_sub_district, 'district', pr.address_district, 'province', pr.address_province, 'postalCode', pr.address_postal_code)),
        'phone', coalesce(nullif(g.contact_phone, ''), pr.phone), 'email', pr.email),
      'items', jsonb_build_array(jsonb_build_object('studentName', '', 'className', '', 'amount', v_amount,
        'description', case when not v_deposit and m.paid <= 0 then 'ชำระ' else billing_payment_words(v_deposit, v_amount >= v_left) end || ' ค่าเดินทางไปแข่งขัน ' || t.name
          || case when v_amount >= v_left then coalesce(' (หักมัดจำแล้ว ' || v_prior || ')', '') else '' end)),
      'net', v_amount - v_vat, 'vat', v_vat, 'total', v_amount, 'discount', 0, 'method', p_method,
      'paymentType', case when m.paid <= 0 and not v_deposit then 'full' else 'deposit' end, 'paidOn', p_paid_on), p_admin);
  end if;

  if p_payment is not null then
    update vex.trip_payments set status = 'confirmed', method = p_method, reviewed_by = p_admin_name, reviewed_at = now(),
      tax_invoice_id = case when v_doc->>'kind' = 'tax-invoice' then (v_doc->>'id')::uuid end,
      receipt_id = case when v_doc->>'kind' = 'receipt' then (v_doc->>'id')::uuid end
    where id = p_payment;
    v_pay := p_payment;
  else
    insert into vex.trip_payments (registration_id, kind, amount, transferred_at, status, method, note, created_by_name, reviewed_by, reviewed_at, tax_invoice_id, receipt_id)
    values (g.id, 'payment', v_amount, p_paid_on::text, 'confirmed', p_method, p_note, p_admin_name, p_admin_name, now(),
      case when v_doc->>'kind' = 'tax-invoice' then (v_doc->>'id')::uuid end, case when v_doc->>'kind' = 'receipt' then (v_doc->>'id')::uuid end)
    returning id into v_pay;
  end if;
  return jsonb_build_object('paymentId', v_pay, 'document', v_doc);
end $$;

create or replace function billing_cancel_trip_payment(p_payment uuid, p_reason text, p_admin uuid, p_admin_name text)
returns jsonb language plpgsql set search_path = public as $$
declare s vex.trip_payments; v_reg uuid; v_doc jsonb;
begin
  select registration_id into v_reg from vex.trip_payments where id = p_payment;
  perform 1 from vex.trip_registrations where id = v_reg for update; -- same lock order as receiving
  select * into s from vex.trip_payments where id = p_payment and kind = 'payment' for update;
  if not found then raise exception 'BILL:ไม่พบรายการรับเงินนี้'; end if;
  if s.status = 'rejected' then return null; end if;
  if s.status = 'confirmed' then v_doc := billing_cancel_document(s.tax_invoice_id, s.receipt_id, p_reason, p_admin); end if;
  update vex.trip_payments set status = 'rejected', note = p_reason, reviewed_by = p_admin_name, reviewed_at = now() where id = s.id;
  return v_doc;
end $$;

-- ── Reading ─────────────────────────────────────────────────────────────────
create or replace function billing_board(p_branches uuid[])
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x."sortDate" desc), '[]'::jsonb) from (
    select 'bill' source, b.id, b.bill_number number, b.customer->>'name' customer, b.customer->>'phone' phone, b.title detail, b.branch_id "branchId",
      b.bill_date date, b.due_date "dueDate", b.total_amount total, b.paid_amount paid, b.status,
      b.deposit_amount "depositAmount", b.net_amount "netAmount", b.wht_rate "whtRate", null::uuid "tripId", b.created_at "sortDate"
    from bills b where p_branches is null or b.branch_id = any(p_branches)
    union all
    select 'enrollment', e.id, null, p.display_name, p.phone, concat_ws(' · ', coalesce(nullif(s.nickname, ''), s.name), j.name), e.branch_id,
      (e.enrolled_at at time zone 'Asia/Bangkok')::date, null, e.final_price, e.paid_amount, 'issued', 0, e.final_price, 0, null, e.enrolled_at
    from enrollments e
    join parents p on p.id = e.parent_id join students s on s.id = e.student_id join classes c on c.id = e.class_id join subjects j on j.id = c.subject_id
    where e.status in ('active', 'completed', 'paused') and e.payment_status in ('pending', 'partial') and e.final_price > e.paid_amount
      and (p_branches is null or e.branch_id = any(p_branches))
    union all
    -- overseas trips: families staff approved, still owing (slips waiting for review are said in the detail)
    select 'trip', g.id, null, coalesce(nullif(p.display_name, ''), g.contact_name), coalesce(nullif(g.contact_phone, ''), p.phone),
      concat_ws(' · ', t.name, case when m.waiting > 0 then 'มีสลิปรอตรวจ' end), g.branch_id,
      (g.approved_at at time zone 'Asia/Bangkok')::date, null, g.total_amount, m.paid, 'issued', 0, g.total_amount, 0, t.id, g.approved_at
    from vex.trip_registrations g
    join vex.trips t on t.id = g.trip_id left join parents p on p.id = g.parent_id cross join lateral vex.trip_money(g.id) m
    where g.status = 'submitted' and not g.is_test and g.approved_at is not null and g.total_amount > m.paid
      and (p_branches is null or g.branch_id = any(p_branches))
  ) x
$$;

create or replace function billing_documents(p_kind text, p_branches uuid[], p_from date, p_to date)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x."issuedAt" desc, x.number desc), '[]'::jsonb) from (
    select t.id, t.tax_invoice_number number, t.issued_at "issuedAt", coalesce(nullif(t.billing_name, ''), t.customer_name) customer, t.customer_phone phone,
      t.billing_tax_id "taxId", t.branch_id "branchId", t.invoice_company_id "companyId", t.total_amount total, t.vat_amount vat, t.status,
      t.enrollment_id "enrollmentId", t.bill_id "billId", t.void_reason note,
      (select tax_invoice_number from tax_invoices v where v.id = t.voided_by_id) "replacedBy",
      (select string_agg(c.credit_note_number, ', ') from credit_notes c where c.tax_invoice_id = t.id and c.status <> 'void') "creditNotes",
      t.is_deposit "isDeposit", (select trip_id from vex.trip_registrations g where g.id = t.trip_registration_id) "tripId"
    from tax_invoices t where p_kind = 'tax-invoice' or (p_kind = 'deposit' and t.is_deposit)
    union all
    select r.id, r.receipt_number, r.issued_at, r.customer_name, r.customer_phone, r.customer_tax_id, r.branch_id, r.invoice_company_id, r.total_amount,
      r.vat_amount, r.status, r.enrollment_id, r.bill_id, r.note, null, null,
      r.is_deposit, (select trip_id from vex.trip_registrations g where g.id = r.trip_registration_id)
    from receipts r where p_kind = 'receipt' or (p_kind = 'deposit' and r.is_deposit)
    union all
    select n.id, n.credit_note_number, n.issued_date::timestamp at time zone 'Asia/Bangkok', coalesce(nullif(n.billing_name, ''), n.customer_name), n.customer_phone,
      n.billing_tax_id, n.branch_id, n.invoice_company_id, n.refund_amount, n.vat_amount, n.status, n.enrollment_id,
      coalesce((select bill_id from tax_invoices where id = n.tax_invoice_id), (select bill_id from receipts where id = n.receipt_id)), n.reason, null, null,
      false, (select g.trip_id from vex.trip_registrations g join tax_invoices t on t.trip_registration_id = g.id where t.id = n.tax_invoice_id)
    from credit_notes n where n.document_type = p_kind
  ) x
  where (p_branches is null or x."branchId" = any(p_branches))
    and (x."issuedAt" at time zone 'Asia/Bangkok')::date between p_from and p_to
$$;

-- ── Quotations ──────────────────────────────────────────────────────────────
-- Same content as a bill. Numbered when saved, editable until it becomes a bill; "expired" is worked out from valid_until.
alter table document_counters drop constraint if exists document_counters_kind_check;
alter table document_counters add constraint document_counters_kind_check check (kind in ('bill', 'quotation', 'receipt', 'tax-invoice', 'credit-note', 'refund-note'));
alter table invoice_companies add column if not exists quotation_prefix text not null default 'QT';

create table if not exists quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null,
  invoice_company_id uuid not null references invoice_companies(id),
  branch_id uuid not null references branches(id),
  contact_id uuid references billing_contacts(id),
  customer jsonb not null default '{}'::jsonb,
  title text,
  reference text,
  quote_date date not null default (now() at time zone 'Asia/Bangkok')::date,
  valid_until date,
  items jsonb not null default '[]'::jsonb,
  price_mode text not null default 'exclusive' check (price_mode in ('exclusive','inclusive','none')),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  subtotal numeric(12,2) not null default 0,
  net_amount numeric(12,2) not null default 0,
  vat_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  wht_rate numeric(4,2) not null default 0,
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  note text,
  status text not null default 'open' check (status in ('open','accepted','rejected','void')),
  status_reason text,
  bill_id uuid references bills(id),
  history jsonb not null default '[]'::jsonb, -- [{action, detail, actor, at}]
  revision integer not null default 1,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (invoice_company_id, quotation_number)
);
create index if not exists quotations_branch_date on quotations (branch_id, quote_date desc);
alter table quotations enable row level security;
revoke all on quotations from anon, authenticated;
grant all on quotations to service_role;

create or replace function next_document_number(p_company_id uuid, p_kind text)
returns text language plpgsql set search_path = public as $$
declare
  c invoice_companies;
  v_yymm text := to_char(now() at time zone 'Asia/Bangkok', 'YYMM');
  v_no integer;
begin
  select * into c from invoice_companies where id = p_company_id;
  if not found then raise exception 'Invoice company not found: %', p_company_id; end if;
  if p_kind = 'tax-invoice' and not c.is_vat_registered then
    raise exception 'Company is not VAT registered, cannot issue tax invoice';
  end if;
  insert into document_counters as d (company_id, kind, yymm, last_number)
  values (p_company_id, p_kind, v_yymm, 1)
  on conflict (company_id, kind, yymm) do update set last_number = d.last_number + 1
  returning last_number into v_no;
  return case p_kind
      when 'receipt' then c.invoice_prefix
      when 'tax-invoice' then c.tax_invoice_prefix
      when 'credit-note' then c.credit_note_prefix
      when 'refund-note' then c.refund_note_prefix
      when 'quotation' then c.quotation_prefix
      else c.bill_prefix end
    || '-' || v_yymm || '-' || lpad(v_no::text, 4, '0');
end $$;

create or replace function billing_history_entry(p_action text, p_detail jsonb, p_admin uuid) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_array(jsonb_build_object('action', p_action, 'detail', p_detail, 'actor', p_admin, 'at', now()))
$$;

create or replace function billing_save_quotation(p_id uuid, p_revision integer, p_data jsonb, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare n quotations; q quotations;
begin
  n := jsonb_populate_record(null::quotations, p_data);
  if n.total_amount <= 0 then raise exception 'BILL:ยอดใบเสนอราคาต้องมากกว่า 0'; end if;
  if p_id is null then
    insert into quotations (quotation_number, invoice_company_id, branch_id, contact_id, customer, title, reference, quote_date, valid_until, items, price_mode,
      discount_amount, subtotal, net_amount, vat_amount, total_amount, wht_rate, deposit_amount, note, history, created_by, updated_by)
    values (next_document_number(n.invoice_company_id, 'quotation'), n.invoice_company_id, n.branch_id, n.contact_id, n.customer, n.title, n.reference,
      n.quote_date, n.valid_until, n.items, n.price_mode, n.discount_amount, n.subtotal, n.net_amount, n.vat_amount, n.total_amount, n.wht_rate,
      n.deposit_amount, n.note, billing_history_entry('create', jsonb_build_object('total', n.total_amount), p_admin), p_admin, p_admin)
    returning * into q;
    return jsonb_build_object('id', q.id, 'number', q.quotation_number);
  end if;
  select * into q from quotations where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบใบเสนอราคานี้'; end if;
  if q.status <> 'open' then raise exception 'BILL:ใบเสนอราคานี้ปิดไปแล้ว แก้ไม่ได้ ให้คัดลอกเป็นใบใหม่'; end if;
  if q.revision is distinct from p_revision then raise exception 'BILL:มีคนแก้ใบนี้ไปก่อนแล้ว โหลดหน้าใหม่แล้วแก้อีกครั้ง'; end if;
  if n.invoice_company_id <> q.invoice_company_id then raise exception 'BILL:มีเลขที่แล้ว เปลี่ยนบริษัทผู้ออกไม่ได้ ให้คัดลอกเป็นใบใหม่'; end if;
  update quotations set branch_id = n.branch_id, contact_id = n.contact_id, customer = n.customer, title = n.title, reference = n.reference,
    quote_date = n.quote_date, valid_until = n.valid_until, items = n.items, price_mode = n.price_mode, discount_amount = n.discount_amount,
    subtotal = n.subtotal, net_amount = n.net_amount, vat_amount = n.vat_amount, total_amount = n.total_amount, wht_rate = n.wht_rate,
    deposit_amount = n.deposit_amount, note = n.note, updated_by = p_admin, updated_at = now(), revision = q.revision + 1,
    history = q.history || billing_history_entry('edit', jsonb_build_object('from', q.total_amount, 'to', n.total_amount), p_admin)
  where id = p_id;
  return jsonb_build_object('id', q.id, 'number', q.quotation_number);
end $$;

-- open ↔ rejected · open/rejected → void. Accepted only happens by making the bill.
create or replace function billing_quotation_status(p_id uuid, p_status text, p_reason text, p_admin uuid)
returns void language plpgsql set search_path = public as $$
declare q quotations;
begin
  select * into q from quotations where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบใบเสนอราคานี้'; end if;
  if p_status not in ('open', 'rejected', 'void') then raise exception 'BILL:ไม่รู้จักสถานะนี้'; end if;
  if q.status in ('accepted', 'void') then raise exception 'BILL:ใบเสนอราคานี้ปิดไปแล้ว'; end if;
  update quotations set status = p_status, status_reason = nullif(p_reason, ''), updated_by = p_admin, updated_at = now(), revision = revision + 1,
    history = history || billing_history_entry(p_status, jsonb_build_object('reason', p_reason), p_admin)
  where id = p_id;
end $$;

-- customer agreed → a draft bill with the same content. Again only when that bill was cancelled.
create or replace function billing_quotation_to_bill(p_id uuid, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare q quotations; v_today date := (now() at time zone 'Asia/Bangkok')::date; v_days integer; v_bill jsonb;
begin
  select * into q from quotations where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบใบเสนอราคานี้'; end if;
  if q.status = 'void' then raise exception 'BILL:ใบเสนอราคานี้ยกเลิกแล้ว'; end if;
  if exists (select 1 from bills where id = q.bill_id and status <> 'void') then return jsonb_build_object('id', q.bill_id); end if;
  select coalesce((select credit_days from billing_contacts where id = q.contact_id), 30) into v_days;
  v_bill := billing_save_bill(null, null, to_jsonb(q) || jsonb_build_object('reference', q.quotation_number, 'bill_date', v_today, 'due_date', v_today + v_days), p_admin);
  update quotations set status = 'accepted', status_reason = null, bill_id = (v_bill->>'id')::uuid, updated_by = p_admin, updated_at = now(), revision = revision + 1,
    history = history || billing_history_entry('accepted', '{}'::jsonb, p_admin)
  where id = p_id;
  return jsonb_build_object('id', v_bill->>'id');
end $$;

-- ── New receipt / tax invoice / deposit paper in one go ─────────────────────
-- Bill + number + money + paper in one transaction, so the balance and history work like any other bill.
create or replace function billing_create_paid(p_data jsonb, p_amount numeric, p_wht numeric, p_method text, p_paid_on date, p_deposit boolean, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  v_id := (billing_save_bill(null, null, p_data, p_admin)->>'id')::uuid;
  perform billing_issue_bill(v_id, p_admin);
  return jsonb_build_object('id', v_id) || billing_receive_bill(v_id, p_amount, p_wht, p_method, p_paid_on, null, p_admin, p_deposit);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'billing\_%' or p.proname = 'next_document_number' or p.proname like 'generate\_next\_%\_number')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
