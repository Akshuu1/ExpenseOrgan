-- Four people: Asha owns a household, Bala is a member, Chitra a viewer, Dev a stranger.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x.in'), ('00000000-0000-0000-0000-00000000000b', 'b@x.in'), ('00000000-0000-0000-0000-00000000000c', 'c@x.in'), ('00000000-0000-0000-0000-00000000000d', 'd@x.in');
create function be(who char) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || who, 'email', who || '@x.in')::text, false) $$;
create function check_that(label text, ok boolean) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %', label; end if; raise notice 'ok  %', label; end $$;
create function denied(label text, stmt text) returns void language plpgsql as $$
declare n int := 0; refused boolean := false;
begin
  begin execute stmt; get diagnostics n = row_count; exception when others then refused := true; end;
  perform public.check_that(label, refused or n = 0);
end $$;
set role authenticated;

select be('a');
insert into households (id, name) values ('10000000-0000-0000-0000-000000000000', 'Home');
insert into household_invites (household_id, email, role, token_hash) values
  ('10000000-0000-0000-0000-000000000000', 'b@x.in', 'member', encode(sha256('tok-b'), 'hex')), ('10000000-0000-0000-0000-000000000000', 'c@x.in', 'viewer', encode(sha256('tok-c'), 'hex'));
insert into transactions (id, type, title, transaction_date, grand_total) values ('20000000-0000-0000-0000-000000000001', 'expense', 'Private medicine', '2026-12-01', 50000);
insert into transactions (id, household_id, type, title, transaction_date, grand_total) values ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000000', 'purchase', 'Shared fridge', '2026-12-02', 2699000);
insert into transaction_items (transaction_id, line_number, description, item_type, quantity, unit_price, line_total) values ('20000000-0000-0000-0000-000000000001', 1, 'Tablets', 'consumable', 1, 50000, 50000), ('20000000-0000-0000-0000-000000000002', 1, 'Fridge', 'product', 1, 2699000, 2699000);
insert into documents (owner_id, filename, storage_path, mime, size_bytes, sha256) values (auth.uid(), 'med.pdf', auth.uid() || '/med', 'application/pdf', 10, 'x');
insert into storage.objects (bucket_id, name) values ('bills', auth.uid() || '/med');

select be('d');
select denied('a stranger cannot use someone else''s invitation', $$select accept_invite('tok-b')$$);
select denied('a stranger cannot add themselves to a household', $$insert into household_members values ('10000000-0000-0000-0000-000000000000', auth.uid(), 'admin')$$);
select check_that('a stranger sees nothing', (select count(*) from transactions) + (select count(*) from transaction_items) + (select count(*) from households) + (select count(*) from household_members) + (select count(*) from documents) + (select count(*) from storage.objects) = 0);
select denied('a stranger cannot upload into another folder', $$insert into storage.objects (bucket_id, name) values ('bills', '00000000-0000-0000-0000-00000000000a/evil')$$);
select denied('a stranger cannot add a record to the household', $$insert into transactions (household_id, type, title, transaction_date, grand_total) values ('10000000-0000-0000-0000-000000000000', 'expense', 'x', '2026-12-01', 1)$$);
select denied('nobody can create a record owned by someone else', $$insert into transactions (owner_id, type, title, transaction_date, grand_total) values ('00000000-0000-0000-0000-00000000000a', 'expense', 'x', '2026-12-01', 1)$$);

select be('b'); select accept_invite('tok-b');
select check_that('a member sees shared records only', (select array_agg(title) from transactions) = array['Shared fridge'] and (select array_agg(description) from transaction_items) = array['Fridge']);
select denied('an invitation works once', $$select accept_invite('tok-b')$$);
update transactions set notes = 'Bala paid' where title = 'Shared fridge';
select check_that('a member can edit a shared record', (select notes from transactions where title = 'Shared fridge') = 'Bala paid');
select denied('a member cannot take over a shared record', $$update transactions set owner_id = auth.uid() where title = 'Shared fridge'$$);
select denied('a member cannot unshare someone else''s record', $$update transactions set household_id = null where title = 'Shared fridge'$$);
select denied('a member cannot delete someone else''s record', $$delete from transactions where title = 'Shared fridge'$$);
select denied('a member cannot promote themselves', $$update household_members set role = 'admin' where user_id = auth.uid()$$);
select denied('a member cannot attach rows to a private record', $$insert into transaction_items (transaction_id, line_number, description, item_type, quantity, unit_price, line_total) values ('20000000-0000-0000-0000-000000000001', 2, 'x', 'other', 1, 1, 1)$$);

select be('c'); select accept_invite('tok-c');
select check_that('a viewer sees shared records', (select count(*) from transactions) = 1);
select denied('a viewer cannot edit', $$update transactions set notes = 'x'$$);
select denied('a viewer cannot edit items', $$update transaction_items set description = 'x'$$);
select denied('a viewer cannot add', $$insert into transactions (household_id, type, title, transaction_date, grand_total) values ('10000000-0000-0000-0000-000000000000', 'expense', 'x', '2026-12-01', 1)$$);

select be('a');
select denied('the owner role cannot be given away by an update', $$update household_members set role = 'viewer' where role = 'owner'$$);
delete from household_members where user_id = '00000000-0000-0000-0000-00000000000b';
select be('b');
select check_that('a removed member loses access at once', (select count(*) from transactions) = 0);

reset role;
delete from auth.users where email = 'a@x.in';
select check_that('deleting an account deletes its data', (select count(*) from transactions) + (select count(*) from documents) + (select count(*) from households) + (select count(*) from transaction_items) = 0);
