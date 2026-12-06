-- Wavie Hoodie Store Schema for Nhost Postgres (Non-Destructive Migration)
-- Run in Nhost Dashboard -> Database -> SQL Editor
-- Then in Hasura Console -> Data -> Track tables (products, orders, coupons) and set role permissions:
--   - public: SELECT on products (where is_community_design = true)
--   - user: SELECT/INSERT on products, UPDATE/DELETE on products where creator_id = X-Hasura-User-Id;
--           INSERT/SELECT on orders where user_id = X-Hasura-User-Id; SELECT on coupons (where active = true).

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  brand text NOT NULL DEFAULT 'Wavie Core',
  category text NOT NULL,
  price numeric(10, 2) NOT NULL CHECK (price > 0),
  rating numeric(3, 1) NOT NULL DEFAULT 4.9,
  stock integer NOT NULL DEFAULT 12 CHECK (stock >= 0),
  description text NOT NULL,
  image text NOT NULL,
  artwork_image text NULL,
  featured boolean NOT NULL DEFAULT false,
  color_mode text NOT NULL DEFAULT 'solid',
  primary_hex text NOT NULL DEFAULT '#141418',
  primary_r integer NOT NULL DEFAULT 20,
  primary_g integer NOT NULL DEFAULT 20,
  primary_b integer NOT NULL DEFAULT 24,
  secondary_hex text NULL,
  secondary_r integer NULL,
  secondary_g integer NULL,
  secondary_b integer NULL,
  gradient_angle integer NOT NULL DEFAULT 135,
  fabric_pattern text NOT NULL DEFAULT 'solid',
  print_side text NOT NULL DEFAULT 'front',
  artwork_x integer NOT NULL DEFAULT 50,
  artwork_y integer NOT NULL DEFAULT 46,
  artwork_scale numeric(4, 2) NOT NULL DEFAULT 0.78,
  selected_size text NOT NULL DEFAULT 'ALL',
  available_sizes text[] NOT NULL DEFAULT ARRAY['XS','S','M','L','XL','XXL'],
  objects_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  creator_id uuid NULL,
  creator_username text NULL,
  creator_name text NULL,
  royalty_percent integer NOT NULL DEFAULT 10 CHECK (royalty_percent = 0 OR royalty_percent = 10),
  is_community_design boolean NOT NULL DEFAULT true,
  sales_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NULL,
  action jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL,
  customer_email text NOT NULL,
  customer_name text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total numeric(10, 2) NOT NULL CHECK (total >= 0),
  shipping_cost numeric(10, 2) NOT NULL DEFAULT 0,
  discount_amount numeric(10, 2) NOT NULL DEFAULT 0,
  coupon_id uuid NULL REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code text NULL,
  gift_name text NULL,
  status text NOT NULL DEFAULT 'Pending',
  payment_status text NOT NULL DEFAULT 'Unpaid',
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.products (
  title, brand, category, price, rating, stock, description, image, featured,
  color_mode, primary_hex, primary_r, primary_g, primary_b
)
VALUES
  (
    'Wavie Cloud Fleece Hoodie',
    'Wavie Core',
    'Oversized',
    98.00,
    4.9,
    18,
    '480gsm brushed cotton-fleece oversized hoodie in warm cream with lavender drawcords and dropped shoulders.',
    'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80',
    true,
    'solid', '#F7F5F0', 247, 245, 240
  ),
  (
    'Midnight Obsidian Box Hoodie',
    'Wavie Core',
    'Heavyweight',
    112.00,
    5.0,
    12,
    'Ultra-heavy 520gsm French terry boxy hoodie in deep obsidian black with double-lined structured hood.',
    'https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=800&q=80',
    true,
    'solid', '#141418', 20, 20, 24
  ),
  (
    'Electric Lavender Zip Hoodie',
    'Wavie Studio',
    'Zip-Up',
    105.00,
    4.8,
    15,
    'Two-way metallic zipper hoodie in washed violet-lavender with ribbed cuffs and kangaroo pockets.',
    'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=800&q=80',
    true,
    'solid', '#8B72FF', 139, 114, 255
  ),
  (
    'Starlight Graphic Pullover',
    'Wavie Drop 04',
    'Graphic',
    118.00,
    4.9,
    9,
    'Limited puff-print starlight emblem on vintage-washed charcoal fleece with relaxed streetwear drape.',
    'https://images.unsplash.com/photo-1509942774463-acf339cf87d5?auto=format&fit=crop&w=800&q=80',
    true,
    'solid', '#3B3D45', 59, 61, 69
  ),
  (
    'Heather Ash Cropped Hoodie',
    'Wavie Studio',
    'Cropped',
    84.00,
    4.7,
    20,
    'Raw-hem cropped silhouette in soft heather grey fleece, designed for effortless layering.',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=800&q=80',
    false,
    'solid', '#9EA1A8', 158, 161, 168
  ),
  (
    'Oatmeal Heavyweight Crew-Hood',
    'Wavie Core',
    'Heavyweight',
    108.00,
    4.8,
    16,
    '500gsm organic cotton fleece in warm oatmeal cream with zero-drawcord minimalist hood.',
    'https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?auto=format&fit=crop&w=800&q=80',
    false,
    'solid', '#E6DFD3', 230, 223, 211
  );
