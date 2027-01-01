-- Data fix (owner, 1 Jan 2027: "จ่ายครบแล้ว"): 78 finished courses say "paid" but the amount entered is lower than the price.
-- Sets paid_amount = final_price. No payment rows are made up: nobody knows the dates. Old values stay in the backup table.
begin;
create table if not exists backup_enrollments_paid_20270101 as
  select id, paid_amount, final_price, now() backed_up_at from enrollments
  where status = 'completed' and payment_status = 'paid' and paid_amount < final_price;
alter table backup_enrollments_paid_20270101 enable row level security;
revoke all on backup_enrollments_paid_20270101 from anon, authenticated;
do $$ declare n integer; begin
  select count(*) into n from backup_enrollments_paid_20270101;
  if n <> 78 then raise exception 'expected 78 courses, found %', n; end if;
  update enrollments e set paid_amount = e.final_price, updated_at = now() from backup_enrollments_paid_20270101 b
  where e.id = b.id and e.status = 'completed' and e.payment_status = 'paid' and e.paid_amount < e.final_price;
end $$;
commit;
