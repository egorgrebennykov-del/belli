// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path');

const DATA_DIR = path.resolve(process.cwd(), 'public', 'storage', 'admin');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const COUPONS_FILE = path.join(DATA_DIR, 'coupons.json');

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

const DEFAULT_COUPONS = [
  {
    id: 'cpn-wavie15',
    code: 'WAVIE15',
    discountPercent: 15,
    active: true,
    createdAt: '2026-11-28T10:00:00.000Z',
  },
  {
    id: 'cpn-drop25',
    code: 'DROP25',
    discountPercent: 25,
    active: true,
    createdAt: '2026-11-29T10:00:00.000Z',
  },
];

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const resource = url.searchParams.get('resource') || 'all';

    const users = readJson(USERS_FILE, DEFAULT_USERS);
    const orders = readJson(ORDERS_FILE, []);
    const coupons = readJson(COUPONS_FILE, DEFAULT_COUPONS);

    if (resource === 'users') return Response.json({ users });
    if (resource === 'orders') return Response.json({ orders });
    if (resource === 'coupons') return Response.json({ coupons });

    return Response.json({ users, orders, coupons });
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

      // Create new user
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
        couponCode: body.couponCode || null,
        status: 'Pending',
        createdAt: new Date().toISOString(),
      };
      const nextOrders = [newOrder, ...orders];
      writeJson(ORDERS_FILE, nextOrders);
      return Response.json({ order: newOrder, orders: nextOrders }, { status: 201 });
    }

    if (resource === 'coupons') {
      const coupons = readJson<Array<Record<string, unknown>>>(COUPONS_FILE, DEFAULT_COUPONS);
      if (action === 'delete') {
        const nextCoupons = coupons.filter((c) => c.id !== body.id);
        writeJson(COUPONS_FILE, nextCoupons);
        return Response.json({ coupons: nextCoupons });
      }

      const code = String(body.code || '')
        .trim()
        .toUpperCase();
      if (!code) {
        return Response.json({ error: 'Coupon code is required' }, { status: 400 });
      }
      const newCoupon = {
        id: `cpn-${Date.now()}`,
        code,
        discountPercent: Math.max(1, Math.min(90, Number(body.discountPercent) || 10)),
        active: true,
        createdAt: new Date().toISOString(),
      };
      const nextCoupons = [newCoupon, ...coupons];
      writeJson(COUPONS_FILE, nextCoupons);
      return Response.json({ coupon: newCoupon, coupons: nextCoupons }, { status: 201 });
    }

    return Response.json({ error: 'Unknown resource' }, { status: 400 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Privileged POST error' },
      { status: 500 }
    );
  }
}
