import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  authenticateRequest,
  checkRateLimit,
  isSafePublicImageUrl,
} from './wavie-auth.mjs';
import {
  buildVerifiedOrderCalculation,
  OrderValidationError,
} from './wavie-orders.mjs';

import {
  dbCreateCoupon,
  dbCreateOrder,
  dbCreateProduct,
  dbCreateRoyalty,
  dbCreateUser,
  dbCreditCreatorBalance,
  dbDeleteCoupon,
  dbDeleteProduct,
  dbDeleteUser,
  dbGetPricing,
  dbGetProductAsset,
  dbGetProductById,
  dbIncrementProductSales,
  dbListCoupons,
  dbListOrders,
  dbListProducts,
  dbListRoyalties,
  dbListUsers,
  dbProcessOrderTransaction,
  dbRedeemCoupon,
  dbSavePricing,
  dbToggleCoupon,
  dbUpdateOrderStatus,
  dbUpdateProduct,
  dbUpdateUser,
  hasDatabaseUrl,
  initDb,
  isPostgresActive,
} from './wavie-db.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const STORAGE_ROOT = path.join(ROOT_DIR, 'public', 'storage', 'hoodies');
const ADMIN_DIR = path.join(ROOT_DIR, 'public', 'storage', 'admin');
const USERS_FILE = path.join(ADMIN_DIR, 'users.json');
const ORDERS_FILE = path.join(ADMIN_DIR, 'orders.json');
const COUPONS_FILE = path.join(ADMIN_DIR, 'coupons.json');
const PRICING_FILE = path.join(ADMIN_DIR, 'pricing.json');
const ROYALTIES_FILE = path.join(ADMIN_DIR, 'royalties.json');

const PORT = Number(process.env.PORT || process.env.WAVIE_API_PORT || 8082);

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath, seed) {
  ensureDir(path.dirname(filePath));
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return seed;
  }
}

function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

const DEFAULT_USERS = [
  {
    id: 'usr-demo-admin',
    firstName: 'Alex',
    lastName: 'Wavie',
    username: 'admin_wavie',
    email: 'admin@wavie.store',
    status: 'privileged',
    roles: ['VIP', 'Admin', 'Developer'],
    balance: 0,
    totalEarned: 0,
    designsSold: 0,
    createdAt: '2026-11-28T11:00:00.000Z',
  },
];

const DEFAULT_COUPONS = [
  {
    id: 'cpn-wavie15',
    code: 'WAVIE15',
    name: 'Welcome 15% Off',
    discountPercent: 15,
    active: true,
    startsAt: '2026-11-01T00:00:00.000Z',
    endsAt: '2027-12-31T23:59:59.000Z',
    action: {
      type: 'percent',
      applyScope: 'without_shipping',
      applyToShipping: false,
      percent: 15,
      usageType: 'unlimited',
      maxUses: null,
      usedCount: 0,
      usedByUsers: [],
      target: { applyToAll: true, userIds: [] },
    },
    createdAt: '2026-11-28T10:00:00.000Z',
  },
  {
    id: 'cpn-drop25',
    code: 'DROP25',
    name: 'Archive Drop 25% (min $120)',
    discountPercent: 25,
    active: true,
    startsAt: '2026-11-01T00:00:00.000Z',
    endsAt: '2027-06-30T23:59:59.000Z',
    action: {
      type: 'percent',
      applyScope: 'without_shipping',
      applyToShipping: false,
      percent: 25,
      minAmount: 120,
      maxAmount: 60,
      usageType: 'limited',
      maxUses: 50,
      usedCount: 0,
      usedByUsers: [],
      target: { applyToAll: true, userIds: [] },
    },
    createdAt: '2026-11-29T10:00:00.000Z',
  },
  {
    id: 'cpn-freeship',
    code: 'FREESHIP',
    name: 'Free Express Shipping',
    active: true,
    startsAt: '2026-11-01T00:00:00.000Z',
    endsAt: '2027-12-31T23:59:59.000Z',
    action: {
      type: 'free_shipping',
      applyScope: 'without_shipping',
      applyToShipping: false,
      usageType: 'unlimited',
      maxUses: null,
      usedCount: 0,
      usedByUsers: [],
      target: { applyToAll: true, userIds: [] },
    },
    createdAt: '2026-11-29T11:00:00.000Z',
  },
  {
    id: 'cpn-vipgift',
    code: 'VIPGIFT',
    name: 'VIP Bonus Tote Bag',
    active: true,
    startsAt: '2026-11-01T00:00:00.000Z',
    endsAt: '2027-12-31T23:59:59.000Z',
    action: {
      type: 'gift',
      applyScope: 'without_shipping',
      applyToShipping: false,
      usageType: 'limited',
      maxUses: 20,
      usedCount: 0,
      usedByUsers: [],
      gift: { name: 'Wavie Heavyweight Tote Bag' },
      target: { applyToAll: true, userIds: [] },
    },
    createdAt: '2026-11-30T10:00:00.000Z',
  },
];

const DEFAULT_PRICING = {
  productName: 'Hoodie',
  purchaseCost: 10,
  batchQuantity: 50,
  designTotalCost: 100,
  printCostPerUnit: 3,
  packagingCostPerUnit: 1,
  shippingTotalCost: 50,
  extraCostPerUnit: 0,
  reserveMode: 'fixed',
  reservePercent: 3,
  reserveFixedPerUnit: 0.5,
  desiredMarginPercent: 40,
  vatEnabled: true,
  vatRatePercent: 20,
  inputVatCreditEnabled: false,
  profitTaxRatePercent: 15,
  paymentFeePercent: 0,
  paymentFeeFixed: 0,
  scenarioMinMargin: 25,
  scenarioStandardMargin: 40,
  scenarioPremiumMargin: 55,
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function redeemCouponInStorage(couponId, couponCode, userId) {
  if (!couponId && !couponCode) return;
  const coupons = readJson(COUPONS_FILE, DEFAULT_COUPONS);
  const code = couponCode ? String(couponCode).trim().toUpperCase() : null;
  let changed = false;
  const next = coupons.map((c) => {
    if (!((couponId && c.id === couponId) || (code && String(c.code).toUpperCase() === code))) {
      return c;
    }
    changed = true;
    const act = c.action || {};
    const usedByUsers = Array.isArray(act.usedByUsers) ? [...act.usedByUsers] : [];
    if (userId && !usedByUsers.includes(userId)) usedByUsers.push(userId);
    return {
      ...c,
      action: { ...act, usedCount: (Number(act.usedCount) || 0) + 1, usedByUsers },
    };
  });
  if (changed) writeJson(COUPONS_FILE, next);
}

function resolveProductUrls(product, reqOrigin) {
  if (!product) return product;
  const img =
    product.image && (product.image.startsWith('/storage/') || product.image.startsWith('/mockups/'))
      ? `${reqOrigin}${product.image}`
      : product.image;
  const art =
    product.artwork_image &&
    (product.artwork_image.startsWith('/storage/') || product.artwork_image.startsWith('/mockups/'))
      ? `${reqOrigin}${product.artwork_image}`
      : product.artwork_image;
  return { ...product, image: img, artwork_image: art };
}

export function createWavieServer({ jwksOverride = null } = {}) {
  const getServerUsers = async () =>
    isPostgresActive() ? dbListUsers() : readJson(USERS_FILE, DEFAULT_USERS);

  const enforceRateLimit = (req, res, bucket, maxRequests) => {
    const rl = checkRateLimit(req, bucket, maxRequests);
    if (!rl.allowed) {
      res.writeHead(429, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Retry-After': String(rl.retryAfterSec),
      });
      res.end(JSON.stringify({ error: 'Too many requests. Please slow down.' }));
      return false;
    }
    return true;
  };

  const tryOptionalAuth = async (req) => {
    const result = await authenticateRequest(req, {
      getUsers: getServerUsers,
      requireAdmin: false,
      jwksOverride,
    });
    return result.ok ? result.auth : null;
  };

  const canViewHoodie = (hoodie, auth) => {
    if (!hoodie) return false;
    if (hoodie.is_community_design !== false) return true;
    if (!auth) return false;
    return auth.isAdmin || (Boolean(hoodie.creator_id) && hoodie.creator_id === auth.userId);
  };

  const canMutateHoodie = (hoodie, auth) => {
    if (!auth || !hoodie) return false;
    if (auth.isAdmin) return true;
    return Boolean(hoodie.creator_id) && hoodie.creator_id === auth.userId;
  };

  const hasForbiddenOwnershipTamper = (body, existing, auth) => {
    if (auth.isAdmin) return false;
    if (body.creator_id !== undefined && String(body.creator_id) !== String(existing.creator_id ?? '')) {
      return true;
    }
    if (
      body.royalty_percent !== undefined &&
      Number(body.royalty_percent) !== Number(existing.royalty_percent ?? 0)
    ) {
      return true;
    }
    return false;
  };

  const requireAuth = async (req, res, requireAdmin = false) => {
    const result = await authenticateRequest(req, {
      getUsers: getServerUsers,
      requireAdmin,
      jwksOverride,
    });
    if (!result.ok) {
      sendJson(res, result.status, { error: result.error });
      return null;
    }
    return result.auth;
  };

  return http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
    });
    res.end();
    return;
  }

  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const reqOrigin = `${proto}://${req.headers.host || `localhost:${PORT}`}`;
  const url = new URL(req.url || '/', reqOrigin);
  const pathname = url.pathname;

  try {
    // Health check endpoint for cloud hosts (Render / Railway / Fly.io)
    if (pathname === '/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        service: 'wavie-api',
        storage: isPostgresActive() ? 'postgres' : 'local-file',
        timestamp: new Date().toISOString(),
      });
    }

    // Static mockup files (/mockups/...)
    if (pathname.startsWith('/mockups/')) {
      const safeRel = pathname.replace(/^\/mockups\//, '').replace(/\.\./g, '');
      const fullPath = path.join(ROOT_DIR, 'public', 'mockups', safeRel);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=86400',
        });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    // CORS-safe Image Proxy for Web Canvas export (/api/proxy-image?url=...)
    if (pathname === '/api/proxy-image' && req.method === 'GET') {
      if (!enforceRateLimit(req, res, 'proxy', 40)) return;
      const target = url.searchParams.get('url');
      if (!target || !isSafePublicImageUrl(target)) {
        return sendJson(res, 400, { error: 'Invalid or disallowed image URL' });
      }
      try {
        const upstream = await fetch(target);
        if (!upstream.ok) {
          res.writeHead(upstream.status, { 'Access-Control-Allow-Origin': '*' });
          res.end('Upstream fetch failed');
          return;
        }
        const contentType = upstream.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(200, {
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(buf);
        return;
      } catch (err) {
        res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        res.end(err instanceof Error ? err.message : 'Proxy fetch error');
        return;
      }
    }

    // Static storage files (/storage/hoodies/...) with PostgreSQL fallback after container restart
    if (pathname.startsWith('/storage/')) {
      const safeRel = pathname.replace(/^\/storage\//, '').replace(/\.\./g, '');
      const fullPath = path.join(ROOT_DIR, 'public', 'storage', safeRel);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        const ext = path.extname(fullPath).toLowerCase();
        const mime =
          ext === '.png'
            ? 'image/png'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.json'
                ? 'application/json'
                : 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': mime,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache',
        });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }

      // If local file was wiped (e.g. Render restart), serve PNG directly from PostgreSQL
      const dbAssetMatch = safeRel.match(/^hoodies\/([^/]+)\/(hoodie|artwork)\.png$/i);
      if (dbAssetMatch && isPostgresActive()) {
        const [, designId, kind] = dbAssetMatch;
        const buf = await dbGetProductAsset(designId, kind.toLowerCase());
        if (buf) {
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=86400',
          });
          res.end(buf);
          return;
        }
      }

      res.writeHead(404);
      res.end('Not found');
      return;
    }

    // HOODIES STORAGE API
    if (pathname === '/api/storage/hoodies') {
      if (req.method === 'GET') {
        if (!enforceRateLimit(req, res, 'hoodie-read', 180)) return;
        const singleId = url.searchParams.get('id');
        const optAuth = await tryOptionalAuth(req);
        if (isPostgresActive()) {
          if (singleId) {
            const product = await dbGetProductById(singleId);
            if (!product) return sendJson(res, 404, { product: null });
            if (!canViewHoodie(product, optAuth)) {
              return sendJson(res, 403, { error: 'Forbidden: this personal hoodie is private.' });
            }
            return sendJson(res, 200, { product: resolveProductUrls(product, reqOrigin) });
          }
          const rows = await dbListProducts();
          return sendJson(res, 200, {
            products: rows
              .filter((p) => canViewHoodie(p, optAuth))
              .map((p) => resolveProductUrls(p, reqOrigin)),
          });
        }

        ensureDir(STORAGE_ROOT);
        const entries = fs.readdirSync(STORAGE_ROOT, { withFileTypes: true });
        const products = [];
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const metaPath = path.join(STORAGE_ROOT, entry.name, 'metadata.json');
          if (!fs.existsSync(metaPath)) continue;
          try {
            const meta = resolveProductUrls(JSON.parse(fs.readFileSync(metaPath, 'utf8')), reqOrigin);
            if (singleId && meta.id === singleId) {
              if (!canViewHoodie(meta, optAuth)) {
                return sendJson(res, 403, { error: 'Forbidden: this personal hoodie is private.' });
              }
              return sendJson(res, 200, { product: meta });
            }
            if (canViewHoodie(meta, optAuth)) {
              products.push(meta);
            }
          } catch {
            // skip invalid
          }
        }
        if (singleId) return sendJson(res, 404, { product: null });
        products.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
        return sendJson(res, 200, { products });
      }

      if (req.method === 'POST') {
        if (!enforceRateLimit(req, res, 'hoodie-write', 30)) return;
        const auth = await requireAuth(req, res, false);
        if (!auth) return;
        const body = await readBody(req);
        const designId = `custom-${Date.now()}`;
        const designDir = path.join(STORAGE_ROOT, designId);
        fs.mkdirSync(designDir, { recursive: true });

        let hoodiePublicPath = `/storage/hoodies/${designId}/hoodie.png`;
        let hoodieBase64Clean = null;
        const hoodieOutPath = path.join(designDir, 'hoodie.png');
        if (body.hoodieImageBase64) {
          hoodieBase64Clean = String(body.hoodieImageBase64).replace(/^data:image\/[\w+.-]+;base64,/, '');
          fs.writeFileSync(hoodieOutPath, Buffer.from(hoodieBase64Clean, 'base64'));
        } else {
          // Server-side render (Windows dev) or clean mockup fallback (Linux cloud)
          const specPath = path.join(designDir, 'render-spec.json');
          const specData = {
            primary_hex: body.primary_hex || '#141418',
            secondary_hex: body.secondary_hex || null,
            color_mode: body.color_mode || 'solid',
            gradient_angle: Number(body.gradient_angle) || 135,
            print_side: body.print_side === 'back' ? 'back' : 'front',
            layers: Array.isArray(body.layers) ? body.layers : [],
          };
          fs.writeFileSync(specPath, JSON.stringify(specData), 'utf8');
          if (process.platform === 'win32') {
            try {
              execFileSync(
                'powershell',
                [
                  '-NoProfile',
                  '-ExecutionPolicy',
                  'Bypass',
                  '-File',
                  path.join(__dirname, 'render-hoodie-server.ps1'),
                  '-SpecPath',
                  specPath,
                  '-MockupsDir',
                  path.join(ROOT_DIR, 'public', 'mockups'),
                  '-OutPath',
                  hoodieOutPath,
                ],
                { timeout: 25000, stdio: 'pipe' }
              );
            } catch (renderErr) {
              console.error('[Wavie API] Server hoodie render failed:', renderErr?.message || renderErr);
            }
          }
          if (fs.existsSync(hoodieOutPath)) {
            hoodieBase64Clean = fs.readFileSync(hoodieOutPath).toString('base64');
          } else {
            hoodiePublicPath = `/mockups/hoodie-${specData.print_side}-dark.png`;
          }
        }

        let artworkPublicPath = null;
        let artworkBase64Clean = null;
        if (body.artworkBase64) {
          artworkBase64Clean = String(body.artworkBase64).replace(/^data:image\/[\w+.-]+;base64,/, '');
          fs.writeFileSync(path.join(designDir, 'artwork.png'), Buffer.from(artworkBase64Clean, 'base64'));
          artworkPublicPath = `/storage/hoodies/${designId}/artwork.png`;
        } else if (body.artworkUrl) {
          artworkPublicPath = body.artworkUrl;
        }

        const record = {
          id: designId,
          title: String(body.title || 'Custom Wavie Hoodie').trim(),
          brand: body.brand || 'Wavie Custom Studio',
          category: body.category || 'Graphic',
          price: Number(body.price) || 35,
          rating: 5.0,
          stock: 10,
          description: body.description || '',
          image: hoodiePublicPath,
          artwork_image: artworkPublicPath,
          featured: true,
          color_mode: body.color_mode,
          primary_hex: body.primary_hex,
          primary_r: body.primary_r,
          primary_g: body.primary_g,
          primary_b: body.primary_b,
          secondary_hex: body.secondary_hex ?? null,
          secondary_r: body.secondary_r ?? null,
          secondary_g: body.secondary_g ?? null,
          secondary_b: body.secondary_b ?? null,
          gradient_angle: body.gradient_angle,
          fabric_pattern: body.fabric_pattern,
          print_side: body.print_side,
          artwork_x: body.artwork_x,
          artwork_y: body.artwork_y,
          artwork_scale: body.artwork_scale,
          selected_size: body.is_community_design !== false ? 'ALL' : body.selected_size || 'M',
          available_sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
          objects_json: body.objects_json ?? [],
          creator_id: auth.userId,
          creator_username: body.creator_username ?? (auth.email ? auth.email.split('@')[0] : 'community'),
          creator_name: body.creator_name ?? 'Wavie Creator',
          royalty_percent: body.is_community_design !== false ? 10 : 0,
          is_community_design: body.is_community_design !== false,
          sales_count: 0,
          created_at: new Date().toISOString(),
        };

        if (isPostgresActive()) {
          const saved = await dbCreateProduct(record, hoodieBase64Clean, artworkBase64Clean);
          return sendJson(res, 201, {
            product: resolveProductUrls(saved, reqOrigin),
            storageFolder: `postgres:public.products/${designId}`,
          });
        }

        fs.writeFileSync(path.join(designDir, 'metadata.json'), JSON.stringify(record, null, 2), 'utf8');
        return sendJson(res, 201, {
          product: resolveProductUrls(record, reqOrigin),
          storageFolder: `public/storage/hoodies/${designId}`,
        });
      }

      if (req.method === 'PATCH' || req.method === 'PUT') {
        if (!enforceRateLimit(req, res, 'hoodie-write', 30)) return;
        const auth = await requireAuth(req, res, false);
        if (!auth) return;
        const body = await readBody(req);
        const id = url.searchParams.get('id') || body.id;
        if (!id || !String(id).startsWith('custom-')) {
          return sendJson(res, 400, { error: 'Valid custom hoodie id is required' });
        }
        if (isPostgresActive()) {
          const existingDb = await dbGetProductById(String(id));
          if (!existingDb) return sendJson(res, 404, { error: 'Hoodie not found' });
          if (!canMutateHoodie(existingDb, auth)) {
            return sendJson(res, 403, { error: 'Forbidden: you can only edit your own hoodies.' });
          }
          if (hasForbiddenOwnershipTamper(body, existingDb, auth)) {
            return sendJson(res, 403, {
              error: 'Forbidden: creator_id and royalty_percent cannot be modified.',
            });
          }
          const updated = await dbUpdateProduct(String(id), body);
          return sendJson(res, 200, { product: resolveProductUrls(updated, reqOrigin) });
        }
        const metaPath = path.join(STORAGE_ROOT, path.basename(String(id)), 'metadata.json');
        if (!fs.existsSync(metaPath)) {
          return sendJson(res, 404, { error: 'Hoodie not found' });
        }
        const existing = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (!canMutateHoodie(existing, auth)) {
          return sendJson(res, 403, { error: 'Forbidden: you can only edit your own hoodies.' });
        }
        if (hasForbiddenOwnershipTamper(body, existing, auth)) {
          return sendJson(res, 403, {
            error: 'Forbidden: creator_id and royalty_percent cannot be modified.',
          });
        }
        const updated = {
          ...existing,
          ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
          ...(body.brand !== undefined ? { brand: String(body.brand).trim() } : {}),
          ...(body.category !== undefined ? { category: body.category } : {}),
          ...(body.price !== undefined ? { price: Number(body.price) } : {}),
          ...(body.stock !== undefined ? { stock: Number(body.stock) } : {}),
          ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
          ...(body.featured !== undefined ? { featured: Boolean(body.featured) } : {}),
          ...(body.image !== undefined && body.image ? { image: String(body.image) } : {}),
          updated_at: new Date().toISOString(),
        };
        fs.writeFileSync(metaPath, JSON.stringify(updated, null, 2), 'utf8');
        return sendJson(res, 200, { product: resolveProductUrls(updated, reqOrigin) });
      }

      if (req.method === 'DELETE') {
        if (!enforceRateLimit(req, res, 'hoodie-write', 30)) return;
        const auth = await requireAuth(req, res, false);
        if (!auth) return;
        const id = url.searchParams.get('id');
        if (!id || !id.startsWith('custom-')) return sendJson(res, 400, { error: 'Invalid id' });
        if (isPostgresActive()) {
          const existingDb = await dbGetProductById(id);
          if (!existingDb) return sendJson(res, 404, { error: 'Hoodie not found' });
          if (!canMutateHoodie(existingDb, auth)) {
            return sendJson(res, 403, { error: 'Forbidden: you can only delete your own hoodies.' });
          }
          await dbDeleteProduct(id);
        } else {
          const metaPath = path.join(STORAGE_ROOT, path.basename(id), 'metadata.json');
          if (!fs.existsSync(metaPath)) {
            return sendJson(res, 404, { error: 'Hoodie not found' });
          }
          const existing = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (!canMutateHoodie(existing, auth)) {
            return sendJson(res, 403, { error: 'Forbidden: you can only delete your own hoodies.' });
          }
        }
        const dir = path.join(STORAGE_ROOT, path.basename(id));
        if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
        return sendJson(res, 200, { deleted: true });
      }
    }

    // PRIVILEGED PANEL API (Strictly protected by JWT auth & server-side Admin RBAC)
    if (pathname === '/api/privileged/panel') {
      if (req.method === 'GET') {
        if (!enforceRateLimit(req, res, 'panel-read', 60)) return;
        const resource = url.searchParams.get('resource') || 'all';
        const isSelfOrCheckoutRead = resource === 'wallet' || resource === 'coupons';
        const auth = await requireAuth(req, res, !isSelfOrCheckoutRead);
        if (!auth) return;

        const pgOn = isPostgresActive();
        const users = pgOn ? await dbListUsers() : readJson(USERS_FILE, DEFAULT_USERS);
        const orders = pgOn ? await dbListOrders() : readJson(ORDERS_FILE, []);
        const coupons = pgOn ? await dbListCoupons() : readJson(COUPONS_FILE, DEFAULT_COUPONS);
        const pricing = pgOn ? await dbGetPricing(DEFAULT_PRICING) : readJson(PRICING_FILE, DEFAULT_PRICING);
        const royalties = pgOn ? await dbListRoyalties() : readJson(ROYALTIES_FILE, []);

        if (resource === 'coupons') {
          if (auth.isAdmin) {
            return sendJson(res, 200, { coupons });
          }
          // Non-admin checkout: return ONLY active public or self-targeted coupons
          const visible = coupons.filter((c) => {
            if (!c.active) return false;
            const target = c.action?.target;
            if (!target || target.applyToAll !== false) return true;
            return Array.isArray(target.userIds) && target.userIds.includes(auth.userId);
          });
          return sendJson(res, 200, { coupons: visible });
        }

        if (resource === 'wallet') {
          // Non-admins can ONLY read their own wallet (derived from verified JWT, never query params!)
          const targetUserId = auth.isAdmin ? url.searchParams.get('userId') || auth.userId : auth.userId;
          const targetEmail = (
            auth.isAdmin ? url.searchParams.get('email') || auth.email || '' : auth.email || ''
          ).toLowerCase();
          const matchedUser = users.find(
            (u) =>
              (targetUserId && u.id === targetUserId) ||
              (targetEmail && String(u.email || '').toLowerCase() === targetEmail)
          );
          const userPayouts = royalties.filter(
            (r) =>
              (targetUserId && r.creatorId === targetUserId) ||
              (targetEmail && String(r.creatorEmail || '').toLowerCase() === targetEmail)
          );
          const computedEarned = userPayouts.reduce((sum, r) => sum + (Number(r.earnedAmount) || 0), 0);
          const computedSold = userPayouts.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
          return sendJson(res, 200, {
            wallet: {
              balance: Number(matchedUser?.balance ?? computedEarned) || 0,
              totalEarned: Number(matchedUser?.totalEarned ?? computedEarned) || 0,
              designsSold: Number(matchedUser?.designsSold ?? computedSold) || 0,
              payouts: userPayouts,
            },
          });
        }

        // Everything else (all, users, orders, pricing, royalties) is strictly Admin-only
        if (resource === 'users') return sendJson(res, 200, { users });
        if (resource === 'orders') return sendJson(res, 200, { orders });
        if (resource === 'pricing') return sendJson(res, 200, { pricing });
        if (resource === 'royalties') return sendJson(res, 200, { royalties });
        return sendJson(res, 200, { users, orders, coupons, pricing, royalties });
      }

      if (req.method === 'POST') {
        if (!enforceRateLimit(req, res, 'panel-write', 40)) return;
        const body = await readBody(req);
        const { resource, action } = body;
        // Only customer order creation is allowed for regular authenticated users;
        // all user management, coupon management, pricing, and order status updates require Admin!
        const isCustomerOrderCreate = resource === 'orders' && action !== 'update-status';
        const auth = await requireAuth(req, res, !isCustomerOrderCreate);
        if (!auth) return;
        const pgOn = isPostgresActive();

        if (resource === 'users') {
          const users = pgOn ? await dbListUsers() : readJson(USERS_FILE, DEFAULT_USERS);
          if (action === 'update') {
            const target = users.find((u) => u.id === body.id);
            const nextStatus = body.status ?? target?.status ?? 'user';
            const nextRoles =
              nextStatus === 'privileged'
                ? Array.from(new Set(['VIP', ...(body.roles ?? target?.roles ?? [])])).filter(
                    (r) => r !== 'User'
                  )
                : ['User'];
            if (pgOn) {
              const nextUsers = await dbUpdateUser(body.id, nextStatus, nextRoles);
              return sendJson(res, 200, { users: nextUsers });
            }
            const nextUsers = users.map((u) =>
              u.id === body.id ? { ...u, status: nextStatus, roles: nextRoles } : u
            );
            writeJson(USERS_FILE, nextUsers);
            return sendJson(res, 200, { users: nextUsers });
          }
          if (action === 'delete') {
            if (pgOn) {
              const nextUsers = await dbDeleteUser(body.id);
              return sendJson(res, 200, { users: nextUsers });
            }
            const nextUsers = users.filter((u) => u.id !== body.id);
            writeJson(USERS_FILE, nextUsers);
            return sendJson(res, 200, { users: nextUsers });
          }
          const isPriv = body.status === 'privileged';
          const newUser = {
            id: `usr-${Date.now()}`,
            firstName: String(body.firstName || 'New').trim(),
            lastName: String(body.lastName || 'Member').trim(),
            username: String(body.username || body.email?.split('@')[0] || 'member').trim(),
            email: String(body.email || '').trim().toLowerCase(),
            status: isPriv ? 'privileged' : 'user',
            roles: isPriv
              ? Array.from(new Set(['VIP', ...(body.roles ?? [])])).filter((r) => r !== 'User')
              : ['User'],
            balance: 0,
            totalEarned: 0,
            designsSold: 0,
            createdAt: new Date().toISOString(),
          };
          if (pgOn) {
            const nextUsers = await dbCreateUser(newUser);
            return sendJson(res, 201, { user: newUser, users: nextUsers });
          }
          const nextUsers = [newUser, ...users];
          writeJson(USERS_FILE, nextUsers);
          return sendJson(res, 201, { user: newUser, users: nextUsers });
        }

        if (resource === 'orders') {
          if (action === 'update-status') {
            if (pgOn) {
              const nextOrders = await dbUpdateOrderStatus(body.id, body.status);
              return sendJson(res, 200, { orders: nextOrders });
            }
            const orders = readJson(ORDERS_FILE, []);
            const nextOrders = orders.map((o) =>
              o.id === body.id ? { ...o, status: body.status } : o
            );
            writeJson(ORDERS_FILE, nextOrders);
            return sendJson(res, 200, { orders: nextOrders });
          }

          const rawIdemKey =
            req.headers['idempotency-key'] ||
            req.headers['Idempotency-Key'] ||
            body.idempotencyKey ||
            null;
          const idempotencyKey = rawIdemKey ? String(rawIdemKey).trim().slice(0, 128) : null;

          try {
            if (pgOn) {
              const txRes = await dbProcessOrderTransaction({
                rawItems: body.items,
                couponId: body.couponId || null,
                couponCode: body.couponCode || null,
                customerName: body.customerName,
                auth,
                idempotencyKey,
              });
              return sendJson(res, txRes.idempotentReplay ? 200 : 201, {
                order: txRes.order,
                orders: auth.isAdmin ? txRes.orders : undefined,
                idempotentReplay: txRes.idempotentReplay,
              });
            }

            // Local-file dev mode: enforce identical server-side pricing, stock, coupon, royalty & idempotency rules!
            const orders = readJson(ORDERS_FILE, []);
            if (idempotencyKey) {
              const existing = orders.find((o) => o.idempotencyKey === idempotencyKey);
              if (existing) {
                if (existing.userId && existing.userId !== auth.userId && !auth.isAdmin) {
                  return sendJson(res, 403, { error: 'Idempotency key belongs to another user.' });
                }
                return sendJson(res, 200, {
                  order: existing,
                  orders: auth.isAdmin ? orders : undefined,
                  idempotentReplay: true,
                });
              }
            }

            ensureDir(STORAGE_ROOT);
            const productCache = new Map();
            const resolveLocalProduct = (pid) => {
              if (productCache.has(pid)) return productCache.get(pid);
              const metaPath = path.join(STORAGE_ROOT, path.basename(pid), 'metadata.json');
              if (!fs.existsSync(metaPath)) return null;
              const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
              productCache.set(pid, meta);
              return meta;
            };

            const hasCouponRequest = Boolean(
              body.couponId || (body.couponCode && String(body.couponCode).trim())
            );
            const coupons = readJson(COUPONS_FILE, DEFAULT_COUPONS);
            const cleanCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
            const matchedCoupon = hasCouponRequest
              ? coupons.find(
                  (c) =>
                    (body.couponId && c.id === body.couponId) ||
                    (cleanCode && String(c.code).toUpperCase() === cleanCode)
                ) || null
              : null;

            const calc = buildVerifiedOrderCalculation({
              rawItems: body.items,
              resolveProduct: resolveLocalProduct,
              coupon: matchedCoupon,
              hasCouponRequest,
              auth,
              customerName: body.customerName,
            });

            // Deduct stock & increment sales_count in metadata.json
            for (const item of calc.items) {
              const metaPath = path.join(STORAGE_ROOT, path.basename(item.id), 'metadata.json');
              if (fs.existsSync(metaPath)) {
                const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
                meta.stock = Math.max(0, (Number(meta.stock) || 0) - item.quantity);
                meta.sales_count = (Number(meta.sales_count) || 0) + item.quantity;
                fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
              }
            }

            if (matchedCoupon && calc.couponId) {
              redeemCouponInStorage(matchedCoupon.id, matchedCoupon.code, auth.userId);
            }

            const newOrder = {
              id: `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
              userId: auth.userId,
              idempotencyKey,
              customerEmail: calc.customerEmail,
              customerName: calc.customerName,
              items: calc.items,
              total: calc.total,
              shippingCost: calc.shippingCost,
              discountAmount: calc.discountAmount,
              couponId: calc.couponId,
              couponCode: calc.couponCode,
              giftName: calc.giftName,
              status: 'Pending',
              paymentStatus: 'Unpaid',
              createdAt: new Date().toISOString(),
            };
            const nextOrders = [newOrder, ...orders];
            writeJson(ORDERS_FILE, nextOrders);

            // Credit verified creator royalties (idempotent per orderId + hoodieId)
            const royalties = readJson(ROYALTIES_FILE, []);
            const users = readJson(USERS_FILE, DEFAULT_USERS);
            let usersChanged = false;
            let royaltiesChanged = false;

            for (const r of calc.royaltyEntries) {
              const alreadyCredited = royalties.some(
                (existing) => existing.orderId === newOrder.id && existing.hoodieId === r.hoodieId
              );
              if (alreadyCredited) continue;

              royalties.unshift({
                id: `roy-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                orderId: newOrder.id,
                hoodieId: r.hoodieId,
                hoodieTitle: r.hoodieTitle,
                buyerName: newOrder.customerName,
                creatorId: r.creatorId,
                creatorUsername: r.creatorUsername,
                creatorEmail: r.creatorEmail,
                quantity: r.quantity,
                saleAmount: r.saleAmount,
                royaltyPercent: r.royaltyPercent,
                earnedAmount: r.earnedAmount,
                createdAt: newOrder.createdAt,
              });
              royaltiesChanged = true;

              const idx = users.findIndex((u) => u.id === r.creatorId);
              if (idx >= 0) {
                users[idx] = {
                  ...users[idx],
                  balance: Number(((Number(users[idx].balance) || 0) + r.earnedAmount).toFixed(2)),
                  totalEarned: Number(((Number(users[idx].totalEarned) || 0) + r.earnedAmount).toFixed(2)),
                  designsSold: (Number(users[idx].designsSold) || 0) + r.quantity,
                };
              } else {
                users.unshift({
                  id: r.creatorId,
                  firstName: r.creatorUsername || 'Creator',
                  lastName: '',
                  username: r.creatorUsername || 'creator',
                  email: `${r.creatorId}@wavie.store`,
                  status: 'user',
                  roles: ['User'],
                  balance: r.earnedAmount,
                  totalEarned: r.earnedAmount,
                  designsSold: r.quantity,
                  createdAt: newOrder.createdAt,
                });
              }
              usersChanged = true;
            }
            if (royaltiesChanged) writeJson(ROYALTIES_FILE, royalties);
            if (usersChanged) writeJson(USERS_FILE, users);

            return sendJson(res, 201, {
              order: newOrder,
              orders: auth.isAdmin ? nextOrders : undefined,
              idempotentReplay: false,
            });
          } catch (orderErr) {
            if (orderErr instanceof OrderValidationError) {
              return sendJson(res, orderErr.status, { error: orderErr.message });
            }
            throw orderErr;
          }
        }

        if (resource === 'coupons') {
          const coupons = pgOn ? await dbListCoupons() : readJson(COUPONS_FILE, DEFAULT_COUPONS);
          if (action === 'delete') {
            if (pgOn) {
              const next = await dbDeleteCoupon(body.id);
              return sendJson(res, 200, { coupons: next });
            }
            const next = coupons.filter((c) => c.id !== body.id);
            writeJson(COUPONS_FILE, next);
            return sendJson(res, 200, { coupons: next });
          }
          if (action === 'toggle') {
            if (pgOn) {
              const next = await dbToggleCoupon(body.id);
              return sendJson(res, 200, { coupons: next });
            }
            const next = coupons.map((c) => (c.id === body.id ? { ...c, active: !c.active } : c));
            writeJson(COUPONS_FILE, next);
            return sendJson(res, 200, { coupons: next });
          }
          const code = String(body.code || '').trim().toUpperCase();
          if (!code) return sendJson(res, 400, { error: 'Coupon code is required' });
          if (coupons.some((c) => String(c.code).toUpperCase() === code)) {
            return sendJson(res, 409, { error: `Coupon "${code}" already exists` });
          }
          const rawAction = body.couponAction || {};
          const nowIso = new Date().toISOString();
          const newCoupon = {
            id: `cpn-${Date.now()}`,
            code,
            name: String(body.name || '').trim(),
            discountPercent: rawAction.type === 'percent' ? rawAction.percent : undefined,
            active: true,
            startsAt: body.startsAt || nowIso,
            endsAt: body.endsAt ?? null,
            action: rawAction,
            createdAt: nowIso,
          };
          if (pgOn) {
            const next = await dbCreateCoupon(newCoupon);
            return sendJson(res, 201, { coupon: newCoupon, coupons: next });
          }
          const next = [newCoupon, ...coupons];
          writeJson(COUPONS_FILE, next);
          return sendJson(res, 201, { coupon: newCoupon, coupons: next });
        }

        if (resource === 'pricing') {
          const nextPricing = { ...DEFAULT_PRICING, ...(body.pricing || {}) };
          if (pgOn) {
            await dbSavePricing(nextPricing);
          } else {
            writeJson(PRICING_FILE, nextPricing);
          }
          return sendJson(res, 200, { pricing: nextPricing });
        }
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
  });
}

function validateProductionEnvironment() {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
  if (!isProd) return;

  const missing = [];
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (!dbUrl || !/^postgres(ql)?:\/\//i.test(dbUrl)) {
    missing.push('DATABASE_URL (valid postgres:// or postgresql:// connection string)');
  }

  const hasNhostUrl = Boolean((process.env.EXPO_PUBLIC_NHOST_AUTH_URL || '').trim());
  const hasNhostParts = Boolean(
    (process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN || '').trim() &&
      (process.env.EXPO_PUBLIC_NHOST_REGION || '').trim()
  );
  if (!hasNhostUrl && !hasNhostParts) {
    missing.push('EXPO_PUBLIC_NHOST_AUTH_URL (or EXPO_PUBLIC_NHOST_SUBDOMAIN + EXPO_PUBLIC_NHOST_REGION)');
  }

  if (missing.length > 0) {
    console.error(
      `[Wavie API] FATAL: Missing required production environment variables:\n  - ${missing.join('\n  - ')}\nRefusing to start with ephemeral JSON storage in production.`
    );
    process.exit(1);
  }
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
  validateProductionEnvironment();

  if (hasDatabaseUrl()) {
    try {
      await initDb({
        defaultUsers: isProd ? [] : DEFAULT_USERS,
        defaultCoupons: DEFAULT_COUPONS,
        defaultPricing: DEFAULT_PRICING,
        storageRoot: STORAGE_ROOT,
      });
    } catch (err) {
      console.error('[Wavie API] FATAL: Failed to connect to PostgreSQL DATABASE_URL:', err);
      if (isProd) {
        process.exit(1);
      }
    }
  } else if (isProd) {
    console.error('[Wavie API] FATAL: Production requires persistent PostgreSQL storage (DATABASE_URL).');
    process.exit(1);
  }

  const server = createWavieServer();
  server.listen(PORT, '0.0.0.0', () => {
    const mode = isPostgresActive() ? 'PostgreSQL (persistent)' : 'local-file (dev only)';
    console.log(`[Wavie API] Listening on http://0.0.0.0:${PORT} · storage=${mode}`);
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  startServer();
}
