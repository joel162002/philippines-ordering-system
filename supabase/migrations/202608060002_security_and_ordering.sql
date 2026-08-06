create or replace function public.has_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = required_role
  );
$$;

create or replace function public.has_any_role(required_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = any(required_roles)
  );
$$;

create or replace function public.generate_order_number()
returns text
language plpgsql
as $$
declare
  candidate text;
begin
  loop
    candidate := 'BB-' || to_char(timezone('Asia/Manila', now()), 'YYYYMMDD') || '-' || lpad((floor(random() * 100000))::text, 5, '0');
    exit when not exists (select 1 from public.orders where order_number = candidate);
  end loop;
  return candidate;
end;
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_addons enable row level security;
alter table public.addon_options enable row level security;
alter table public.customers enable row level security;
alter table public.addresses enable row level security;
alter table public.delivery_areas enable row level security;
alter table public.discounts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_variants enable row level security;
alter table public.order_item_addons enable row level security;
alter table public.payments enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.deliveries enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.order_status_history enable row level security;
alter table public.system_settings enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles read self or staff" on public.profiles for select using (id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[]));
create policy "profiles update self" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "roles visible to super admins" on public.user_roles for select using (public.has_role('super_admin'));
create policy "roles managed by super admins" on public.user_roles for all using (public.has_role('super_admin')) with check (public.has_role('super_admin'));

create policy "public reads active categories" on public.categories for select using (is_active);
create policy "staff manages categories" on public.categories for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads active available products" on public.products for select using (is_available and not is_archived and stock_quantity > 0);
create policy "staff reads products" on public.products for select using (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff']::public.app_role[]));
create policy "admins manage products" on public.products for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads active product assets" on public.product_images for select using (exists (select 1 from public.products p where p.id = product_id and p.is_available and not p.is_archived));
create policy "admins manage product images" on public.product_images for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads available variants" on public.product_variants for select using (is_available and exists (select 1 from public.products p where p.id = product_id and p.is_available and not p.is_archived));
create policy "admins manage variants" on public.product_variants for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads addons" on public.product_addons for select using (exists (select 1 from public.products p where p.id = product_id and p.is_available and not p.is_archived));
create policy "admins manage addons" on public.product_addons for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads addon options" on public.addon_options for select using (is_available);
create policy "admins manage addon options" on public.addon_options for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads active delivery areas" on public.delivery_areas for select using (is_active);
create policy "admins manage delivery areas" on public.delivery_areas for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "public reads public settings" on public.system_settings for select using (is_public);
create policy "admins manage settings" on public.system_settings for all using (public.has_any_role(array['super_admin','manager']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "customers read own customer rows" on public.customers for select using (user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]));
create policy "customers insert own customer rows" on public.customers for insert with check (user_id is null or user_id = auth.uid());

create policy "customers read own addresses" on public.addresses for select using (exists (select 1 from public.customers c where c.id = customer_id and c.user_id = auth.uid()) or public.has_any_role(array['super_admin','manager','cashier','delivery_staff']::public.app_role[]));
create policy "customers manage own addresses" on public.addresses for all using (exists (select 1 from public.customers c where c.id = customer_id and c.user_id = auth.uid())) with check (exists (select 1 from public.customers c where c.id = customer_id and c.user_id = auth.uid()));

create policy "customers read own orders" on public.orders for select using (user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[]));
create policy "staff update orders" on public.orders for update using (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[]));

create policy "order item visibility follows order" on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier','kitchen_staff']::public.app_role[]))));
create policy "variant item visibility follows item" on public.order_item_variants for select using (exists (select 1 from public.order_items oi join public.orders o on o.id = oi.order_id where oi.id = order_item_id and (o.user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier','kitchen_staff']::public.app_role[]))));
create policy "addon item visibility follows item" on public.order_item_addons for select using (exists (select 1 from public.order_items oi join public.orders o on o.id = oi.order_id where oi.id = order_item_id and (o.user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier','kitchen_staff']::public.app_role[]))));

create policy "payment visibility follows order" on public.payments for select using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]))));
create policy "admins update payments" on public.payments for update using (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]));

create policy "payment proof visibility follows payment" on public.payment_proofs for select using (exists (select 1 from public.payments p join public.orders o on o.id = p.order_id where p.id = payment_id and (o.user_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]))));
create policy "admins review payment proofs" on public.payment_proofs for update using (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]));

create policy "delivery staff reads assigned deliveries" on public.deliveries for select using (assigned_staff_id = auth.uid() or public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]));
create policy "managers manage deliveries" on public.deliveries for all using (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[])) with check (public.has_any_role(array['super_admin','manager','cashier']::public.app_role[]));

create policy "staff reads inventory history" on public.inventory_transactions for select using (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff']::public.app_role[]));
create policy "admins adjust inventory" on public.inventory_transactions for insert with check (public.has_any_role(array['super_admin','manager']::public.app_role[]));

create policy "staff reads order status history" on public.order_status_history for select using (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[]));
create policy "staff inserts order status history" on public.order_status_history for insert with check (public.has_any_role(array['super_admin','manager','cashier','kitchen_staff','delivery_staff']::public.app_role[]));

create policy "super admins read audit logs" on public.audit_logs for select using (public.has_any_role(array['super_admin','manager']::public.app_role[]));
create policy "service inserts audit logs" on public.audit_logs for insert with check (true);

create or replace function public.track_guest_order(p_order_number text, p_mobile text)
returns table (
  order_number text,
  status public.order_status,
  order_type public.order_type,
  payment_status public.payment_status,
  total numeric,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select o.order_number, o.status, o.order_type, p.status, o.total, o.created_at
  from public.orders o
  left join public.payments p on p.order_id = o.id
  where o.order_number = p_order_number
    and o.mobile = p_mobile
  limit 1;
$$;

create or replace function public.create_order_secure(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_order_id uuid := gen_random_uuid();
  new_customer_id uuid;
  generated_number text := public.generate_order_number();
  item jsonb;
  product_row public.products%rowtype;
  qty integer;
  unit_price numeric(12,2);
  subtotal numeric(12,2) := 0;
  delivery_fee numeric(12,2) := 0;
  discount_total numeric(12,2) := 0;
  final_total numeric(12,2);
  payment_method public.payment_method := (payload->>'payment_method')::public.payment_method;
  order_type public.order_type := (payload->>'order_type')::public.order_type;
  initial_status public.order_status := 'Pending';
  initial_payment_status public.payment_status := 'unpaid';
begin
  if order_type = 'delivery' then
    select da.delivery_fee into delivery_fee
    from public.delivery_areas da
    where da.barangay = payload->>'barangay'
      and da.city = payload->>'city'
      and da.is_active
    limit 1;
    if delivery_fee is null then
      raise exception 'Delivery area is not available';
    end if;
  end if;

  insert into public.customers(full_name, mobile, email, user_id)
  values (payload->>'customer_name', payload->>'mobile', payload->>'email', auth.uid())
  returning id into new_customer_id;

  for item in select * from jsonb_array_elements(payload->'items')
  loop
    select * into product_row
    from public.products
    where id = (item->>'product_id')::uuid
    for update;

    qty := (item->>'quantity')::integer;

    if product_row.id is null or product_row.is_archived or not product_row.is_available then
      raise exception 'Product is unavailable';
    end if;
    if product_row.stock_quantity < qty then
      raise exception 'Insufficient stock for %', product_row.name;
    end if;

    unit_price := coalesce(product_row.promo_price, product_row.regular_price);
    subtotal := subtotal + (unit_price * qty);
  end loop;

  if subtotal >= 500 then
    discount_total := round(subtotal * 0.06, 2);
  end if;
  final_total := subtotal + delivery_fee - discount_total;

  if payment_method = 'gcash_manual' then
    initial_status := 'For Payment Verification';
    initial_payment_status := 'for_verification';
  elsif payment_method = 'gcash_online' then
    initial_status := 'Awaiting Payment';
    initial_payment_status := 'awaiting_gateway';
  end if;

  insert into public.orders(
    id, order_number, customer_id, user_id, order_type, status, customer_name, mobile, table_number,
    preferred_pickup_at, preferred_delivery_at, complete_delivery_address, barangay, city, landmark,
    customer_notes, delivery_instructions, subtotal, delivery_fee, discount_total, total
  )
  values (
    new_order_id, generated_number, new_customer_id, auth.uid(), order_type, initial_status,
    payload->>'customer_name', payload->>'mobile', payload->>'table_number',
    nullif(payload->>'preferred_pickup_at','')::timestamptz, nullif(payload->>'preferred_delivery_at','')::timestamptz,
    payload->>'complete_delivery_address', payload->>'barangay', payload->>'city', payload->>'landmark',
    payload->>'customer_notes', payload->>'delivery_instructions', subtotal, delivery_fee, discount_total, final_total
  );

  for item in select * from jsonb_array_elements(payload->'items')
  loop
    select * into product_row from public.products where id = (item->>'product_id')::uuid for update;
    qty := (item->>'quantity')::integer;
    unit_price := coalesce(product_row.promo_price, product_row.regular_price);

    insert into public.order_items(order_id, product_id, product_name_snapshot, unit_price_snapshot, quantity, line_total, special_instructions)
    values (new_order_id, product_row.id, product_row.name, unit_price, qty, unit_price * qty, item->>'special_instructions');

    if initial_status = 'Confirmed' then
      update public.products
      set stock_quantity = stock_quantity - qty
      where id = product_row.id and stock_quantity >= qty;
    end if;
  end loop;

  insert into public.payments(order_id, method, status, amount)
  values (new_order_id, payment_method, initial_payment_status, final_total);

  insert into public.order_status_history(order_id, to_status, reason)
  values (new_order_id, initial_status, 'Order created');

  return jsonb_build_object('order_id', new_order_id, 'order_number', generated_number, 'total', final_total, 'status', initial_status);
end;
$$;
