import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    id: 'test_vip_1',
    firstName: 'Test',
    lastName: 'VIP',
    username: 'test_vip_1',
    email: 'test_vip_1@wavie.store',
    status: 'privileged',
    roles: ['VIP', 'Developer'],
    balance: 0,
    totalEarned: 0,
    designsSold: 0,
    createdAt: '2026-11-28T10:00:00.000Z',
  },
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
  {
    id: 'usr-demo-user',
    firstName: 'Mia',
    lastName: 'Street',
    username: 'mia_street',
    email: 'mia@wavie.store',
    status: 'user',
    roles: ['User'],
    balance: 0,
    totalEarned: 0,
    designsSold: 0,
    createdAt: '2026-11-29T12:00:00.000Z',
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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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
      return sendJson(res, 200, { ok: true, service: 'wavie-api', timestamp: new Date().toISOString() });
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
      const target = url.searchParams.get('url');
      if (!target || !/^https?:\/\//i.test(target)) {
        return sendJson(res, 400, { error: 'Invalid url parameter' });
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

    // Static storage files (/storage/hoodies/...)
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
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    // HOODIES STORAGE API
    if (pathname === '/api/storage/hoodies') {
      ensureDir(STORAGE_ROOT);

      if (req.method === 'GET') {
        const singleId = url.searchParams.get('id');
        const entries = fs.readdirSync(STORAGE_ROOT, { withFileTypes: true });
        const products = [];
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const metaPath = path.join(STORAGE_ROOT, entry.name, 'metadata.json');
          if (!fs.existsSync(metaPath)) continue;
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
            if (meta.image && meta.image.startsWith('/storage/')) {
              meta.image = `${reqOrigin}${meta.image}`;
            }
            if (singleId && meta.id === singleId) {
              return sendJson(res, 200, { product: meta });
            }
            products.push(meta);
          } catch {
            // skip invalid
          }
        }
        if (singleId) return sendJson(res, 404, { product: null });
        products.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
        return sendJson(res, 200, { products });
      }

      if (req.method === 'POST') {
        const body = await readBody(req);
        const designId = `custom-${Date.now()}`;
        const designDir = path.join(STORAGE_ROOT, designId);
        fs.mkdirSync(designDir, { recursive: true });

        let hoodiePublicPath = `/storage/hoodies/${designId}/hoodie.png`;
        const hoodieOutPath = path.join(designDir, 'hoodie.png');
        if (body.hoodieImageBase64) {
          const clean = String(body.hoodieImageBase64).replace(/^data:image\/[\w+.-]+;base64,/, '');
          fs.writeFileSync(hoodieOutPath, Buffer.from(clean, 'base64'));
        } else {
          // Server-side render (e.g. saved from iOS/Android Expo Go or fallback when Web canvas was unavailable)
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
          if (!fs.existsSync(hoodieOutPath)) {
            hoodiePublicPath = `/mockups/hoodie-${specData.print_side}-cutout.png`;
          }
        }

        let artworkPublicPath = null;
        if (body.artworkBase64) {
          const clean = String(body.artworkBase64).replace(/^data:image\/[\w+.-]+;base64,/, '');
          fs.writeFileSync(path.join(designDir, 'artwork.png'), Buffer.from(clean, 'base64'));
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
          creator_id: body.creator_id ?? null,
          creator_username: body.creator_username ?? 'community',
          creator_name: body.creator_name ?? 'Wavie Creator',
          royalty_percent: body.is_community_design !== false ? 10 : 0,
          is_community_design: body.is_community_design !== false,
          sales_count: 0,
          created_at: new Date().toISOString(),
        };

        fs.writeFileSync(path.join(designDir, 'metadata.json'), JSON.stringify(record, null, 2), 'utf8');
        const responseProduct = {
          ...record,
          image: record.image.startsWith('/storage/')
            ? `${reqOrigin}${record.image}`
            : record.image,
        };
        return sendJson(res, 201, {
          product: responseProduct,
          storageFolder: `public/storage/hoodies/${designId}`,
        });
      }

      if (req.method === 'PATCH' || req.method === 'PUT') {
        const body = await readBody(req);
        const id = url.searchParams.get('id') || body.id;
        if (!id || !String(id).startsWith('custom-')) {
          return sendJson(res, 400, { error: 'Valid custom hoodie id is required' });
        }
        const metaPath = path.join(STORAGE_ROOT, path.basename(String(id)), 'metadata.json');
        if (!fs.existsSync(metaPath)) {
          return sendJson(res, 404, { error: 'Hoodie not found' });
        }
        const existing = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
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
        const responseProduct = {
          ...updated,
          image:
            updated.image && (updated.image.startsWith('/storage/') || updated.image.startsWith('/mockups/'))
              ? `${reqOrigin}${updated.image}`
              : updated.image,
        };
        return sendJson(res, 200, { product: responseProduct });
      }

      if (req.method === 'DELETE') {
        const id = url.searchParams.get('id');
        if (!id || !id.startsWith('custom-')) return sendJson(res, 400, { error: 'Invalid id' });
        const dir = path.join(STORAGE_ROOT, path.basename(id));
        if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
        return sendJson(res, 200, { deleted: true });
      }
    }

    // PRIVILEGED PANEL API
    if (pathname === '/api/privileged/panel') {
      if (req.method === 'GET') {
        const resource = url.searchParams.get('resource') || 'all';
        const users = readJson(USERS_FILE, DEFAULT_USERS);
        const orders = readJson(ORDERS_FILE, []);
        const coupons = readJson(COUPONS_FILE, DEFAULT_COUPONS);
        const pricing = readJson(PRICING_FILE, DEFAULT_PRICING);
        const royalties = readJson(ROYALTIES_FILE, []);

        if (resource === 'users') return sendJson(res, 200, { users });
        if (resource === 'orders') return sendJson(res, 200, { orders });
        if (resource === 'coupons') return sendJson(res, 200, { coupons });
        if (resource === 'pricing') return sendJson(res, 200, { pricing });
        if (resource === 'royalties') return sendJson(res, 200, { royalties });
        if (resource === 'wallet') {
          const userId = url.searchParams.get('userId') || '';
          const email = (url.searchParams.get('email') || '').toLowerCase();
          const matchedUser = users.find(
            (u) => (userId && u.id === userId) || (email && String(u.email || '').toLowerCase() === email)
          );
          const userPayouts = royalties.filter(
            (r) =>
              (userId && r.creatorId === userId) ||
              (email && String(r.creatorEmail || '').toLowerCase() === email)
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
        return sendJson(res, 200, { users, orders, coupons, pricing, royalties });
      }

      if (req.method === 'POST') {
        const body = await readBody(req);
        const { resource, action } = body;

        if (resource === 'users') {
          const users = readJson(USERS_FILE, DEFAULT_USERS);
          if (action === 'update') {
            const nextUsers = users.map((u) => {
              if (u.id !== body.id) return u;
              const nextStatus = body.status ?? u.status;
              const nextRoles =
                nextStatus === 'privileged'
                  ? Array.from(new Set(['VIP', ...(body.roles ?? u.roles ?? [])])).filter(
                      (r) => r !== 'User'
                    )
                  : ['User'];
              return { ...u, status: nextStatus, roles: nextRoles };
            });
            writeJson(USERS_FILE, nextUsers);
            return sendJson(res, 200, { users: nextUsers });
          }
          if (action === 'delete') {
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
          const nextUsers = [newUser, ...users];
          writeJson(USERS_FILE, nextUsers);
          return sendJson(res, 201, { user: newUser, users: nextUsers });
        }

        if (resource === 'orders') {
          const orders = readJson(ORDERS_FILE, []);
          if (action === 'update-status') {
            const nextOrders = orders.map((o) =>
              o.id === body.id ? { ...o, status: body.status } : o
            );
            writeJson(ORDERS_FILE, nextOrders);
            return sendJson(res, 200, { orders: nextOrders });
          }
          const newOrder = {
            id: `ORD-${Date.now().toString().slice(-6)}`,
            customerEmail: body.customerEmail || 'guest@wavie.store',
            customerName: body.customerName || 'Guest Customer',
            items: body.items ?? [],
            total: Number(body.total) || 0,
            shippingCost: Number(body.shippingCost) || 0,
            discountAmount: Number(body.discountAmount) || 0,
            couponCode: body.couponCode || null,
            giftName: body.giftName || null,
            status: 'Pending',
            paymentStatus: 'Unpaid',
            createdAt: new Date().toISOString(),
          };
          const nextOrders = [newOrder, ...orders];
          writeJson(ORDERS_FILE, nextOrders);

          if (body.couponId || body.couponCode) {
            redeemCouponInStorage(body.couponId, body.couponCode, body.userId);
          }

          // Credit creator royalties
          const orderItems = Array.isArray(body.items) ? body.items : [];
          const royalties = readJson(ROYALTIES_FILE, []);
          const users = readJson(USERS_FILE, DEFAULT_USERS);
          let usersChanged = false;
          let royaltiesChanged = false;

          for (const item of orderItems) {
            const creatorId = item.creatorId ? String(item.creatorId) : null;
            const royaltyPercent = Number(item.royaltyPercent) > 0 ? 10 : 0;
            if (!creatorId || royaltyPercent <= 0) continue;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const saleAmount = Number((Number(item.price) * qty).toFixed(2));
            const earnedAmount = Number(((saleAmount * royaltyPercent) / 100).toFixed(2));
            if (earnedAmount <= 0) continue;

            royalties.unshift({
              id: `roy-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              orderId: newOrder.id,
              hoodieId: String(item.id || ''),
              hoodieTitle: String(item.title || 'Custom Hoodie'),
              buyerName: newOrder.customerName,
              creatorId,
              creatorUsername: String(item.creatorUsername || 'creator'),
              creatorEmail: String(item.creatorEmail || ''),
              quantity: qty,
              saleAmount,
              royaltyPercent,
              earnedAmount,
              createdAt: new Date().toISOString(),
            });
            royaltiesChanged = true;

            const idx = users.findIndex((u) => u.id === creatorId);
            if (idx >= 0) {
              users[idx] = {
                ...users[idx],
                balance: Number(((Number(users[idx].balance) || 0) + earnedAmount).toFixed(2)),
                totalEarned: Number(((Number(users[idx].totalEarned) || 0) + earnedAmount).toFixed(2)),
                designsSold: (Number(users[idx].designsSold) || 0) + qty,
              };
            } else {
              users.unshift({
                id: creatorId,
                firstName: String(item.creatorName || item.creatorUsername || 'Creator'),
                lastName: '',
                username: String(item.creatorUsername || 'creator'),
                email: String(item.creatorEmail || `${creatorId}@wavie.store`),
                status: 'user',
                roles: ['User'],
                balance: earnedAmount,
                totalEarned: earnedAmount,
                designsSold: qty,
                createdAt: new Date().toISOString(),
              });
            }
            usersChanged = true;

            if (item.id && String(item.id).startsWith('custom-')) {
              const metaPath = path.join(STORAGE_ROOT, path.basename(String(item.id)), 'metadata.json');
              if (fs.existsSync(metaPath)) {
                try {
                  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
                  meta.sales_count = (Number(meta.sales_count) || 0) + qty;
                  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
                } catch {
                  // skip
                }
              }
            }
          }
          if (royaltiesChanged) writeJson(ROYALTIES_FILE, royalties);
          if (usersChanged) writeJson(USERS_FILE, users);

          return sendJson(res, 201, { order: newOrder, orders: nextOrders });
        }

        if (resource === 'coupons') {
          const coupons = readJson(COUPONS_FILE, DEFAULT_COUPONS);
          if (action === 'delete') {
            const next = coupons.filter((c) => c.id !== body.id);
            writeJson(COUPONS_FILE, next);
            return sendJson(res, 200, { coupons: next });
          }
          if (action === 'toggle') {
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
          const next = [newCoupon, ...coupons];
          writeJson(COUPONS_FILE, next);
          return sendJson(res, 201, { coupon: newCoupon, coupons: next });
        }

        if (resource === 'pricing') {
          const nextPricing = { ...DEFAULT_PRICING, ...(body.pricing || {}) };
          writeJson(PRICING_FILE, nextPricing);
          return sendJson(res, 200, { pricing: nextPricing });
        }
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Wavie API] Listening on http://0.0.0.0:${PORT}`);
});
