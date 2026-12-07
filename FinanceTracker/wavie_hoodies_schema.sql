-- Wavie Persistent PostgreSQL Schema (Compatible with Nhost PostgreSQL & Render)
-- Non-destructive: uses CREATE TABLE IF NOT EXISTS so existing data is never dropped.
-- Note: wavie-api-server.mjs automatically runs this schema bootstrap on startup when DATABASE_URL is set.

CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY,
  title text NOT NULL,
  brand text NOT NULL DEFAULT 'Wavie Core',
  category text NOT NULL DEFAULT 'Graphic',
  price numeric(10, 2) NOT NULL CHECK (price > 0),
  rating numeric(3, 1) NOT NULL DEFAULT 5.0,
  stock integer NOT NULL DEFAULT 10 CHECK (stock >= 0),
  description text NOT NULL DEFAULT '',
  image text NOT NULL,
  artwork_image text NULL,
  image_base64 text NULL,
  artwork_base64 text NULL,
  featured boolean NOT NULL DEFAULT true,
  color_mode text NOT NULL DEFAULT 'solid',
  primary_hex text NOT NULL DEFAULT '#141418',
  primary_r integer NULL,
  primary_g integer NULL,
  primary_b integer NULL,
  secondary_hex text NULL,
  secondary_r integer NULL,
  secondary_g integer NULL,
  secondary_b integer NULL,
  gradient_angle integer NOT NULL DEFAULT 135,
  fabric_pattern text NOT NULL DEFAULT 'solid',
  print_side text NOT NULL DEFAULT 'front',
  artwork_x numeric(6, 2) NULL,
  artwork_y numeric(6, 2) NULL,
  artwork_scale numeric(6, 3) NULL,
  selected_size text NOT NULL DEFAULT 'ALL',
  available_sizes jsonb NOT NULL DEFAULT '["XS","S","M","L","XL","XXL"]'::jsonb,
  objects_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  creator_id text NULL,
  creator_username text NULL,
  creator_name text NULL,
  royalty_percent integer NOT NULL DEFAULT 10,
  is_community_design boolean NOT NULL DEFAULT true,
  sales_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_users (
  id text PRIMARY KEY,
  first_name text NOT NULL DEFAULT 'Member',
  last_name text NOT NULL DEFAULT '',
  username text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'user',
  roles jsonb NOT NULL DEFAULT '["User"]'::jsonb,
  balance numeric(12, 2) NOT NULL DEFAULT 0,
  total_earned numeric(12, 2) NOT NULL DEFAULT 0,
  designs_sold integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coupons (
  id text PRIMARY KEY,
  code text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT '',
  discount_percent numeric(5, 2) NULL,
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NULL,
  action jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id text PRIMARY KEY,
  user_id text NULL,
  customer_email text NOT NULL,
  customer_name text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total numeric(10, 2) NOT NULL CHECK (total >= 0),
  shipping_cost numeric(10, 2) NOT NULL DEFAULT 0,
  discount_amount numeric(10, 2) NOT NULL DEFAULT 0,
  coupon_id text NULL REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text NULL,
  gift_name text NULL,
  status text NOT NULL DEFAULT 'Pending',
  payment_status text NOT NULL DEFAULT 'Unpaid',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.royalties (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  hoodie_id text NOT NULL,
  hoodie_title text NOT NULL,
  buyer_name text NOT NULL,
  creator_id text NOT NULL,
  creator_username text NOT NULL,
  creator_email text NOT NULL DEFAULT '',
  quantity integer NOT NULL DEFAULT 1,
  sale_amount numeric(10, 2) NOT NULL DEFAULT 0,
  royalty_percent integer NOT NULL DEFAULT 10,
  earned_amount numeric(10, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pricing_config (
  id text PRIMARY KEY,
  config jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_creator_id ON public.products (creator_id);
CREATE INDEX IF NOT EXISTS idx_products_community_created ON public.products (is_community_design, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders (user_id);
CREATE INDEX IF NOT EXISTS idx_royalties_creator_id ON public.royalties (creator_id);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS idempotency_key text NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
  ON public.orders (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_royalties_order_hoodie
  ON public.royalties (order_id, hoodie_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_products_royalty_percent'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_royalty_percent
      CHECK (royalty_percent IN (0, 10)) NOT VALID;
  END IF;
END $$;
