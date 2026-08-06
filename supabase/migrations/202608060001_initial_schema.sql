create extension if not exists "pgcrypto";

create type public.app_role as enum ('super_admin', 'manager', 'cashier', 'kitchen_staff', 'delivery_staff', 'customer');
create type public.order_type as enum ('dine_in', 'pickup', 'delivery');
create type public.payment_method as enum ('cash', 'gcash_online', 'gcash_manual');
create type public.payment_status as enum ('unpaid', 'awaiting_gateway', 'for_verification', 'paid', 'rejected', 'refunded');
create type public.order_status as enum (
  'Pending',
  'Awaiting Payment',
  'For Payment Verification',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Ready to Serve',
  'Out for Delivery',
  'Completed',
  'Cancelled',
  'Refunded'
);
create type public.inventory_transaction_type as enum ('order_confirmed', 'order_cancelled', 'manual_adjustment', 'refund_restore');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  mobile text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, role)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id),
  name text not null,
  slug text not null unique,
  description text not null,
  regular_price numeric(12,2) not null check (regular_price >= 0),
  promo_price numeric(12,2) check (promo_price is null or promo_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  is_available boolean not null default true,
  is_featured boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (promo_price is null or promo_price <= regular_price)
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  option_name text not null,
  price_delta numeric(12,2) not null default 0,
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_addons (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  max_selections integer not null default 1 check (max_selections > 0),
  required boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.addon_options (
  id uuid primary key default gen_random_uuid(),
  addon_id uuid not null references public.product_addons(id) on delete cascade,
  name text not null,
  price numeric(12,2) not null default 0 check (price >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  mobile text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade,
  label text,
  complete_address text not null,
  barangay text not null,
  city text not null,
  landmark text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_areas (
  id uuid primary key default gen_random_uuid(),
  barangay text not null,
  city text not null,
  delivery_fee numeric(12,2) not null check (delivery_fee >= 0),
  minimum_order_amount numeric(12,2) not null default 0 check (minimum_order_amount >= 0),
  max_distance_km numeric(8,2) check (max_distance_km is null or max_distance_km >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barangay, city)
);

create table public.discounts (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  amount numeric(12,2) not null default 0 check (amount >= 0),
  percent numeric(5,2) check (percent is null or (percent >= 0 and percent <= 100)),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  order_type public.order_type not null,
  status public.order_status not null default 'Pending',
  customer_name text not null,
  mobile text not null,
  table_number text,
  preferred_pickup_at timestamptz,
  preferred_delivery_at timestamptz,
  complete_delivery_address text,
  barangay text,
  city text,
  landmark text,
  customer_notes text,
  delivery_instructions text,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  total numeric(12,2) not null check (total >= 0),
  cancellation_reason text,
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((order_type = 'dine_in' and table_number is not null) or order_type <> 'dine_in'),
  check ((order_type = 'delivery' and complete_delivery_address is not null and barangay is not null and city is not null) or order_type <> 'delivery')
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  unit_price_snapshot numeric(12,2) not null check (unit_price_snapshot >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  special_instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_item_variants (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  variant_name_snapshot text not null,
  option_name_snapshot text not null,
  price_delta_snapshot numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  addon_option_id uuid references public.addon_options(id) on delete set null,
  addon_name_snapshot text not null,
  option_name_snapshot text not null,
  price_snapshot numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method public.payment_method not null,
  status public.payment_status not null default 'unpaid',
  amount numeric(12,2) not null check (amount >= 0),
  provider text,
  provider_reference text,
  checkout_url text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  storage_path text not null,
  submitted_by_name text not null,
  submitted_mobile text not null,
  status public.payment_status not null default 'for_verification',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  delivery_area_id uuid references public.delivery_areas(id) on delete set null,
  assigned_staff_id uuid references public.profiles(id) on delete set null,
  status text not null default 'unassigned',
  delivery_fee numeric(12,2) not null check (delivery_fee >= 0),
  assigned_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  order_id uuid references public.orders(id) on delete set null,
  transaction_type public.inventory_transaction_type not null,
  quantity_delta integer not null,
  stock_after integer not null check (stock_after >= 0),
  reason text not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid references public.profiles(id),
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.system_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  table_name text,
  row_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_products_category_active on public.products(category_id, is_available, is_archived);
create index idx_products_search on public.products using gin (to_tsvector('english', name || ' ' || description));
create index idx_orders_customer on public.orders(customer_id);
create index idx_orders_user on public.orders(user_id);
create index idx_orders_mobile_number on public.orders(order_number, mobile);
create index idx_orders_status_created on public.orders(status, created_at desc);
create index idx_payments_order_status on public.payments(order_id, status);
create index idx_inventory_product_created on public.inventory_transactions(product_id, created_at desc);
create index idx_audit_actor_created on public.audit_logs(actor_id, created_at desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles','user_roles','categories','products','product_images','product_variants','product_addons','addon_options',
    'customers','addresses','delivery_areas','discounts','orders','order_items','order_item_variants','order_item_addons',
    'payments','payment_proofs','deliveries','inventory_transactions','order_status_history','system_settings','audit_logs'
  ]
  loop
    execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name);
  end loop;
end;
$$;
