-- SVK Works — "Invoices" migration (invoice tool: invoice.html)
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- Saved invoices (harness invoices from invoice.html and product/order
-- invoices from product-invoice.html) used to live only in one browser's
-- localStorage; this table stores them in the database so they're backed up
-- and shared across devices.
-- Admin-only: customers and logged-out visitors can't read or write it.
-- Safe to re-run.

-- Admin check (same definition as netlify/supabase-used-parts-migration.sql).
create or replace function auth_is_admin()
returns boolean language sql security definer as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

-- 1. Table — one row per invoice number. `data` is the full invoice exactly as
--    the invoice tool saves it; the other columns are copies for the list view.
create table if not exists invoices (
  number       text primary key,
  data         jsonb not null,
  customer     text,
  vehicle      text,
  kind         text not null default 'harness' check (kind in ('harness', 'product')),
  status       text not null default 'draft',   -- harness: draft/sent/paid/overdue; product: pending/paid/shipped/...
  total        numeric(12,2) not null default 0,
  invoice_date date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid()
);

create index if not exists invoices_kind_updated_idx on invoices(kind, updated_at desc);

-- Keep created_at on updates (upserts send the full row).
create or replace function invoices_keep_created_at()
returns trigger language plpgsql as $$
begin
  new.created_at := old.created_at;
  return new;
end $$;

drop trigger if exists invoices_keep_created_at on invoices;
create trigger invoices_keep_created_at
  before update on invoices
  for each row execute function invoices_keep_created_at();

-- 2. Row Level Security — admins only.
alter table invoices enable row level security;

drop policy if exists "Admins manage invoices" on invoices;
create policy "Admins manage invoices"
  on invoices for all
  using (auth_is_admin())
  with check (auth_is_admin());
