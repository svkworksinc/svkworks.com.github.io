-- SVK Works — Product stock counting (Admin → Product Stock)
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- Safe to re-run.
--
-- The Product Stock admin page already stores a status + quantity per product
-- in product_stock_overrides. For products listed in STOCK_COUNTED_PRODUCT_IDS
-- (netlify/functions/_pricing.js — currently SVK SpeedLink) the quantity is real:
--   * checkout refuses to sell more than the quantity left
--   * each paid order counts the quantity down, and an order cancelled from the
--     admin panel puts it back (adjust_product_stock below)
-- Other products' quantities stay display-only, as before.

-- 1. Table (already exists on the live database; created here only if missing).
create table if not exists product_stock_overrides (
  product_id     text primary key,
  status         text not null default 'available',
  stock_quantity integer,
  updated_at     timestamptz not null default now()
);

-- Admin check (same definition as netlify/supabase-used-parts-migration.sql).
create or replace function auth_is_admin()
returns boolean language sql security definer as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

-- Policies, only if the table has none yet (the live table already has its own).
alter table product_stock_overrides enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'product_stock_overrides') then
    create policy "Public can view product stock" on product_stock_overrides for select using (true);
    create policy "Admins manage product stock" on product_stock_overrides for all
      using (auth_is_admin()) with check (auth_is_admin());
  end if;
end $$;

-- 2. Atomic stock change, called by the checkout server functions only.
--    p_delta is negative for a sale, positive for a cancelled order.
--    Reaching 0 marks the product Out of Stock; going back above 0 from
--    Out of Stock marks it available again.
create or replace function adjust_product_stock(p_product_id text, p_delta integer)
returns integer language plpgsql security definer as $$
declare
  new_qty integer;
begin
  update product_stock_overrides
     set stock_quantity = greatest(stock_quantity + p_delta, 0),
         status = case
           when stock_quantity + p_delta <= 0 then 'out_of_stock'
           when status = 'out_of_stock' and stock_quantity + p_delta > 0 then 'available'
           else status
         end,
         updated_at = now()
   where product_id = p_product_id
     and stock_quantity is not null
  returning stock_quantity into new_qty;
  return new_qty; -- null when the product isn't stock-counted
end $$;

revoke all on function adjust_product_stock(text, integer) from public, anon, authenticated;
grant execute on function adjust_product_stock(text, integer) to service_role;

-- 3. SVK SpeedLink: 5 units in stock. Leaves an existing row alone, so
--    re-running this never resets a count you've changed since.
insert into product_stock_overrides (product_id, status, stock_quantity)
values ('svk-speedlink', 'available', 5)
on conflict (product_id) do nothing;
