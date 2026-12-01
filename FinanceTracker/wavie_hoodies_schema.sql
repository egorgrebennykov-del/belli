-- Wavie Hoodie Store Schema for Nhost Postgres (with full custom design & RGB metadata)
-- Run in Nhost Dashboard -> Database -> SQL Editor

DROP TABLE IF EXISTS public.products CASCADE;

CREATE TABLE public.products (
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
  selected_size text NOT NULL DEFAULT 'M',
  objects_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  user_id uuid NULL,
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
