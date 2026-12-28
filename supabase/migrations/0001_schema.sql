-- Cloud schema for accounts, sync and shared households. NOT used by the app yet.
-- Rule of the whole file: a row with household_id = null is private to its owner.
-- Nothing becomes visible to a household unless someone puts it there.
-- Money is bigint paise, never float or numeric rupees.

create schema if not exists private; -- helper functions the public API cannot call by name

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  currency char(3) not null default 'INR',
  created_at timestamptz not null default now()
);

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create type household_role as enum ('owner', 'admin', 'member', 'viewer');
create table household_members (
  household_id uuid not null references households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role household_role not null,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create unique index one_owner on household_members (household_id) where role = 'owner';

-- Invitations store only a hash, so a database leak does not leak working invite links.
create table household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  email text not null,
  role household_role not null check (role <> 'owner'),
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);

-- security definer: these look past RLS, otherwise the members policy would call itself forever.
create function private.can_see(h uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid()) $$;
create function private.can_edit(h uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid() and role <> 'viewer') $$;
create function private.can_manage(h uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid() and role in ('owner', 'admin')) $$;

create function private.add_owner() returns trigger language plpgsql security definer set search_path = '' as
$$ begin insert into public.household_members values (new.id, new.owner_id, 'owner'); return new; end $$;
create trigger households_owner after insert on households for each row execute function private.add_owner();

create function accept_invite(token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.household_invites;
begin
  select * into i from public.household_invites
  where token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') and accepted_at is null and expires_at > now()
    and lower(email) = lower(auth.jwt() ->> 'email')
  for update;
  if i.id is null then raise exception 'This invitation is not valid'; end if;
  insert into public.household_members values (i.household_id, auth.uid(), i.role) on conflict do nothing;
  update public.household_invites set accepted_at = now() where id = i.id;
  return i.household_id;
end $$;
revoke execute on function accept_invite from public;
grant execute on function accept_invite to authenticated;

create table categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users on delete cascade, -- null = standard category
  household_id uuid references households on delete cascade,
  parent_id uuid references categories on delete set null,
  name text not null
);
-- Merchants belong to a user. One global list would show everyone where everyone shops.
create table merchants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  household_id uuid references households on delete cascade,
  name text not null, gstin text, address text, phone text
);
create table documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  household_id uuid references households on delete set null,
  filename text not null, storage_path text not null unique, mime text not null,
  size_bytes bigint not null check (size_bytes between 1 and 15728640),
  sha256 text not null,
  status text not null default 'review' check (status in ('review', 'saved')),
  uploaded_at timestamptz not null default now()
);
create table document_extractions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents on delete cascade,
  engine text not null, extracted_text text, extracted_data jsonb not null, certainty jsonb not null,
  created_at timestamptz not null default now()
);
create table recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  household_id uuid references households on delete set null,
  merchant_id uuid references merchants on delete set null,
  category_id uuid references categories on delete set null,
  title text not null, expected_amount bigint not null check (expected_amount > 0), currency char(3) not null default 'INR',
  frequency text not null check (frequency in ('weekly', 'monthly', 'quarterly', 'halfyearly', 'yearly', 'custom')),
  custom_days int check (custom_days > 0), start_date date not null, next_due_date date not null,
  reminder_days int not null default 3 check (reminder_days >= 0), active boolean not null default true,
  check (frequency <> 'custom' or custom_days is not null)
);
create table transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  household_id uuid references households on delete set null,
  merchant_id uuid references merchants on delete set null,
  category_id uuid references categories on delete set null,
  recurring_id uuid references recurring_expenses on delete set null,
  refund_of uuid references transactions on delete set null,
  type text not null check (type in ('purchase', 'expense', 'refund', 'credit')),
  title text not null, transaction_date date not null, currency char(3) not null default 'INR',
  invoice_no text, due_date date, billing_period text,
  subtotal bigint not null default 0, discount_total bigint not null default 0, tax_total bigint not null default 0,
  additional_charges bigint not null default 0, round_off bigint not null default 0,
  grand_total bigint not null check (grand_total > 0), amount_paid bigint not null default 0 check (amount_paid >= 0),
  payment_status text not null default 'paid' check (payment_status in ('paid', 'partial', 'unpaid')),
  payment_method text, notes text, created_at timestamptz not null default now()
);
create table transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions on delete cascade,
  line_number int not null, description text not null,
  item_type text not null check (item_type in ('product', 'consumable', 'food', 'service', 'fee', 'utility', 'other')),
  category_id uuid references categories on delete set null,
  quantity numeric(12, 3) not null check (quantity > 0), unit text,
  unit_price bigint not null, discount_amount bigint not null default 0, tax_amount bigint not null default 0, line_total bigint not null
);
create table owned_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  household_id uuid references households on delete set null,
  transaction_id uuid references transactions on delete set null,
  transaction_item_id uuid references transaction_items on delete set null, -- several products may share one row
  category_id uuid references categories on delete set null,
  name text not null, brand text, model text, serial_number text, purchase_date date, purchase_price bigint, seller text,
  status text not null default 'owned' check (status in ('owned', 'sold', 'disposed')), notes text,
  created_at timestamptz not null default now()
);
create table warranties (
  id uuid primary key default gen_random_uuid(),
  owned_product_id uuid not null references owned_products on delete cascade,
  provider text, type text not null, start_date date not null, end_date date not null, coverage text, exclusions text,
  verified boolean not null default false, remind_days int[] not null default '{30,7,0}', check (end_date >= start_date)
);
create table warranty_claims (
  id uuid primary key default gen_random_uuid(),
  warranty_id uuid not null references warranties on delete cascade,
  reference text, claim_date date not null, description text,
  status text not null check (status in ('pending', 'resolved', 'rejected')), resolved_on date
);
-- No cost column: the cost is the linked transaction, so it can never be counted twice.
create table repairs (
  id uuid primary key default gen_random_uuid(),
  owned_product_id uuid not null references owned_products on delete cascade,
  transaction_id uuid unique references transactions on delete set null,
  repair_date date not null, provider text, problem text, work_done text, parts_replaced text
);
create table maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  owned_product_id uuid not null references owned_products on delete cascade,
  title text not null, every_months int not null default 0 check (every_months >= 0), next_due_date date, remind_days int not null default 7
);
create table maintenance_records (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references maintenance_plans on delete cascade,
  transaction_id uuid references transactions on delete set null, done_on date not null, note text
);
-- One file can support a bill, a product (manual, photo) or a warranty (certificate).
create table document_links (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents on delete cascade,
  transaction_id uuid references transactions on delete cascade,
  owned_product_id uuid references owned_products on delete cascade,
  warranty_id uuid references warranties on delete cascade,
  check (num_nonnulls(transaction_id, owned_product_id, warranty_id) = 1)
);

create index on transactions (owner_id, transaction_date desc);
create index on transactions (household_id, transaction_date desc) where household_id is not null;
create index on transaction_items (transaction_id);
create index on owned_products (owner_id);
create index on warranties (owned_product_id);
create index on repairs (owned_product_id);
create index on documents (owner_id, sha256);
create index on document_links (document_id);

-- ---------- Row Level Security ----------
-- Tables with their own owner: the owner has full control; household members get what their role allows.
do $$ declare t text; begin
  foreach t in array array['merchants', 'documents', 'recurring_expenses', 'transactions', 'owned_products'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy see on %I for select to authenticated using (owner_id = auth.uid() or private.can_see(household_id))', t);
    execute format('create policy add on %I for insert to authenticated with check (owner_id = auth.uid() and (household_id is null or private.can_edit(household_id)))', t);
    -- Editors may change a shared row but not take it over or move it out: see the trigger below.
    execute format('create policy edit on %I for update to authenticated using (owner_id = auth.uid() or private.can_edit(household_id)) with check (household_id is null or private.can_edit(household_id))', t);
    execute format('create policy remove on %I for delete to authenticated using (owner_id = auth.uid() or private.can_manage(household_id))', t);
  end loop;
end $$;

create function private.guard_owner() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then raise exception 'The owner of a record cannot be changed'; end if;
  if new.household_id is distinct from old.household_id and auth.uid() is not null and old.owner_id <> auth.uid() then
    raise exception 'Only the owner can share or unshare a record';
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['merchants', 'documents', 'recurring_expenses', 'transactions', 'owned_products'] loop
    execute format('create trigger guard before update on %I for each row execute function private.guard_owner()', t);
  end loop;
end $$;

-- Child tables: visible or editable exactly when their parent is.
create function private.edits(tbl text, row_id uuid) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare o uuid; h uuid;
begin
  if tbl not in ('transactions', 'owned_products', 'documents') then return false; end if;
  execute format('select owner_id, household_id from public.%I where id = $1', tbl) into o, h using row_id;
  return coalesce(o = auth.uid(), false) or private.can_edit(h);
end $$;
do $$ declare c text[]; begin
  foreach c slice 1 in array array[
    ['transaction_items', 'transaction_id', 'transactions'], ['document_extractions', 'document_id', 'documents'], ['document_links', 'document_id', 'documents'],
    ['warranties', 'owned_product_id', 'owned_products'], ['repairs', 'owned_product_id', 'owned_products'], ['maintenance_plans', 'owned_product_id', 'owned_products']] loop
    execute format('alter table %I enable row level security', c[1]);
    -- The inner select runs under the parent's own policy, so it cannot reveal more than the parent.
    execute format('create policy see on %I for select to authenticated using (exists (select 1 from %I p where p.id = %I))', c[1], c[3], c[2]);
    execute format('create policy write on %I for all to authenticated using (private.edits(%L, %I)) with check (private.edits(%L, %I))', c[1], c[3], c[2], c[3], c[2]);
  end loop;
end $$;
alter table warranty_claims enable row level security;
create policy see on warranty_claims for select to authenticated using (exists (select 1 from warranties w where w.id = warranty_id));
create policy write on warranty_claims for all to authenticated
  using (exists (select 1 from warranties w where w.id = warranty_id and private.edits('owned_products', w.owned_product_id)))
  with check (exists (select 1 from warranties w where w.id = warranty_id and private.edits('owned_products', w.owned_product_id)));
alter table maintenance_records enable row level security;
create policy see on maintenance_records for select to authenticated using (exists (select 1 from maintenance_plans m where m.id = plan_id));
create policy write on maintenance_records for all to authenticated
  using (exists (select 1 from maintenance_plans m where m.id = plan_id and private.edits('owned_products', m.owned_product_id)))
  with check (exists (select 1 from maintenance_plans m where m.id = plan_id and private.edits('owned_products', m.owned_product_id)));

alter table profiles enable row level security;
create policy own on profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
alter table categories enable row level security;
create policy see on categories for select to authenticated using (owner_id is null and household_id is null or owner_id = auth.uid() or private.can_see(household_id));
create policy write on categories for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and (household_id is null or private.can_edit(household_id)));

alter table households enable row level security;
create policy see on households for select to authenticated using (owner_id = auth.uid() or private.can_see(id));
create policy add on households for insert to authenticated with check (owner_id = auth.uid());
create policy edit on households for update to authenticated using (private.can_manage(id)) with check (private.can_manage(id));
create policy remove on households for delete to authenticated using (owner_id = auth.uid());
revoke update on households from authenticated;
grant update (name) on households to authenticated;

alter table household_members enable row level security;
create policy see on household_members for select to authenticated using (private.can_see(household_id));
-- Joining is only possible through accept_invite(). The owner row cannot be changed or removed here.
create policy edit on household_members for update to authenticated using (private.can_manage(household_id) and role <> 'owner') with check (private.can_manage(household_id) and role <> 'owner');
create policy remove on household_members for delete to authenticated using (role <> 'owner' and (user_id = auth.uid() or private.can_manage(household_id)));
revoke update on household_members from authenticated;
grant update (role) on household_members to authenticated;

alter table household_invites enable row level security;
create policy manage on household_invites for all to authenticated using (private.can_manage(household_id)) with check (private.can_manage(household_id));

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.can_see, private.can_edit, private.can_manage, private.edits to authenticated;

-- ---------- Private file storage ----------
-- Files are stored as <user id>/<document id>. Read them with short-lived signed URLs only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bills', 'bills', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);
create policy "upload to own folder" on storage.objects for insert to authenticated with check (bucket_id = 'bills' and split_part(name, '/', 1) = auth.uid()::text);
create policy "read what you can see" on storage.objects for select to authenticated using (bucket_id = 'bills' and (split_part(name, '/', 1) = auth.uid()::text or exists (select 1 from public.documents d where d.storage_path = name)));
create policy "delete own files" on storage.objects for delete to authenticated using (bucket_id = 'bills' and split_part(name, '/', 1) = auth.uid()::text);
