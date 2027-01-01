-- Refunds and cancelling, trip VAT, ภ.พ.36 (owner, 1 Jan 2027). Additive; replaces functions of the two billing migrations.
--   1. Trip prices: VAT 7% is added on top (vex.trips.vat_mode 'exclusive', the new default).
--   2. vex.trip_payouts: does this transfer need ภ.พ.36, and when was it filed.
--   3. One way to give money back for a bill, a course or a trip: credit note per tax invoice, refund note per receipt,
--      money row and balance in one transaction. Optionally closes the bill / the family's trip.

begin;

-- ── 1. Trip VAT ─────────────────────────────────────────────────────────────
alter table vex.trips drop constraint if exists trips_vat_mode_check;
alter table vex.trips add constraint trips_vat_mode_check check (vat_mode in ('none', 'inclusive', 'exclusive'));
alter table vex.trips alter column vat_mode set default 'exclusive';
-- no family has signed up for either trip yet, so no agreed price changes
update vex.trips t set vat_mode = 'exclusive' where vat_mode = 'none'
  and not exists (select 1 from vex.trip_registrations g where g.trip_id = t.id and not g.is_test);

-- ── 2. ภ.พ.36 ───────────────────────────────────────────────────────────────
alter table vex.trip_payouts add column if not exists pp36 text not null default 'undecided';
alter table vex.trip_payouts add column if not exists pp36_filed_on date;
alter table vex.trip_payouts drop constraint if exists trip_payouts_pp36_check;
alter table vex.trip_payouts add constraint trip_payouts_pp36_check
  check (pp36 in ('undecided', 'needed', 'not_needed', 'filed') and (pp36 <> 'filed' or pp36_filed_on is not null));

-- ── 3. Refunds ──────────────────────────────────────────────────────────────
alter table bills add column if not exists refunded_amount numeric(12,2) not null default 0;
alter table bill_payments add column if not exists kind text not null default 'payment';
alter table bill_payments drop constraint if exists bill_payments_kind_check;
alter table bill_payments add constraint bill_payments_kind_check check (kind in ('payment', 'refund'));
alter table payment_transactions add column if not exists credit_note_id uuid references credit_notes(id);
alter table vex.trip_payments add column if not exists credit_note_id uuid references credit_notes(id);

-- Splits a refund over the papers of one debt, newest first, tax invoices before receipts.
-- → [{amount, kind, id, number}]; what no paper covers (old courses) comes back once without a paper.
create or replace function billing_refund_papers(p_bill uuid, p_enrollment uuid, p_trip uuid, p_amount numeric, p_reason text, p_on date, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare
  d record;
  v_rest numeric := p_amount;
  v_take numeric;
  v_vat numeric;
  v_kind text;
  v_no text;
  v_id uuid;
  v_out jsonb := '[]'::jsonb;
begin
  for d in
    select x.*, coalesce(u.used, 0) used, coalesce(u.used_vat, 0) used_vat from (
      select 1 ord, id tax_id, null::uuid receipt_id, tax_invoice_number number, issued_at, invoice_company_id, enrollment_id, branch_id, customer_name,
        customer_phone, customer_email, customer_address, customer_tax_id, billing_type, billing_name, billing_address, billing_tax_id,
        billing_company_branch, total_amount, vat_amount
      from tax_invoices where status = 'active' and (bill_id = p_bill or enrollment_id = p_enrollment or trip_registration_id = p_trip)
      union all
      select 2, null, id, receipt_number, issued_at, invoice_company_id, enrollment_id, branch_id, customer_name,
        customer_phone, customer_email, customer_address, customer_tax_id, 'personal', null, '{}'::jsonb, null,
        null, total_amount, vat_amount
      from receipts where status <> 'void' and (bill_id = p_bill or enrollment_id = p_enrollment or trip_registration_id = p_trip)
    ) x
    left join lateral (select sum(refund_amount) used, sum(vat_amount) used_vat from credit_notes c
      where c.status <> 'void' and (c.tax_invoice_id = x.tax_id or c.receipt_id = x.receipt_id)) u on true
    order by x.ord, x.issued_at desc, x.number desc
  loop
    exit when v_rest <= 0;
    v_take := least(v_rest, d.total_amount - d.used);
    continue when v_take <= 0;
    -- the last part takes the VAT that is left, so the papers add up to the original
    v_vat := case when v_take = d.total_amount - d.used then greatest(d.vat_amount - d.used_vat, 0) else round(v_take * d.vat_amount / d.total_amount, 2) end;
    v_kind := case when d.tax_id is not null then 'credit-note' else 'refund-note' end;
    v_no := next_document_number(d.invoice_company_id, v_kind);
    insert into credit_notes (credit_note_number, invoice_company_id, enrollment_id, branch_id, customer_name, customer_phone, customer_email, customer_address,
      customer_tax_id, billing_type, billing_name, billing_address, billing_tax_id, billing_company_branch, items, refund_amount, vat_amount, reason,
      refund_type, status, issued_date, created_by, tax_invoice_id, receipt_id, document_type, payment_date)
    values (v_no, d.invoice_company_id, d.enrollment_id, d.branch_id, d.customer_name, d.customer_phone, d.customer_email, d.customer_address,
      left(d.customer_tax_id, 13), d.billing_type, d.billing_name, d.billing_address, left(d.billing_tax_id, 13), d.billing_company_branch,
      jsonb_build_array(jsonb_build_object('description', 'คืนเงิน' || case when v_take < d.total_amount then 'บางส่วน' else '' end || ' - ' || d.number, 'amount', v_take,
        'before', d.total_amount - d.vat_amount, 'after', (d.total_amount - d.vat_amount) - (d.used - d.used_vat) - (v_take - v_vat))), -- value before VAT: on the paper / correct now
      v_take, v_vat, p_reason, case when v_take = d.total_amount then 'full' else 'partial' end, 'active', (now() at time zone 'Asia/Bangkok')::date,
      p_admin::text, d.tax_id, d.receipt_id, v_kind, (p_on + time '12:00') at time zone 'Asia/Bangkok')
    returning id into v_id;
    v_out := v_out || jsonb_build_object('amount', v_take, 'kind', v_kind, 'id', v_id, 'number', v_no);
    v_rest := v_rest - v_take;
  end loop;
  if v_rest > 0 then v_out := v_out || jsonb_build_object('amount', v_rest, 'kind', null, 'id', null, 'number', null); end if;
  return v_out;
end $$;

-- A refund entered by mistake. Only in the month its paper was issued: later it is already in the VAT return.
create or replace function billing_void_refund_paper(p_note uuid, p_reason text)
returns jsonb language plpgsql set search_path = public as $$
declare c credit_notes;
begin
  if p_note is null then return null; end if;
  select * into c from credit_notes where id = p_note for update;
  if c.status = 'void' then return null; end if;
  if to_char(c.issued_date, 'YYYYMM') <> to_char(now() at time zone 'Asia/Bangkok', 'YYYYMM') then
    raise exception 'BILL:เอกสารคืนเงิน % ออกไว้เดือนก่อน ยกเลิกไม่ได้แล้ว', c.credit_note_number;
  end if;
  update credit_notes set status = 'void', reason = concat_ws(' · ยกเลิก: ', reason, p_reason), updated_at = now() where id = c.id;
  return jsonb_build_object('kind', 'void', 'number', c.credit_note_number);
end $$;

-- p_close: nothing more is owed or done. Amount 0 + p_close = cancelled, money kept.
create or replace function billing_refund_bill(p_bill uuid, p_amount numeric, p_method text, p_on date, p_reason text, p_close boolean, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare b bills; v_docs jsonb := '[]'::jsonb; d jsonb;
begin
  select * into b from bills where id = p_bill for update;
  if not found then raise exception 'BILL:ไม่พบบิลนี้'; end if;
  if b.status <> 'issued' then raise exception 'BILL:บิลนี้ยังไม่ออกหรือยกเลิกแล้ว'; end if;
  if p_amount < 0 or p_amount > b.paid_amount - b.refunded_amount then raise exception 'BILL:ยอดคืนต้องไม่เกินยอดที่รับไว้'; end if;
  if p_amount = 0 and not p_close then raise exception 'BILL:ใส่ยอดที่คืน'; end if;
  if p_amount > 0 then
    v_docs := billing_refund_papers(b.id, null, null, p_amount, p_reason, p_on, p_admin);
    for d in select * from jsonb_array_elements(v_docs) loop
      insert into bill_payments (bill_id, kind, amount, method, paid_on, note, credit_note_id, recorded_by)
      values (b.id, 'refund', (d->>'amount')::numeric, p_method, p_on, p_reason, (d->>'id')::uuid, p_admin);
    end loop;
    insert into bill_history (bill_id, action, detail, actor_id)
    values (b.id, 'refund', jsonb_build_object('amount', p_amount, 'reason', p_reason, 'documents', v_docs), p_admin);
  end if;
  update bills set refunded_amount = refunded_amount + p_amount, revision = revision + 1, updated_by = p_admin, updated_at = now(),
    status = case when p_close then 'void' else status end, void_reason = case when p_close then p_reason else void_reason end
  where id = b.id;
  if p_close then insert into bill_history (bill_id, action, detail, actor_id) values (b.id, 'void', jsonb_build_object('reason', p_reason), p_admin); end if;
  return jsonb_build_object('documents', v_docs);
end $$;

-- Courses: the page drops the enrolment itself. A refund is a negative payment row, as before.
create or replace function billing_refund_enrollment(p_enrollment uuid, p_amount numeric, p_method text, p_on date, p_reason text, p_admin uuid)
returns jsonb language plpgsql set search_path = public as $$
declare e enrollments; v_docs jsonb; d jsonb; v_max numeric;
begin
  select * into e from enrollments where id = p_enrollment for update;
  if not found then raise exception 'BILL:ไม่พบการลงทะเบียนนี้'; end if;
  select coalesce(sum(amount), 0) into v_max from payment_transactions where enrollment_id = e.id;
  if not exists (select 1 from payment_transactions where enrollment_id = e.id) then v_max := e.paid_amount; end if;
  if p_amount <= 0 or p_amount > v_max then raise exception 'BILL:ยอดคืนต้องมากกว่า 0 และไม่เกินยอดที่รับไว้'; end if;
  -- paid before payments were recorded one by one: keep that money as a row, or the recount below would lose it
  if not exists (select 1 from payment_transactions where enrollment_id = e.id) then
    insert into payment_transactions (enrollment_id, amount, method, transaction_date, note, recorded_by)
    values (e.id, e.paid_amount, 'cash', coalesce(e.paid_date, e.enrolled_at), 'ยอดที่จ่ายไว้เดิม (ยกมาตอนคืนเงิน)', p_admin);
  end if;
  v_docs := billing_refund_papers(null, e.id, null, p_amount, p_reason, p_on, p_admin);
  for d in select * from jsonb_array_elements(v_docs) loop
    insert into payment_transactions (enrollment_id, amount, method, transaction_date, note, recorded_by, credit_note_id)
    values (e.id, -(d->>'amount')::numeric, p_method, (p_on + time '12:00') at time zone 'Asia/Bangkok', 'คืนเงิน: ' || p_reason, p_admin, (d->>'id')::uuid);
  end loop;
  perform billing_recount_enrollment(e.id);
  return jsonb_build_object('documents', v_docs);
end $$;

create or replace function billing_refund_trip(p_registration uuid, p_amount numeric, p_method text, p_on date, p_reason text, p_close boolean,
  p_admin uuid, p_admin_name text)
returns jsonb language plpgsql set search_path = public as $$
declare g vex.trip_registrations; m record; v_docs jsonb := '[]'::jsonb; d jsonb;
begin
  select * into g from vex.trip_registrations where id = p_registration for update;
  if not found then raise exception 'BILL:ไม่พบการลงทะเบียนทริปนี้'; end if;
  select * into m from vex.trip_money(g.id);
  if p_amount < 0 or p_amount > m.paid then raise exception 'BILL:ยอดคืนต้องไม่เกินยอดที่รับไว้'; end if;
  if p_amount = 0 and not p_close then raise exception 'BILL:ใส่ยอดที่คืน'; end if;
  if p_close and m.waiting > 0 then raise exception 'BILL:ครอบครัวนี้มีสลิปรอตรวจ ตรวจสลิปก่อน'; end if;
  if p_amount > 0 then
    v_docs := case when g.is_test then jsonb_build_array(jsonb_build_object('amount', p_amount, 'kind', null, 'id', null, 'number', null))
      else billing_refund_papers(null, null, g.id, p_amount, p_reason, p_on, p_admin) end;
    for d in select * from jsonb_array_elements(v_docs) loop
      insert into vex.trip_payments (registration_id, kind, amount, transferred_at, status, method, note, created_by_name, reviewed_by, reviewed_at, credit_note_id)
      values (g.id, 'refund', (d->>'amount')::numeric, p_on::text, 'confirmed', p_method, p_reason, p_admin_name, p_admin_name, now(), (d->>'id')::uuid);
    end loop;
  end if;
  if p_close then -- what we keep becomes the total: nothing owed either way
    update vex.trip_registrations set status = 'cancelled', total_amount = m.paid - p_amount, admin_note = concat_ws(' · ', admin_note, 'ยกเลิก: ' || p_reason),
      updated_by_name = 'แอดมิน ' || p_admin_name, updated_at = now() where id = g.id;
  end if;
  return jsonb_build_object('documents', v_docs);
end $$;

-- ── Cancelling a row: same functions, now also for refund rows ──────────────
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
      raise exception 'BILL:ใบกำกับใบนี้มีใบลดหนี้แล้ว ยกเลิกรายการคืนเงินก่อน';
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
      jsonb_build_array(jsonb_build_object('description', 'ยกเลิกการรับเงิน - ' || t.tax_invoice_number, 'amount', t.total_amount,
        'before', t.total_amount - t.vat_amount, 'after', 0)),
      t.total_amount, t.vat_amount, p_reason, 'full', 'active', (now() at time zone 'Asia/Bangkok')::date, p_admin::text, t.id, 'credit-note', now())
    returning id into v_id;
    return jsonb_build_object('kind', 'credit-note', 'id', v_id, 'number', v_no);
  elsif p_receipt is not null then
    if exists (select 1 from credit_notes where receipt_id = p_receipt and status <> 'void') then
      raise exception 'BILL:ใบเสร็จใบนี้มีใบบันทึกคืนเงินแล้ว ยกเลิกรายการคืนเงินก่อน';
    end if;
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
  if (select status from bills where id = p.bill_id) = 'void' then raise exception 'BILL:บิลนี้ยกเลิกแล้ว แก้รายการเงินไม่ได้'; end if;
  if p.kind = 'refund' then
    v_doc := billing_void_refund_paper(p.credit_note_id, p_reason);
    update bill_payments set status = 'cancelled', cancel_reason = p_reason, cancelled_at = now() where id = p.id;
    update bills set refunded_amount = refunded_amount - p.amount, revision = revision + 1, updated_at = now() where id = p.bill_id;
    insert into bill_history (bill_id, action, detail, actor_id)
    values (p.bill_id, 'refund_cancel', jsonb_build_object('amount', p.amount, 'reason', p_reason, 'document', v_doc), p_admin);
    return v_doc;
  end if;
  if (select refunded_amount > paid_amount - p.amount from bills where id = p.bill_id) then
    raise exception 'BILL:บิลนี้คืนเงินไปแล้ว ยกเลิกรายการคืนเงินก่อน';
  end if;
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
  v_doc := case when p.credit_note_id is not null then billing_void_refund_paper(p.credit_note_id, p_reason)
    else billing_cancel_document(p.tax_invoice_id, p.receipt_id, p_reason, p_admin) end;
  delete from payment_transactions where id = p.id;
  perform billing_recount_enrollment(p.enrollment_id);
  return v_doc;
end $$;

create or replace function billing_cancel_trip_payment(p_payment uuid, p_reason text, p_admin uuid, p_admin_name text)
returns jsonb language plpgsql set search_path = public as $$
declare s vex.trip_payments; v_reg uuid; v_doc jsonb;
begin
  select registration_id into v_reg from vex.trip_payments where id = p_payment;
  perform 1 from vex.trip_registrations where id = v_reg for update; -- same lock order as receiving
  select * into s from vex.trip_payments where id = p_payment for update;
  if not found then raise exception 'BILL:ไม่พบรายการรับเงินนี้'; end if;
  if s.status = 'rejected' then return null; end if;
  if s.kind = 'refund' then
    if (select status from vex.trip_registrations where id = v_reg) = 'cancelled' then raise exception 'BILL:ครอบครัวนี้ยกเลิกทริปแล้ว แก้รายการคืนเงินไม่ได้'; end if;
    v_doc := billing_void_refund_paper(s.credit_note_id, p_reason);
  elsif s.status = 'confirmed' then v_doc := billing_cancel_document(s.tax_invoice_id, s.receipt_id, p_reason, p_admin); end if;
  update vex.trip_payments set status = 'rejected', note = p_reason, reviewed_by = p_admin_name, reviewed_at = now() where id = s.id;
  return v_doc;
end $$;

-- ── Trip money: VAT on top counts as taxed too ──────────────────────────────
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
    v_taxed := co.is_vat_registered and t.vat_mode <> 'none';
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

-- server only
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'billing\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

commit;
