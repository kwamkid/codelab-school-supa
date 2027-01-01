-- Billing (1 Jan 2027): bills to schools/companies, deposits, one engine for taking money.
-- Everything is written by the server (service role) through the functions below, so a payment,
-- its document and the balance are saved together or not at all.

begin;

-- ── 1. Document numbers ─────────────────────────────────────────────────────
-- The old counters skipped 0001 every month (RETURNING reads the row AFTER the update).
-- One table, one function; the old function names stay as wrappers (same signature).
create table if not exists document_counters (
  company_id uuid not null references invoice_companies(id) on delete cascade,
  kind text not null check (kind in ('receipt','tax-invoice','credit-note','refund-note','bill')),
  yymm text not null,
  last_number integer not null default 0,
  primary key (company_id, kind, yymm)
);
alter table invoice_companies add column if not exists bill_prefix text not null default 'INV';

insert into document_counters (company_id, kind, yymm, last_number)
select company_id, kind, split_part(no, '-', 2), max(split_part(no, '-', 3)::int)
from (
  select invoice_company_id company_id, 'tax-invoice' kind, tax_invoice_number no from tax_invoices
  union all select invoice_company_id, 'receipt', receipt_number from receipts
  union all select invoice_company_id, document_type, credit_note_number from credit_notes
) d
where no ~ '^[^-]+-\d{4}-\d+$'
group by 1, 2, 3
on conflict (company_id, kind, yymm) do update set last_number = greatest(document_counters.last_number, excluded.last_number);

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
      else c.bill_prefix end
    || '-' || v_yymm || '-' || lpad(v_no::text, 4, '0');
end $$;

create or replace function generate_next_receipt_number(p_company_id uuid) returns text language sql set search_path = public as $$ select next_document_number(p_company_id, 'receipt') $$;
create or replace function generate_next_tax_invoice_number(p_company_id uuid) returns text language sql set search_path = public as $$ select next_document_number(p_company_id, 'tax-invoice') $$;
create or replace function generate_next_credit_note_number(p_company_id uuid) returns text language sql set search_path = public as $$ select next_document_number(p_company_id, 'credit-note') $$;
create or replace function generate_next_refund_note_number(p_company_id uuid) returns text language sql set search_path = public as $$ select next_document_number(p_company_id, 'refund-note') $$;

-- ── 2. Tables ───────────────────────────────────────────────────────────────
create table if not exists billing_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tax_id text,
  branch_label text,
  address text,
  contact_name text,
  phone text,
  email text,
  credit_days integer not null default 30 check (credit_days between 0 and 365),
  price_mode text not null default 'exclusive' check (price_mode in ('exclusive','inclusive','none')),
  wht_rate numeric(4,2) not null default 0 check (wht_rate between 0 and 15),
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  bill_number text,                       -- given when issued, never changes
  invoice_company_id uuid not null references invoice_companies(id),
  branch_id uuid not null references branches(id),
  contact_id uuid references billing_contacts(id),
  customer jsonb not null default '{}'::jsonb, -- copy printed on the bill {name,taxId,branchLabel,address,contactName,phone,email}
  title text,
  reference text,                         -- customer's PO / quotation number
  bill_date date not null default (now() at time zone 'Asia/Bangkok')::date,
  due_date date,
  items jsonb not null default '[]'::jsonb, -- [{description, qty, unit, unitPrice}]
  price_mode text not null default 'exclusive' check (price_mode in ('exclusive','inclusive','none')),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  subtotal numeric(12,2) not null default 0,   -- sum of the lines as typed
  net_amount numeric(12,2) not null default 0, -- before VAT
  vat_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  wht_rate numeric(4,2) not null default 0,
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  paid_amount numeric(12,2) not null default 0, -- includes tax withheld by the customer
  status text not null default 'draft' check (status in ('draft','issued','void')),
  note text,
  void_reason text,
  revision integer not null default 1,
  issued_at timestamptz,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists bills_number_company on bills (invoice_company_id, bill_number) where bill_number is not null;
create index if not exists bills_branch_date on bills (branch_id, bill_date desc);

create table if not exists bill_payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id),
  amount numeric(12,2) not null check (amount > 0), -- taken off the bill = money in + tax withheld
  wht_amount numeric(12,2) not null default 0 check (wht_amount >= 0),
  method text not null,
  paid_on date not null,
  note text,
  tax_invoice_id uuid references tax_invoices(id),
  receipt_id uuid references receipts(id),
  credit_note_id uuid references credit_notes(id),
  status text not null default 'active' check (status in ('active','cancelled')),
  cancel_reason text,
  cancelled_at timestamptz,
  recorded_by uuid,
  created_at timestamptz not null default now(),
  check (wht_amount < amount)
);
create index if not exists bill_payments_bill on bill_payments (bill_id, created_at);

create table if not exists bill_history (
  id bigint generated always as identity primary key,
  bill_id uuid not null references bills(id) on delete cascade,
  action text not null,                   -- create | edit | issue | void | payment | payment_cancel
  detail jsonb not null default '{}'::jsonb,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists bill_history_bill on bill_history (bill_id, created_at desc);

alter table tax_invoices add column if not exists bill_id uuid references bills(id);
alter table receipts add column if not exists bill_id uuid references bills(id);
create index if not exists tax_invoices_bill on tax_invoices (bill_id) where bill_id is not null;
create index if not exists receipts_bill on receipts (bill_id) where bill_id is not null;
-- which document a course payment produced (needed to cancel both together)
alter table payment_transactions add column if not exists tax_invoice_id uuid references tax_invoices(id);
alter table payment_transactions add column if not exists receipt_id uuid references receipts(id);

alter table document_counters enable row level security;
alter table billing_contacts enable row level security;
alter table bills enable row level security;
alter table bill_payments enable row level security;
alter table bill_history enable row level security;
revoke all on document_counters, billing_contacts, bills, bill_payments, bill_history from anon, authenticated;
grant all on document_counters, billing_contacts, bills, bill_payments, bill_history to service_role;

-- ── 3. Bills: save · issue · void ───────────────────────────────────────────
create or replace function billing_save_bill(p_id uuid, p_revision integer, p_data jsonb, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare
  n bills;
  b bills;
begin
  n := jsonb_populate_record(null::bills, p_data);
  if p_id is null then
    insert into bills (invoice_company_id, branch_id, contact_id, customer, title, reference, bill_date, due_date, items,
      price_mode, discount_amount, subtotal, net_amount, vat_amount, total_amount, wht_rate, deposit_amount, note, created_by, updated_by)
    values (n.invoice_company_id, n.branch_id, n.contact_id, n.customer, n.title, n.reference, n.bill_date, n.due_date, n.items,
      n.price_mode, n.discount_amount, n.subtotal, n.net_amount, n.vat_amount, n.total_amount, n.wht_rate, n.deposit_amount, n.note, p_admin, p_admin)
    returning * into b;
    insert into bill_history (bill_id, action, detail, actor_id) values (b.id, 'create', jsonb_build_object('total', b.total_amount), p_admin);
    return jsonb_build_object('id', b.id, 'revision', b.revision);
  end if;

  select * into b from bills where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status = 'void' then raise exception 'BILL:บิลนี้ยกเลิกแล้ว แก้ไม่ได้'; end if;
  if b.revision <> p_revision then raise exception 'BILL:มีคนแก้บิลนี้ไปก่อนแล้ว โหลดหน้าใหม่แล้วแก้อีกครั้ง'; end if;
  if b.status = 'issued' and n.invoice_company_id <> b.invoice_company_id then
    raise exception 'BILL:บิลมีเลขที่แล้ว เปลี่ยนบริษัทผู้ออกไม่ได้';
  end if;
  if b.paid_amount > 0 then
    if n.total_amount < b.paid_amount then raise exception 'BILL:ยอดใหม่ต่ำกว่าเงินที่รับมาแล้ว'; end if;
    if n.price_mode <> b.price_mode or n.customer is distinct from b.customer or n.branch_id <> b.branch_id then
      raise exception 'BILL:รับเงินและออกใบกำกับแล้ว เปลี่ยนลูกค้า สาขา หรือแบบ VAT ไม่ได้';
    end if;
  end if;

  update bills set invoice_company_id = n.invoice_company_id, branch_id = n.branch_id, contact_id = n.contact_id, customer = n.customer,
    title = n.title, reference = n.reference, bill_date = n.bill_date, due_date = n.due_date, items = n.items, price_mode = n.price_mode,
    discount_amount = n.discount_amount, subtotal = n.subtotal, net_amount = n.net_amount, vat_amount = n.vat_amount,
    total_amount = n.total_amount, wht_rate = n.wht_rate, deposit_amount = n.deposit_amount, note = n.note,
    updated_by = p_admin, updated_at = now(), revision = b.revision + 1
  where id = p_id;
  insert into bill_history (bill_id, action, detail, actor_id)
  values (p_id, 'edit', jsonb_build_object('from', b.total_amount, 'to', n.total_amount, 'before', to_jsonb(b) - 'created_at' - 'updated_at'), p_admin);
  return jsonb_build_object('id', p_id, 'revision', b.revision + 1);
end $$;

create or replace function billing_issue_bill(p_id uuid, p_admin uuid)
returns text language plpgsql set search_path = public as $$
declare b bills; v_no text;
begin
  select * into b from bills where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status = 'issued' then return b.bill_number; end if;
  if b.status = 'void' then raise exception 'BILL:บิลนี้ยกเลิกแล้ว'; end if;
  if b.total_amount <= 0 then raise exception 'BILL:ยอดบิลต้องมากกว่า 0'; end if;
  v_no := next_document_number(b.invoice_company_id, 'bill');
  update bills set status = 'issued', bill_number = v_no, issued_at = now(), updated_by = p_admin, updated_at = now(), revision = revision + 1 where id = p_id;
  insert into bill_history (bill_id, action, detail, actor_id) values (p_id, 'issue', jsonb_build_object('number', v_no), p_admin);
  return v_no;
end $$;

create or replace function billing_void_bill(p_id uuid, p_reason text, p_admin uuid)
returns void language plpgsql set search_path = public as $$
declare b bills;
begin
  select * into b from bills where id = p_id for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status = 'void' then return; end if;
  if b.paid_amount > 0 then raise exception 'BILL:บิลนี้รับเงินแล้ว ยกเลิกรายการรับเงินก่อน'; end if;
  update bills set status = 'void', void_reason = p_reason, updated_by = p_admin, updated_at = now(), revision = revision + 1 where id = p_id;
  insert into bill_history (bill_id, action, detail, actor_id) values (p_id, 'void', jsonb_build_object('reason', p_reason), p_admin);
end $$;

-- ── 4. Taking money ─────────────────────────────────────────────────────────
-- p_doc: {companyId, branchId, enrollmentId, billId, taxed, customer{…}, items, net, vat, total, discount, method, paymentType, paidOn}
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
    insert into tax_invoices (tax_invoice_number, invoice_company_id, enrollment_id, bill_id, branch_id, billing_type, billing_name, billing_address,
      billing_tax_id, billing_company_branch, customer_name, customer_phone, customer_email, customer_address, customer_tax_id, items, subtotal,
      vat_amount, discount_type, discount_value, discount_amount, total_amount, payment_method, payment_type, paid_amount, payment_date,
      original_payment_date, status, issued_at, created_by)
    values (v_no, v_company, (p_doc->>'enrollmentId')::uuid, (p_doc->>'billId')::uuid, (p_doc->>'branchId')::uuid, coalesce(c->>'billingType','personal'),
      coalesce(c->>'name',''), coalesce(c->'address','{}'), c->>'taxId', c->>'branchLabel', coalesce(c->>'name',''), c->>'phone', c->>'email',
      coalesce(c->'address','{}'), c->>'taxId', p_doc->'items', (p_doc->>'net')::numeric, (p_doc->>'vat')::numeric, 'fixed',
      (p_doc->>'discount')::numeric, (p_doc->>'discount')::numeric, v_total, p_doc->>'method', p_doc->>'paymentType', v_total, v_paid, v_paid,
      'active', now(), p_admin)
    returning id into v_id;
    return jsonb_build_object('kind', 'tax-invoice', 'id', v_id, 'number', v_no);
  end if;
  v_no := next_document_number(v_company, 'receipt');
  insert into receipts (receipt_number, invoice_company_id, enrollment_id, bill_id, branch_id, customer_name, customer_phone, customer_email,
    customer_address, customer_tax_id, items, subtotal, vat_amount, discount_type, discount_value, discount_amount, total_amount, payment_method,
    payment_type, paid_amount, payment_date, status, issued_at, created_by)
  values (v_no, v_company, (p_doc->>'enrollmentId')::uuid, (p_doc->>'billId')::uuid, (p_doc->>'branchId')::uuid, coalesce(c->>'name',''), c->>'phone',
    c->>'email', coalesce(c->'address','{}'), c->>'taxId', p_doc->'items', (p_doc->>'net')::numeric, 0, 'fixed', (p_doc->>'discount')::numeric,
    (p_doc->>'discount')::numeric, v_total, p_doc->>'method', p_doc->>'paymentType', v_total, v_paid, 'active', now(), p_admin)
  returning id into v_id;
  return jsonb_build_object('kind', 'receipt', 'id', v_id, 'number', v_no);
end $$;

create or replace function billing_receive_bill(p_bill uuid, p_amount numeric, p_wht numeric, p_method text, p_paid_on date, p_note text, p_admin uuid)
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
begin
  select * into b from bills where id = p_bill for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status <> 'issued' then raise exception 'BILL:ต้องออกบิลก่อนจึงรับเงินได้'; end if;
  v_left := b.total_amount - b.paid_amount;
  if p_amount <= 0 or p_amount > v_left then raise exception 'BILL:ยอดรับต้องไม่เกินยอดค้าง'; end if;
  if p_wht < 0 or p_wht >= p_amount then raise exception 'BILL:ยอดหัก ณ ที่จ่ายไม่ถูกต้อง'; end if;

  v_taxed := b.price_mode <> 'none' and (select is_vat_registered from invoice_companies where id = b.invoice_company_id);
  v_whole := b.paid_amount = 0 and p_amount = b.total_amount;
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
      'description', case when b.paid_amount = 0 then 'มัดจำ' else 'ชำระเพิ่ม' end || ' ตามใบแจ้งหนี้ ' || b.bill_number || coalesce(' · ' || nullif(b.title, ''), ''),
      'studentName', '', 'className', '', 'amount', case when b.price_mode = 'exclusive' then p_amount - v_vat else p_amount end));
  end if;

  v_doc := billing_issue_document(jsonb_build_object(
    'companyId', b.invoice_company_id, 'branchId', b.branch_id, 'billId', b.id, 'taxed', v_taxed,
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

create or replace function billing_recount_enrollment(p_enrollment uuid)
returns void language sql set search_path = public as $$
  update enrollments e set
    paid_amount = s.paid,
    payment_status = (case when s.paid >= e.final_price then 'paid' when s.paid > 0 then 'partial' else 'pending' end)::payment_status,
    paid_date = case when s.paid > 0 then s.last_on end,
    updated_at = now()
  from (select coalesce(sum(amount), 0) paid, max(transaction_date) last_on from payment_transactions where enrollment_id = p_enrollment) s
  where e.id = p_enrollment
$$;

create or replace function billing_receive_enrollment(p_enrollment uuid, p_amount numeric, p_method text, p_paid_on date, p_note text, p_admin uuid)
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
begin
  select * into e from enrollments where id = p_enrollment for update;
  if not found then raise exception 'BILL:ไม่พบการลงทะเบียนนี้'; end if;
  select coalesce(sum(amount), 0) into v_paid from payment_transactions where enrollment_id = e.id;
  if p_amount <= 0 or p_amount > e.final_price - v_paid then raise exception 'BILL:ยอดรับต้องไม่เกินยอดค้าง'; end if;

  select c.* into co from branches b join invoice_companies c on c.id = b.invoice_company_id where b.id = e.branch_id;
  if co.id is not null then
    select * into pr from parents where id = e.parent_id;
    select coalesce(nullif(nickname, ''), name) into v_student from students where id = e.student_id;
    select name into v_class from classes where id = e.class_id;
    -- the family's latest paper keeps its tax details on the next one
    select * into last from tax_invoices where enrollment_id = e.id and status = 'active' order by created_at desc limit 1;
    select tax_invoice_number into v_first from tax_invoices where enrollment_id = e.id and status = 'active' order by created_at limit 1;
    if co.is_vat_registered then v_vat := round(p_amount - p_amount / 1.07, 2); end if;
    v_doc := billing_issue_document(jsonb_build_object(
      'companyId', co.id, 'branchId', e.branch_id, 'enrollmentId', e.id, 'taxed', co.is_vat_registered,
      'customer', jsonb_build_object(
        'billingType', coalesce(last.billing_type, 'personal'),
        'name', coalesce(nullif(last.billing_name, ''), pr.display_name),
        'address', coalesce(nullif(last.billing_address, '{}'::jsonb), jsonb_strip_nulls(jsonb_build_object('houseNumber', pr.address_house_number,
          'street', pr.address_street, 'subDistrict', pr.address_sub_district, 'district', pr.address_district, 'province', pr.address_province,
          'postalCode', pr.address_postal_code))),
        'taxId', last.billing_tax_id, 'branchLabel', last.billing_company_branch, 'phone', pr.phone, 'email', pr.email),
      'items', jsonb_build_array(jsonb_build_object(
        'description', case when v_paid = 0 and p_amount < e.final_price then 'มัดจำค่าเรียน' else 'ชำระค่าเรียน' end || coalesce(' (อ้างอิง ' || v_first || ')', ''),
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

-- ── 5. Cancelling a payment ─────────────────────────────────────────────────
-- Same month as the document: void it. Later (its VAT month has been filed): credit note instead.
create or replace function billing_cancel_document(p_tax uuid, p_receipt uuid, p_reason text, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare
  t tax_invoices;
  r receipts;
  v_month text := to_char(now() at time zone 'Asia/Bangkok', 'YYYYMM');
  v_no text;
  v_id uuid;
begin
  if p_tax is not null then
    select * into t from tax_invoices where id = p_tax for update;
    while t.status <> 'active' and t.voided_by_id is not null loop -- reissued with new tax details: follow to the live paper
      select * into t from tax_invoices where id = t.voided_by_id for update;
    end loop;
    if t.status <> 'active' then return null; end if;
    if exists (select 1 from credit_notes where tax_invoice_id = t.id and status <> 'void') then
      raise exception 'BILL:ใบกำกับใบนี้มีใบลดหนี้แล้ว';
    end if;
    if to_char(t.issued_at at time zone 'Asia/Bangkok', 'YYYYMM') = v_month then
      update tax_invoices set status = 'void', void_reason = p_reason, updated_at = now() where id = t.id;
      return jsonb_build_object('kind', 'void', 'number', t.tax_invoice_number);
    end if;
    v_no := next_document_number(t.invoice_company_id, 'credit-note');
    insert into credit_notes (credit_note_number, invoice_company_id, enrollment_id, branch_id, customer_name, customer_phone, customer_email, customer_address,
      customer_tax_id, billing_type, billing_name, billing_address, billing_tax_id, billing_company_branch, items, refund_amount, vat_amount, reason,
      refund_type, status, issued_date, created_by, tax_invoice_id, document_type, payment_date)
    values (v_no, t.invoice_company_id, t.enrollment_id, t.branch_id, t.customer_name, t.customer_phone, t.customer_email, t.customer_address,
      left(t.customer_tax_id, 13), t.billing_type, t.billing_name, t.billing_address, left(t.billing_tax_id, 13), t.billing_company_branch,
      jsonb_build_array(jsonb_build_object('description', 'ยกเลิกการรับเงิน - ' || t.tax_invoice_number, 'amount', t.total_amount)),
      t.total_amount, t.vat_amount, p_reason, 'full', 'active', (now() at time zone 'Asia/Bangkok')::date, p_admin::text, t.id, 'credit-note', now())
    returning id into v_id;
    return jsonb_build_object('kind', 'credit-note', 'id', v_id, 'number', v_no);
  elsif p_receipt is not null then
    update receipts set status = 'void', note = concat_ws(' · ', note, p_reason), updated_at = now() where id = p_receipt returning * into r;
    return jsonb_build_object('kind', 'void', 'number', r.receipt_number);
  end if;
  return null;
end $$;

create or replace function billing_cancel_bill_payment(p_payment uuid, p_reason text, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare p bill_payments; v_bill uuid; v_doc jsonb;
begin
  select bill_id into v_bill from bill_payments where id = p_payment;
  perform 1 from bills where id = v_bill for update; -- same lock order as receiving
  select * into p from bill_payments where id = p_payment for update;
  if not found then raise exception 'BILL:ไม่พบรายการรับเงินนี้'; end if;
  if p.status = 'cancelled' then return null; end if;
  v_doc := billing_cancel_document(p.tax_invoice_id, p.receipt_id, p_reason, p_admin);
  update bill_payments set status = 'cancelled', cancel_reason = p_reason, cancelled_at = now(),
    credit_note_id = case when v_doc->>'kind' = 'credit-note' then (v_doc->>'id')::uuid end where id = p.id;
  update bills set paid_amount = paid_amount - p.amount, revision = revision + 1, updated_at = now() where id = p.bill_id;
  insert into bill_history (bill_id, action, detail, actor_id)
  values (p.bill_id, 'payment_cancel', jsonb_build_object('amount', p.amount, 'reason', p_reason, 'document', v_doc), p_admin);
  return v_doc;
end $$;

create or replace function billing_cancel_enrollment_payment(p_payment uuid, p_reason text, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare p payment_transactions; v_doc jsonb;
begin
  select * into p from payment_transactions where id = p_payment;
  if not found then raise exception 'BILL:ไม่พบรายการรับเงินนี้'; end if;
  perform 1 from enrollments where id = p.enrollment_id for update;
  v_doc := billing_cancel_document(p.tax_invoice_id, p.receipt_id, p_reason, p_admin);
  delete from payment_transactions where id = p.id;
  perform billing_recount_enrollment(p.enrollment_id);
  return v_doc;
end $$;

-- ── 6. Reading ──────────────────────────────────────────────────────────────
-- One list of everything to collect: bills + courses with a balance. p_branches null = every branch.
create or replace function billing_board(p_branches uuid[])
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x."sortDate" desc), '[]'::jsonb) from (
    select 'bill' source, b.id, b.bill_number number, b.customer->>'name' customer, b.customer->>'phone' phone, b.title detail, b.branch_id "branchId",
      b.bill_date date, b.due_date "dueDate", b.total_amount total, b.paid_amount paid, b.status,
      b.deposit_amount "depositAmount", b.net_amount "netAmount", b.wht_rate "whtRate", b.created_at "sortDate"
    from bills b where p_branches is null or b.branch_id = any(p_branches)
    union all
    select 'enrollment', e.id, null, p.display_name, p.phone, concat_ws(' · ', coalesce(nullif(s.nickname, ''), s.name), j.name), e.branch_id,
      (e.enrolled_at at time zone 'Asia/Bangkok')::date, null, e.final_price, e.paid_amount, 'issued', 0, e.final_price, 0, e.enrolled_at
    from enrollments e
    join parents p on p.id = e.parent_id join students s on s.id = e.student_id join classes c on c.id = e.class_id join subjects j on j.id = c.subject_id
    where e.status in ('active', 'completed', 'paused') and e.payment_status in ('pending', 'partial') and e.final_price > e.paid_amount
      and (p_branches is null or e.branch_id = any(p_branches))
  ) x
$$;

-- Issued papers of one kind in a date range (server-side filter: the old pages loaded every row, capped at 1,000).
create or replace function billing_documents(p_kind text, p_branches uuid[], p_from date, p_to date)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x."issuedAt" desc, x.number desc), '[]'::jsonb) from (
    select t.id, t.tax_invoice_number number, t.issued_at "issuedAt", coalesce(nullif(t.billing_name, ''), t.customer_name) customer, t.customer_phone phone,
      t.billing_tax_id "taxId", t.branch_id "branchId", t.invoice_company_id "companyId", t.total_amount total, t.vat_amount vat, t.status,
      t.enrollment_id "enrollmentId", t.bill_id "billId", t.void_reason note,
      (select tax_invoice_number from tax_invoices v where v.id = t.voided_by_id) "replacedBy",
      (select string_agg(c.credit_note_number, ', ') from credit_notes c where c.tax_invoice_id = t.id and c.status <> 'void') "creditNotes"
    from tax_invoices t where p_kind = 'tax-invoice'
    union all
    select r.id, r.receipt_number, r.issued_at, r.customer_name, r.customer_phone, r.customer_tax_id, r.branch_id, r.invoice_company_id, r.total_amount,
      r.vat_amount, r.status, r.enrollment_id, r.bill_id, r.note, null, null
    from receipts r where p_kind = 'receipt'
    union all
    select n.id, n.credit_note_number, n.issued_date::timestamp at time zone 'Asia/Bangkok', coalesce(nullif(n.billing_name, ''), n.customer_name), n.customer_phone,
      n.billing_tax_id, n.branch_id, n.invoice_company_id, n.refund_amount, n.vat_amount, n.status, n.enrollment_id,
      coalesce((select bill_id from tax_invoices where id = n.tax_invoice_id), (select bill_id from receipts where id = n.receipt_id)), n.reason, null, null
    from credit_notes n where n.document_type = p_kind
  ) x
  where (p_branches is null or x."branchId" = any(p_branches))
    and (x."issuedAt" at time zone 'Asia/Bangkok')::date between p_from and p_to
$$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'billing\_%' or p.proname = 'next_document_number' or p.proname like 'generate\_next\_%\_number')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

commit;
