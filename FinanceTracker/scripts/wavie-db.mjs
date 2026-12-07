import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

import { buildVerifiedOrderCalculation, OrderValidationError } from './wavie-orders.mjs';

const { Pool } = pg;

let pool = null;
let initialized = false;

export function hasDatabaseUrl() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function isPostgresActive() {
  return Boolean(pool && initialized);
}

function createPool() {
  const connStr = process.env.DATABASE_URL.trim();
  const isLocal = /localhost|127\.0\.0\.1/i.test(connStr);
  return new Pool({
    connectionString: connStr,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
}

function rowToProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    brand: row.brand,
    category: row.category,
    price: Number(row.price),
    rating: Number(row.rating),
    stock: Number(row.stock),
    description: row.description,
    image: row.image,
    artwork_image: row.artwork_image ?? null,
    featured: Boolean(row.featured),
    color_mode: row.color_mode,
    primary_hex: row.primary_hex,
    primary_r: row.primary_r != null ? Number(row.primary_r) : undefined,
    primary_g: row.primary_g != null ? Number(row.primary_g) : undefined,
    primary_b: row.primary_b != null ? Number(row.primary_b) : undefined,
    secondary_hex: row.secondary_hex ?? null,
    secondary_r: row.secondary_r != null ? Number(row.secondary_r) : null,
    secondary_g: row.secondary_g != null ? Number(row.secondary_g) : null,
    secondary_b: row.secondary_b != null ? Number(row.secondary_b) : null,
    gradient_angle: row.gradient_angle != null ? Number(row.gradient_angle) : 135,
    fabric_pattern: row.fabric_pattern || 'solid',
    print_side: row.print_side || 'front',
    artwork_x: row.artwork_x != null ? Number(row.artwork_x) : 50,
    artwork_y: row.artwork_y != null ? Number(row.artwork_y) : 46,
    artwork_scale: row.artwork_scale != null ? Number(row.artwork_scale) : 0.78,
    selected_size: row.selected_size || 'ALL',
    available_sizes: Array.isArray(row.available_sizes)
      ? row.available_sizes
      : ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    objects_json: Array.isArray(row.objects_json) ? row.objects_json : [],
    creator_id: row.creator_id ?? null,
    creator_username: row.creator_username ?? 'community',
    creator_name: row.creator_name ?? 'Wavie Creator',
    royalty_percent: Number(row.royalty_percent) || 0,
    is_community_design: row.is_community_design !== false,
    sales_count: Number(row.sales_count) || 0,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    ...(row.updated_at
      ? { updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at) }
      : {}),
  };
}

function rowToUser(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    email: row.email,
    status: row.status,
    roles: Array.isArray(row.roles) ? row.roles : ['User'],
    balance: Number(row.balance) || 0,
    totalEarned: Number(row.total_earned) || 0,
    designsSold: Number(row.designs_sold) || 0,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function rowToCoupon(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    discountPercent: row.discount_percent != null ? Number(row.discount_percent) : undefined,
    active: Boolean(row.active),
    startsAt: row.starts_at instanceof Date ? row.starts_at.toISOString() : row.starts_at,
    endsAt: row.ends_at instanceof Date ? row.ends_at.toISOString() : row.ends_at ?? null,
    action: row.action || {},
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function rowToOrder(row) {
  return {
    id: row.id,
    customerEmail: row.customer_email,
    customerName: row.customer_name,
    items: Array.isArray(row.items) ? row.items : [],
    total: Number(row.total) || 0,
    shippingCost: Number(row.shipping_cost) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    couponCode: row.coupon_code ?? null,
    giftName: row.gift_name ?? null,
    status: row.status || 'Pending',
    paymentStatus: row.payment_status || 'Unpaid',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function rowToRoyalty(row) {
  return {
    id: row.id,
    orderId: row.order_id,
    hoodieId: row.hoodie_id,
    hoodieTitle: row.hoodie_title,
    buyerName: row.buyer_name,
    creatorId: row.creator_id,
    creatorUsername: row.creator_username,
    creatorEmail: row.creator_email || '',
    quantity: Number(row.quantity) || 1,
    saleAmount: Number(row.sale_amount) || 0,
    royaltyPercent: Number(row.royalty_percent) || 10,
    earnedAmount: Number(row.earned_amount) || 0,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export async function initDb({ defaultUsers, defaultCoupons, defaultPricing, storageRoot }) {
  if (!hasDatabaseUrl()) {
    return false;
  }

  pool = createPool();
  await pool.query('SELECT 1');

  // Non-destructive schema creation (preserves existing data)
  await pool.query(`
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
  `);

  // Seed default users ONLY if table is empty
  const userCount = Number((await pool.query('SELECT COUNT(*)::int AS c FROM public.app_users')).rows[0].c);
  if (userCount === 0 && Array.isArray(defaultUsers)) {
    for (const u of defaultUsers) {
      await pool.query(
        `INSERT INTO public.app_users
          (id, first_name, last_name, username, email, status, roles, balance, total_earned, designs_sold, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.firstName,
          u.lastName,
          u.username,
          u.email,
          u.status,
          JSON.stringify(u.roles || ['User']),
          u.balance || 0,
          u.totalEarned || 0,
          u.designsSold || 0,
          u.createdAt || new Date().toISOString(),
        ]
      );
    }
  }

  // Seed default coupons ONLY if table is empty
  const couponCount = Number((await pool.query('SELECT COUNT(*)::int AS c FROM public.coupons')).rows[0].c);
  if (couponCount === 0 && Array.isArray(defaultCoupons)) {
    for (const c of defaultCoupons) {
      await pool.query(
        `INSERT INTO public.coupons
          (id, code, name, discount_percent, active, starts_at, ends_at, action, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
         ON CONFLICT (id) DO NOTHING`,
        [
          c.id,
          c.code,
          c.name || '',
          c.discountPercent ?? null,
          c.active !== false,
          c.startsAt || new Date().toISOString(),
          c.endsAt ?? null,
          JSON.stringify(c.action || {}),
          c.createdAt || new Date().toISOString(),
        ]
      );
    }
  }

  // Seed default pricing config ONLY if absent
  await pool.query(
    `INSERT INTO public.pricing_config (id, config)
     VALUES ('default', $1::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(defaultPricing)]
  );

  // Non-destructive one-time migration of any existing local hoodie metadata.json into Postgres
  if (storageRoot && fs.existsSync(storageRoot)) {
    const entries = fs.readdirSync(storageRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(storageRoot, entry.name);
      const metaPath = path.join(dir, 'metadata.json');
      if (!fs.existsSync(metaPath)) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        const pngPath = path.join(dir, 'hoodie.png');
        const artPath = path.join(dir, 'artwork.png');
        const hoodieB64 = fs.existsSync(pngPath) ? fs.readFileSync(pngPath).toString('base64') : null;
        const artB64 = fs.existsSync(artPath) ? fs.readFileSync(artPath).toString('base64') : null;
        await dbCreateProduct(meta, hoodieB64, artB64, true);
      } catch {
        // skip unreadable local entry
      }
    }
  }

  initialized = true;
  console.log('[Wavie DB] Connected to persistent PostgreSQL database.');
  return true;
}

// --- PRODUCTS ---
export async function dbListProducts() {
  const { rows } = await pool.query(
    `SELECT id, title, brand, category, price, rating, stock, description, image, artwork_image,
            featured, color_mode, primary_hex, primary_r, primary_g, primary_b,
            secondary_hex, secondary_r, secondary_g, secondary_b, gradient_angle,
            fabric_pattern, print_side, artwork_x, artwork_y, artwork_scale,
            selected_size, available_sizes, objects_json, creator_id, creator_username,
            creator_name, royalty_percent, is_community_design, sales_count, created_at, updated_at
     FROM public.products
     ORDER BY created_at DESC`
  );
  return rows.map(rowToProduct);
}

export async function dbGetProductById(id) {
  const { rows } = await pool.query(
    `SELECT id, title, brand, category, price, rating, stock, description, image, artwork_image,
            featured, color_mode, primary_hex, primary_r, primary_g, primary_b,
            secondary_hex, secondary_r, secondary_g, secondary_b, gradient_angle,
            fabric_pattern, print_side, artwork_x, artwork_y, artwork_scale,
            selected_size, available_sizes, objects_json, creator_id, creator_username,
            creator_name, royalty_percent, is_community_design, sales_count, created_at, updated_at
     FROM public.products
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return rows[0] ? rowToProduct(rows[0]) : null;
}

export async function dbGetProductAsset(id, kind) {
  const col = kind === 'artwork' ? 'artwork_base64' : 'image_base64';
  const { rows } = await pool.query(`SELECT ${col} AS b64 FROM public.products WHERE id = $1 LIMIT 1`, [id]);
  const b64 = rows[0]?.b64;
  if (!b64) return null;
  return Buffer.from(b64, 'base64');
}

export async function dbCreateProduct(record, hoodieBase64 = null, artworkBase64 = null, ignoreConflict = false) {
  const conflictClause = ignoreConflict ? 'ON CONFLICT (id) DO NOTHING' : '';
  await pool.query(
    `INSERT INTO public.products (
      id, title, brand, category, price, rating, stock, description, image, artwork_image,
      image_base64, artwork_base64, featured, color_mode, primary_hex, primary_r, primary_g, primary_b,
      secondary_hex, secondary_r, secondary_g, secondary_b, gradient_angle, fabric_pattern, print_side,
      artwork_x, artwork_y, artwork_scale, selected_size, available_sizes, objects_json,
      creator_id, creator_username, creator_name, royalty_percent, is_community_design, sales_count, created_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
      $11,$12,$13,$14,$15,$16,$17,$18,
      $19,$20,$21,$22,$23,$24,$25,
      $26,$27,$28,$29,$30::jsonb,$31::jsonb,
      $32,$33,$34,$35,$36,$37,$38
    ) ${conflictClause}`,
    [
      record.id,
      record.title,
      record.brand || 'Wavie Custom Studio',
      record.category || 'Graphic',
      Number(record.price) || 35,
      Number(record.rating) || 5.0,
      Number(record.stock) ?? 10,
      record.description || '',
      record.image,
      record.artwork_image ?? null,
      hoodieBase64,
      artworkBase64,
      record.featured !== false,
      record.color_mode || 'solid',
      record.primary_hex || '#141418',
      record.primary_r ?? null,
      record.primary_g ?? null,
      record.primary_b ?? null,
      record.secondary_hex ?? null,
      record.secondary_r ?? null,
      record.secondary_g ?? null,
      record.secondary_b ?? null,
      Number(record.gradient_angle) || 135,
      record.fabric_pattern || 'solid',
      record.print_side || 'front',
      record.artwork_x ?? 50,
      record.artwork_y ?? 46,
      record.artwork_scale ?? 1,
      record.selected_size || 'ALL',
      JSON.stringify(record.available_sizes || ['XS', 'S', 'M', 'L', 'XL', 'XXL']),
      JSON.stringify(record.objects_json || []),
      record.creator_id ?? null,
      record.creator_username ?? 'community',
      record.creator_name ?? 'Wavie Creator',
      Number(record.royalty_percent) || 0,
      record.is_community_design !== false,
      Number(record.sales_count) || 0,
      record.created_at || new Date().toISOString(),
    ]
  );
  return dbGetProductById(record.id);
}

export async function dbUpdateProduct(id, patch) {
  const existing = await dbGetProductById(id);
  if (!existing) return null;
  const next = {
    title: patch.title !== undefined ? String(patch.title).trim() : existing.title,
    brand: patch.brand !== undefined ? String(patch.brand).trim() : existing.brand,
    category: patch.category !== undefined ? patch.category : existing.category,
    price: patch.price !== undefined ? Number(patch.price) : existing.price,
    stock: patch.stock !== undefined ? Number(patch.stock) : existing.stock,
    description: patch.description !== undefined ? String(patch.description).trim() : existing.description,
    featured: patch.featured !== undefined ? Boolean(patch.featured) : existing.featured,
    image: patch.image !== undefined && patch.image ? String(patch.image) : existing.image,
  };
  await pool.query(
    `UPDATE public.products
     SET title = $2, brand = $3, category = $4, price = $5, stock = $6,
         description = $7, featured = $8, image = $9, updated_at = now()
     WHERE id = $1`,
    [id, next.title, next.brand, next.category, next.price, next.stock, next.description, next.featured, next.image]
  );
  return dbGetProductById(id);
}

export async function dbDeleteProduct(id) {
  const res = await pool.query('DELETE FROM public.products WHERE id = $1', [id]);
  return res.rowCount > 0;
}

export async function dbIncrementProductSales(id, qty) {
  await pool.query('UPDATE public.products SET sales_count = sales_count + $2 WHERE id = $1', [id, qty]);
}

// --- USERS ---
export async function dbListUsers() {
  const { rows } = await pool.query('SELECT * FROM public.app_users ORDER BY created_at DESC');
  return rows.map(rowToUser);
}

export async function dbCreateUser(u) {
  await pool.query(
    `INSERT INTO public.app_users
      (id, first_name, last_name, username, email, status, roles, balance, total_earned, designs_sold, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)`,
    [
      u.id,
      u.firstName,
      u.lastName,
      u.username,
      u.email,
      u.status,
      JSON.stringify(u.roles || ['User']),
      u.balance || 0,
      u.totalEarned || 0,
      u.designsSold || 0,
      u.createdAt,
    ]
  );
  return dbListUsers();
}

export async function dbUpdateUser(id, status, roles) {
  await pool.query(
    `UPDATE public.app_users SET status = $2, roles = $3::jsonb WHERE id = $1`,
    [id, status, JSON.stringify(roles)]
  );
  return dbListUsers();
}

export async function dbDeleteUser(id) {
  await pool.query('DELETE FROM public.app_users WHERE id = $1', [id]);
  return dbListUsers();
}

export async function dbCreditCreatorBalance({ creatorId, creatorName, creatorUsername, creatorEmail, qty, earnedAmount }) {
  const { rows } = await pool.query('SELECT id FROM public.app_users WHERE id = $1 LIMIT 1', [creatorId]);
  if (rows.length > 0) {
    await pool.query(
      `UPDATE public.app_users
       SET balance = balance + $2, total_earned = total_earned + $2, designs_sold = designs_sold + $3
       WHERE id = $1`,
      [creatorId, earnedAmount, qty]
    );
  } else {
    await pool.query(
      `INSERT INTO public.app_users
        (id, first_name, last_name, username, email, status, roles, balance, total_earned, designs_sold, created_at)
       VALUES ($1,$2,'',$3,$4,'user','["User"]'::jsonb,$5,$5,$6,now())`,
      [
        creatorId,
        creatorName || creatorUsername || 'Creator',
        creatorUsername || 'creator',
        creatorEmail || `${creatorId}@wavie.store`,
        earnedAmount,
        qty,
      ]
    );
  }
}

// --- COUPONS ---
export async function dbListCoupons() {
  const { rows } = await pool.query('SELECT * FROM public.coupons ORDER BY created_at DESC');
  return rows.map(rowToCoupon);
}

export async function dbCreateCoupon(c) {
  await pool.query(
    `INSERT INTO public.coupons
      (id, code, name, discount_percent, active, starts_at, ends_at, action, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
    [
      c.id,
      c.code,
      c.name || '',
      c.discountPercent ?? null,
      c.active !== false,
      c.startsAt,
      c.endsAt ?? null,
      JSON.stringify(c.action || {}),
      c.createdAt,
    ]
  );
  return dbListCoupons();
}

export async function dbToggleCoupon(id) {
  await pool.query('UPDATE public.coupons SET active = NOT active WHERE id = $1', [id]);
  return dbListCoupons();
}

export async function dbDeleteCoupon(id) {
  await pool.query('DELETE FROM public.coupons WHERE id = $1', [id]);
  return dbListCoupons();
}

export async function dbRedeemCoupon(couponId, couponCode, userId) {
  if (!couponId && !couponCode) return;
  const code = couponCode ? String(couponCode).trim().toUpperCase() : null;
  const { rows } = await pool.query(
    `SELECT * FROM public.coupons WHERE ($1::text IS NOT NULL AND id = $1) OR ($2::text IS NOT NULL AND UPPER(code) = $2) LIMIT 1`,
    [couponId || null, code]
  );
  const row = rows[0];
  if (!row) return;
  const act = row.action || {};
  const usedByUsers = Array.isArray(act.usedByUsers) ? [...act.usedByUsers] : [];
  if (userId && !usedByUsers.includes(userId)) usedByUsers.push(userId);
  const nextAct = { ...act, usedCount: (Number(act.usedCount) || 0) + 1, usedByUsers };
  await pool.query('UPDATE public.coupons SET action = $2::jsonb WHERE id = $1', [row.id, JSON.stringify(nextAct)]);
}

// --- ORDERS ---
export async function dbListOrders() {
  const { rows } = await pool.query('SELECT * FROM public.orders ORDER BY created_at DESC');
  return rows.map(rowToOrder);
}

export async function dbCreateOrder(o) {
  await pool.query(
    `INSERT INTO public.orders
      (id, user_id, customer_email, customer_name, items, total, shipping_cost, discount_amount,
       coupon_id, coupon_code, gift_name, status, payment_status, created_at)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      o.id,
      o.userId ?? null,
      o.customerEmail,
      o.customerName,
      JSON.stringify(o.items || []),
      o.total,
      o.shippingCost || 0,
      o.discountAmount || 0,
      o.couponId ?? null,
      o.couponCode ?? null,
      o.giftName ?? null,
      o.status || 'Pending',
      o.paymentStatus || 'Unpaid',
      o.createdAt,
    ]
  );
  return dbListOrders();
}

export async function dbUpdateOrderStatus(id, status) {
  await pool.query('UPDATE public.orders SET status = $2 WHERE id = $1', [id, status]);
  return dbListOrders();
}

/**
 * Atomic PostgreSQL transaction for order creation:
 * idempotency check -> product row locks & stock verification -> coupon lock & validation ->
 * server-side totals -> stock deduction -> coupon redemption -> order insert -> creator royalties.
 */
export async function dbProcessOrderTransaction({
  rawItems,
  couponId,
  couponCode,
  customerName,
  auth,
  idempotencyKey,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (idempotencyKey) {
      const existingRes = await client.query(
        'SELECT * FROM public.orders WHERE idempotency_key = $1 LIMIT 1',
        [idempotencyKey]
      );
      if (existingRes.rows[0]) {
        const existingOrder = rowToOrder(existingRes.rows[0]);
        if (existingRes.rows[0].user_id && existingRes.rows[0].user_id !== auth.userId && !auth.isAdmin) {
          throw new OrderValidationError(403, 'Idempotency key belongs to another user.');
        }
        await client.query('COMMIT');
        const orders = await dbListOrders();
        return { order: existingOrder, orders, idempotentReplay: true };
      }
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new OrderValidationError(400, 'Order must contain at least one item.');
    }

    // Lock all referenced product rows in deterministic order to avoid deadlocks
    const uniqueProductIds = Array.from(
      new Set(rawItems.map((i) => String(i?.id || '').trim()).filter(Boolean))
    ).sort();

    const productMap = new Map();
    for (const pid of uniqueProductIds) {
      const pRes = await client.query('SELECT * FROM public.products WHERE id = $1 FOR UPDATE', [pid]);
      if (pRes.rows[0]) {
        productMap.set(pid, rowToProduct(pRes.rows[0]));
      }
    }

    // Lock coupon row if requested
    const hasCouponRequest = Boolean(couponId || (couponCode && String(couponCode).trim()));
    let lockedCoupon = null;
    if (hasCouponRequest) {
      const cleanCode = couponCode ? String(couponCode).trim().toUpperCase() : null;
      const cRes = await client.query(
        `SELECT * FROM public.coupons
         WHERE ($1::text IS NOT NULL AND id = $1) OR ($2::text IS NOT NULL AND UPPER(code) = $2)
         LIMIT 1 FOR UPDATE`,
        [couponId || null, cleanCode]
      );
      if (cRes.rows[0]) {
        lockedCoupon = rowToCoupon(cRes.rows[0]);
      }
    }

    const calc = buildVerifiedOrderCalculation({
      rawItems,
      resolveProduct: (pid) => productMap.get(pid) || null,
      coupon: lockedCoupon,
      hasCouponRequest,
      auth,
      customerName,
    });

    // Deduct stock & increment sales_count atomically
    for (const item of calc.items) {
      await client.query(
        'UPDATE public.products SET stock = stock - $2, sales_count = sales_count + $2 WHERE id = $1',
        [item.id, item.quantity]
      );
    }

    // Redeem coupon atomically
    if (lockedCoupon && calc.couponId) {
      const act = lockedCoupon.action || {};
      const usedByUsers = Array.isArray(act.usedByUsers) ? [...act.usedByUsers] : [];
      if (auth.userId && !usedByUsers.includes(auth.userId)) {
        usedByUsers.push(auth.userId);
      }
      const nextAct = {
        ...act,
        usedCount: (Number(act.usedCount) || 0) + 1,
        usedByUsers,
      };
      await client.query('UPDATE public.coupons SET action = $2::jsonb WHERE id = $1', [
        lockedCoupon.id,
        JSON.stringify(nextAct),
      ]);
    }

    const orderId = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const nowIso = new Date().toISOString();

    await client.query(
      `INSERT INTO public.orders
        (id, user_id, customer_email, customer_name, items, total, shipping_cost, discount_amount,
         coupon_id, coupon_code, gift_name, status, payment_status, idempotency_key, created_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,'Pending','Unpaid',$12,$13)`,
      [
        orderId,
        auth.userId,
        calc.customerEmail,
        calc.customerName,
        JSON.stringify(calc.items),
        calc.total,
        calc.shippingCost,
        calc.discountAmount,
        calc.couponId,
        calc.couponCode,
        calc.giftName,
        idempotencyKey || null,
        nowIso,
      ]
    );

    // Credit verified creator royalties atomically (with UNIQUE(order_id, hoodie_id) guard)
    for (const r of calc.royaltyEntries) {
      const royId = `roy-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const ins = await client.query(
        `INSERT INTO public.royalties
          (id, order_id, hoodie_id, hoodie_title, buyer_name, creator_id, creator_username,
           creator_email, quantity, sale_amount, royalty_percent, earned_amount, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (order_id, hoodie_id) DO NOTHING
         RETURNING id`,
        [
          royId,
          orderId,
          r.hoodieId,
          r.hoodieTitle,
          calc.customerName,
          r.creatorId,
          r.creatorUsername,
          r.creatorEmail,
          r.quantity,
          r.saleAmount,
          r.royaltyPercent,
          r.earnedAmount,
          nowIso,
        ]
      );
      if (ins.rowCount > 0) {
        const uCheck = await client.query('SELECT id FROM public.app_users WHERE id = $1 LIMIT 1', [
          r.creatorId,
        ]);
        if (uCheck.rows.length > 0) {
          await client.query(
            `UPDATE public.app_users
             SET balance = balance + $2, total_earned = total_earned + $2, designs_sold = designs_sold + $3
             WHERE id = $1`,
            [r.creatorId, r.earnedAmount, r.quantity]
          );
        } else {
          await client.query(
            `INSERT INTO public.app_users
              (id, first_name, last_name, username, email, status, roles, balance, total_earned, designs_sold, created_at)
             VALUES ($1,$2,'',$3,$4,'user','["User"]'::jsonb,$5,$5,$6,now())`,
            [
              r.creatorId,
              r.creatorUsername || 'Creator',
              r.creatorUsername || 'creator',
              `${r.creatorId}@wavie.store`,
              r.earnedAmount,
              r.quantity,
            ]
          );
        }
      }
    }

    await client.query('COMMIT');
    const createdOrder = {
      id: orderId,
      customerEmail: calc.customerEmail,
      customerName: calc.customerName,
      items: calc.items,
      total: calc.total,
      shippingCost: calc.shippingCost,
      discountAmount: calc.discountAmount,
      couponCode: calc.couponCode,
      giftName: calc.giftName,
      status: 'Pending',
      paymentStatus: 'Unpaid',
      createdAt: nowIso,
    };
    const orders = await dbListOrders();
    return { order: createdOrder, orders, idempotentReplay: false };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// --- ROYALTIES ---
export async function dbListRoyalties() {
  const { rows } = await pool.query('SELECT * FROM public.royalties ORDER BY created_at DESC');
  return rows.map(rowToRoyalty);
}

export async function dbCreateRoyalty(r) {
  await pool.query(
    `INSERT INTO public.royalties
      (id, order_id, hoodie_id, hoodie_title, buyer_name, creator_id, creator_username,
       creator_email, quantity, sale_amount, royalty_percent, earned_amount, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      r.id,
      r.orderId,
      r.hoodieId,
      r.hoodieTitle,
      r.buyerName,
      r.creatorId,
      r.creatorUsername,
      r.creatorEmail || '',
      r.quantity,
      r.saleAmount,
      r.royaltyPercent,
      r.earnedAmount,
      r.createdAt,
    ]
  );
}

// --- PRICING ---
export async function dbGetPricing(defaultPricing) {
  const { rows } = await pool.query("SELECT config FROM public.pricing_config WHERE id = 'default' LIMIT 1");
  return rows[0]?.config ? { ...defaultPricing, ...rows[0].config } : defaultPricing;
}

export async function dbSavePricing(pricing) {
  await pool.query(
    `INSERT INTO public.pricing_config (id, config, updated_at)
     VALUES ('default', $1::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET config = EXCLUDED.config, updated_at = now()`,
    [JSON.stringify(pricing)]
  );
  return pricing;
}
