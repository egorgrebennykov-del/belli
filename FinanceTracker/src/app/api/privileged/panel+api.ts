import { CouponAction, normalizeCoupon, PromoCoupon } from '@/utils/coupons';
import { PricingInput, VERIFICATION_EXAMPLE_INPUT } from '@/utils/pricing';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path');

const DATA_DIR = path.resolve(process.cwd(), 'public', 'storage', 'admin');
const HOODIES_DIR = path.resolve(process.cwd(), 'public', 'storage', 'hoodies');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const COUPONS_FILE = path.join(DATA_DIR, 'coupons.json');
const PRICING_FILE = path.join(DATA_DIR, 'pricing.json');
const ROYALTIES_FILE = path.join(DATA_DIR, 'royalties.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJson<T>(filePath: string, seed: T): T {
  ensureDir();
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return seed;
  }
}

function writeJson(filePath: string, data: unknown) {
  ensureDir();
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
    createdAt: '2026-11-29T12:00:00.000Z',
  },
];

const DEFAULT_COUPONS: PromoCoupon[] = [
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

function readNormalizedCoupons(): PromoCoupon[] {
  const raw = readJson<Array<Partial<PromoCoupon> & { id: string; code: string }>>(
    COUPONS_FILE,
    DEFAULT_COUPONS
  );
  return raw.map((c) => normalizeCoupon(c));
}

function redeemCouponInStorage(couponId?: string | null, couponCode?: string | null, userId?: string | null) {
  if (!couponId && !couponCode) return;
  const coupons = readNormalizedCoupons();
  const normalizedCode = couponCode ? couponCode.trim().toUpperCase() : null;
  let changed = false;

  const nextCoupons = coupons.map((c) => {
    const matches = (couponId && c.id === couponId) || (normalizedCode && c.code === normalizedCode);
    if (!matches) return c;
    changed = true;
    const usedByUsers = Array.isArray(c.action.usedByUsers) ? [...c.action.usedByUsers] : [];
    if (userId && !usedByUsers.includes(userId)) {
      usedByUsers.push(userId);
    }
    return {
      ...c,
      action: {
        ...c.action,
        usedCount: (Number(c.action.usedCount) || 0) + 1,
        usedByUsers,
      },
    };
  });

  if (changed) {
    writeJson(COUPONS_FILE, nextCoupons);
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const resource = url.searchParams.get('resource') || 'all';

    const users = readJson<Array<Record<string, unknown>>>(USERS_FILE, DEFAULT_USERS);
    const orders = readJson(ORDERS_FILE, []);
    const coupons = readNormalizedCoupons();
    const pricing = readJson<PricingInput>(PRICING_FILE, VERIFICATION_EXAMPLE_INPUT);
    const royalties = readJson<Array<Record<string, unknown>>>(ROYALTIES_FILE, []);

    if (resource === 'users') return Response.json({ users });
    if (resource === 'orders') return Response.json({ orders });
    if (resource === 'coupons') return Response.json({ coupons });
    if (resource === 'pricing') return Response.json({ pricing });
    if (resource === 'royalties') return Response.json({ royalties });
    if (resource === 'wallet') {
      const userId = url.searchParams.get('userId') || '';
      const email = (url.searchParams.get('email') || '').toLowerCase();
      const matchedUser = users.find(
        (u) =>
          (userId && u.id === userId) ||
          (email && String(u.email || '').toLowerCase() === email)
      );
      const userPayouts = royalties.filter(
        (r) =>
          (userId && r.creatorId === userId) ||
          (email && String(r.creatorEmail || '').toLowerCase() === email)
      );
      const computedEarned = userPayouts.reduce((sum, r) => sum + (Number(r.earnedAmount) || 0), 0);
      const computedSold = userPayouts.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);

      return Response.json({
        wallet: {
          balance: Number(matchedUser?.balance ?? computedEarned) || 0,
          totalEarned: Number(matchedUser?.totalEarned ?? computedEarned) || 0,
          designsSold: Number(matchedUser?.designsSold ?? computedSold) || 0,
          payouts: userPayouts,
        },
      });
    }

    return Response.json({ users, orders, coupons, pricing, royalties });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Privileged GET error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { resource, action } = body as { resource: string; action?: string };

    if (resource === 'users') {
      const users = readJson<Array<Record<string, unknown>>>(USERS_FILE, DEFAULT_USERS);

      if (action === 'update') {
        const nextUsers = users.map((u) => {
          if (u.id !== body.id) return u;
          const nextStatus = body.status ?? u.status;
          const nextRoles =
            nextStatus === 'privileged'
              ? Array.from(new Set(['VIP', ...(body.roles ?? (u.roles as string[]) ?? [])])).filter(
                  (r) => r !== 'User'
                )
              : ['User'];
          return { ...u, status: nextStatus, roles: nextRoles };
        });
        writeJson(USERS_FILE, nextUsers);
        return Response.json({ users: nextUsers });
      }

      if (action === 'delete') {
        const nextUsers = users.filter((u) => u.id !== body.id);
        writeJson(USERS_FILE, nextUsers);
        return Response.json({ users: nextUsers });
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
        createdAt: new Date().toISOString(),
      };
      const nextUsers = [newUser, ...users];
      writeJson(USERS_FILE, nextUsers);
      return Response.json({ user: newUser, users: nextUsers }, { status: 201 });
    }

    if (resource === 'orders') {
      const orders = readJson<Array<Record<string, unknown>>>(ORDERS_FILE, []);
      if (action === 'update-status') {
        const nextOrders = orders.map((o) =>
          o.id === body.id ? { ...o, status: body.status } : o
        );
        writeJson(ORDERS_FILE, nextOrders);
        return Response.json({ orders: nextOrders });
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
        createdAt: new Date().toISOString(),
      };
      const nextOrders = [newOrder, ...orders];
      writeJson(ORDERS_FILE, nextOrders);

      // Automatically redeem the applied coupon (increment usedCount & track userId)
      if (body.couponId || body.couponCode) {
        redeemCouponInStorage(body.couponId, body.couponCode, body.userId);
      }

      // Credit creator royalties for every community-designed hoodie in this order
      const orderItems = Array.isArray(body.items) ? body.items : [];
      const royalties = readJson<Array<Record<string, unknown>>>(ROYALTIES_FILE, []);
      const users = readJson<Array<Record<string, unknown>>>(USERS_FILE, DEFAULT_USERS);
      let usersChanged = false;
      let royaltiesChanged = false;

      for (const item of orderItems) {
        const creatorId = item.creatorId ? String(item.creatorId) : null;
        const royaltyPercent = Number(item.royaltyPercent) || 0;
        if (!creatorId || royaltyPercent <= 0) continue;

        const qty = Math.max(1, Number(item.quantity) || 1);
        const saleAmount = Number((Number(item.price) * qty).toFixed(2));
        const earnedAmount = Number(((saleAmount * royaltyPercent) / 100).toFixed(2));
        if (earnedAmount <= 0) continue;

        const payout = {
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
        };
        royalties.unshift(payout);
        royaltiesChanged = true;

        // Credit creator balance in users.json (create record if user registered via Nhost)
        const idx = users.findIndex((u) => u.id === creatorId);
        if (idx >= 0) {
          users[idx] = {
            ...users[idx],
            balance: Number(((Number(users[idx].balance) || 0) + earnedAmount).toFixed(2)),
            totalEarned: Number(((Number(users[idx].totalEarned) || 0) + earnedAmount).toFixed(2)),
            designsSold: (Number(users[idx].designsSold) || 0) + qty,
          };
          usersChanged = true;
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
          usersChanged = true;
        }

        // Increment sales_count in the hoodie's metadata.json
        if (item.id && String(item.id).startsWith('custom-')) {
          const metaPath = path.join(HOODIES_DIR, String(item.id), 'metadata.json');
          if (fs.existsSync(metaPath)) {
            try {
              const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
              meta.sales_count = (Number(meta.sales_count) || 0) + qty;
              fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
            } catch {
              // skip metadata update failure
            }
          }
        }
      }

      if (royaltiesChanged) writeJson(ROYALTIES_FILE, royalties);
      if (usersChanged) writeJson(USERS_FILE, users);

      return Response.json({ order: newOrder, orders: nextOrders }, { status: 201 });
    }

    if (resource === 'coupons') {
      const coupons = readNormalizedCoupons();

      if (action === 'delete') {
        const nextCoupons = coupons.filter((c) => c.id !== body.id);
        writeJson(COUPONS_FILE, nextCoupons);
        return Response.json({ coupons: nextCoupons });
      }

      if (action === 'toggle') {
        const nextCoupons = coupons.map((c) =>
          c.id === body.id ? { ...c, active: !c.active } : c
        );
        writeJson(COUPONS_FILE, nextCoupons);
        return Response.json({ coupons: nextCoupons });
      }

      if (action === 'redeem') {
        redeemCouponInStorage(body.id, body.code, body.userId);
        return Response.json({ coupons: readNormalizedCoupons() });
      }

      const code = String(body.code || '')
        .trim()
        .toUpperCase();
      if (!code) {
        return Response.json({ error: 'Coupon code is required' }, { status: 400 });
      }
      if (coupons.some((c) => c.code === code)) {
        return Response.json({ error: `Coupon "${code}" already exists` }, { status: 409 });
      }

      const rawAction = (body.couponAction || body.actionPayload || {}) as Partial<CouponAction>;
      const couponType = rawAction.type || 'percent';
      const usageType = rawAction.usageType || 'unlimited';
      const maxUses =
        usageType === 'single'
          ? 1
          : usageType === 'limited'
            ? Math.max(1, Number(rawAction.maxUses) || 1)
            : null;

      const builtAction: CouponAction = {
        type: couponType,
        applyScope:
          couponType === 'percent' || couponType === 'fixed'
            ? rawAction.applyScope || 'without_shipping'
            : 'without_shipping',
        applyToShipping:
          (couponType === 'percent' || couponType === 'fixed') &&
          (rawAction.applyScope === 'with_shipping' || Boolean(rawAction.applyToShipping)),
        percent:
          couponType === 'percent'
            ? Math.max(1, Math.min(100, Number(rawAction.percent ?? body.discountPercent) || 10))
            : undefined,
        amount:
          couponType === 'fixed' ? Math.max(1, Number(rawAction.amount) || 5) : undefined,
        minAmount:
          rawAction.minAmount != null && Number(rawAction.minAmount) > 0
            ? Number(rawAction.minAmount)
            : undefined,
        maxAmount:
          (couponType === 'percent' || couponType === 'fixed') &&
          rawAction.maxAmount != null &&
          Number(rawAction.maxAmount) > 0
            ? Number(rawAction.maxAmount)
            : undefined,
        usageType,
        maxUses,
        usedCount: 0,
        usedByUsers: [],
        gift:
          couponType === 'gift'
            ? { name: String(rawAction.gift?.name || 'Wavie Bonus Gift').trim() }
            : undefined,
        target: {
          applyToAll: rawAction.target?.applyToAll !== false,
          userIds:
            rawAction.target?.applyToAll === false && Array.isArray(rawAction.target?.userIds)
              ? rawAction.target.userIds
              : [],
        },
      };

      const nowIso = new Date().toISOString();
      const newCoupon: PromoCoupon = {
        id: `cpn-${Date.now()}`,
        code,
        name: String(body.name || '').trim(),
        discountPercent: builtAction.type === 'percent' ? builtAction.percent : undefined,
        active: true,
        startsAt: body.startsAt || nowIso,
        endsAt: body.endsAt ?? null,
        action: builtAction,
        createdAt: nowIso,
      };

      const nextCoupons = [newCoupon, ...coupons];
      writeJson(COUPONS_FILE, nextCoupons);
      return Response.json({ coupon: newCoupon, coupons: nextCoupons }, { status: 201 });
    }

    if (resource === 'pricing') {
      const nextPricing: PricingInput = {
        ...VERIFICATION_EXAMPLE_INPUT,
        ...(body.pricing || {}),
      };
      writeJson(PRICING_FILE, nextPricing);
      return Response.json({ pricing: nextPricing });
    }

    return Response.json({ error: 'Unknown resource' }, { status: 400 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Privileged POST error' },
      { status: 500 }
    );
  }
}
