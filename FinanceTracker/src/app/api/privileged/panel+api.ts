import { authenticateCloudRequest } from '@/utils/cloud-auth';
import { CORS_HEADERS, getCloudStore } from '@/utils/cloud-store';
import { CouponAction, normalizeCoupon } from '@/utils/coupons';
import { PricingInput } from '@/utils/pricing';

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const resource = url.searchParams.get('resource') || 'all';
    const store = getCloudStore();

    const isSelfOrCheckoutRead = resource === 'wallet' || resource === 'coupons';
    const authRes = await authenticateCloudRequest(request, {
      users: store.users,
      requireAdmin: !isSelfOrCheckoutRead,
    });
    if (!authRes.ok) {
      return Response.json({ error: authRes.error }, { status: authRes.status, headers: CORS_HEADERS });
    }
    const { auth } = authRes;

    if (resource === 'coupons') {
      if (auth.isAdmin) {
        return Response.json({ coupons: store.coupons }, { headers: CORS_HEADERS });
      }
      const visible = store.coupons.filter((c) => {
        if (!c.active) return false;
        const target = c.action?.target;
        if (!target || target.applyToAll !== false) return true;
        return Array.isArray(target.userIds) && target.userIds.includes(auth.userId);
      });
      return Response.json({ coupons: visible }, { headers: CORS_HEADERS });
    }

    if (resource === 'wallet') {
      const targetUserId = auth.isAdmin ? url.searchParams.get('userId') || auth.userId : auth.userId;
      const targetEmail = (
        auth.isAdmin ? url.searchParams.get('email') || auth.email || '' : auth.email || ''
      ).toLowerCase();
      const matchedUser = store.users.find(
        (u) => (targetUserId && u.id === targetUserId) || (targetEmail && u.email.toLowerCase() === targetEmail)
      );
      const userPayouts = store.royalties.filter(
        (r) => (targetUserId && r.creatorId === targetUserId) || (targetEmail && r.creatorEmail.toLowerCase() === targetEmail)
      );
      const computedEarned = userPayouts.reduce((sum, r) => sum + (Number(r.earnedAmount) || 0), 0);
      const computedSold = userPayouts.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
      return Response.json(
        {
          wallet: {
            balance: Number(matchedUser?.balance ?? computedEarned) || 0,
            totalEarned: Number(matchedUser?.totalEarned ?? computedEarned) || 0,
            designsSold: Number(matchedUser?.designsSold ?? computedSold) || 0,
            payouts: userPayouts,
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (resource === 'users') return Response.json({ users: store.users }, { headers: CORS_HEADERS });
    if (resource === 'orders') return Response.json({ orders: store.orders }, { headers: CORS_HEADERS });
    if (resource === 'pricing') return Response.json({ pricing: store.pricing }, { headers: CORS_HEADERS });
    if (resource === 'royalties') return Response.json({ royalties: store.royalties }, { headers: CORS_HEADERS });

    return Response.json(
      {
        users: store.users,
        orders: store.orders,
        coupons: store.coupons,
        pricing: store.pricing,
        royalties: store.royalties,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Panel read error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const resource = String(body.resource || '');
    const action = String(body.action || '');
    const store = getCloudStore();

    const isCustomerOrderCreate = resource === 'orders' && action !== 'update-status';
    const authRes = await authenticateCloudRequest(request, {
      users: store.users,
      requireAdmin: !isCustomerOrderCreate,
    });
    if (!authRes.ok) {
      return Response.json({ error: authRes.error }, { status: authRes.status, headers: CORS_HEADERS });
    }

    if (resource === 'users') {
      if (action === 'update') {
        store.users = store.users.map((u) => {
          if (u.id !== body.id) return u;
          const nextStatus = (body.status as 'user' | 'privileged') ?? u.status;
          const rawRoles = Array.isArray(body.roles) ? (body.roles as string[]) : u.roles;
          const nextRoles =
            nextStatus === 'privileged'
              ? Array.from(new Set(['VIP', ...rawRoles])).filter((r) => r !== 'User')
              : ['User'];
          return { ...u, status: nextStatus, roles: nextRoles };
        });
        return Response.json({ users: store.users }, { headers: CORS_HEADERS });
      }
      if (action === 'delete') {
        store.users = store.users.filter((u) => u.id !== body.id);
        return Response.json({ users: store.users }, { headers: CORS_HEADERS });
      }
      const isPriv = body.status === 'privileged';
      const rawRoles = Array.isArray(body.roles) ? (body.roles as string[]) : [];
      const newUser = {
        id: `usr-${Date.now()}`,
        firstName: String(body.firstName || 'New').trim(),
        lastName: String(body.lastName || 'Member').trim(),
        username: String(body.username || String(body.email || '').split('@')[0] || 'member').trim(),
        email: String(body.email || '').trim().toLowerCase(),
        status: (isPriv ? 'privileged' : 'user') as 'user' | 'privileged',
        roles: isPriv ? Array.from(new Set(['VIP', ...rawRoles])).filter((r) => r !== 'User') : ['User'],
        balance: 0,
        totalEarned: 0,
        designsSold: 0,
        createdAt: new Date().toISOString(),
      };
      store.users.unshift(newUser);
      return Response.json({ user: newUser, users: store.users }, { status: 201, headers: CORS_HEADERS });
    }

    if (resource === 'orders') {
      if (action === 'update-status') {
        store.orders = store.orders.map((o) =>
          o.id === body.id ? { ...o, status: String(body.status || o.status) } : o
        );
        return Response.json({ orders: store.orders }, { headers: CORS_HEADERS });
      }
      const newOrder = {
        id: `ORD-${Date.now().toString().slice(-6)}`,
        customerEmail: String(body.customerEmail || 'guest@wavie.store'),
        customerName: String(body.customerName || 'Guest Customer'),
        items: Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [],
        total: Number(body.total) || 0,
        shippingCost: Number(body.shippingCost) || 0,
        discountAmount: Number(body.discountAmount) || 0,
        couponCode: body.couponCode ? String(body.couponCode) : null,
        giftName: body.giftName ? String(body.giftName) : null,
        status: 'Pending',
        paymentStatus: 'Unpaid',
        createdAt: new Date().toISOString(),
      };
      store.orders.unshift(newOrder);

      // Redeem coupon if present
      if (body.couponId || body.couponCode) {
        const code = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
        store.coupons = store.coupons.map((c) => {
          if (!((body.couponId && c.id === body.couponId) || (code && c.code.toUpperCase() === code))) {
            return c;
          }
          const usedByUsers = Array.isArray(c.action.usedByUsers) ? [...c.action.usedByUsers] : [];
          if (body.userId && !usedByUsers.includes(String(body.userId))) {
            usedByUsers.push(String(body.userId));
          }
          return {
            ...c,
            action: { ...c.action, usedCount: (Number(c.action.usedCount) || 0) + 1, usedByUsers },
          };
        });
      }

      // Credit fixed 10% creator royalties
      for (const item of newOrder.items) {
        const creatorId = item.creatorId ? String(item.creatorId) : null;
        const royaltyPercent = Number(item.royaltyPercent) > 0 ? 10 : 0;
        if (!creatorId || royaltyPercent <= 0) continue;
        const qty = Math.max(1, Number(item.quantity) || 1);
        const saleAmount = Number((Number(item.price) * qty).toFixed(2));
        const earnedAmount = Number(((saleAmount * royaltyPercent) / 100).toFixed(2));
        if (earnedAmount <= 0) continue;

        store.royalties.unshift({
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

        const uIdx = store.users.findIndex((u) => u.id === creatorId);
        if (uIdx >= 0) {
          store.users[uIdx] = {
            ...store.users[uIdx],
            balance: Number((store.users[uIdx].balance + earnedAmount).toFixed(2)),
            totalEarned: Number((store.users[uIdx].totalEarned + earnedAmount).toFixed(2)),
            designsSold: store.users[uIdx].designsSold + qty,
          };
        }

        const pIdx = store.products.findIndex((p) => p.id === String(item.id || ''));
        if (pIdx >= 0) {
          store.products[pIdx] = {
            ...store.products[pIdx],
            sales_count: (store.products[pIdx].sales_count || 0) + qty,
          };
        }
      }

      return Response.json({ order: newOrder, orders: store.orders }, { status: 201, headers: CORS_HEADERS });
    }

    if (resource === 'coupons') {
      if (action === 'delete') {
        store.coupons = store.coupons.filter((c) => c.id !== body.id);
        return Response.json({ coupons: store.coupons }, { headers: CORS_HEADERS });
      }
      if (action === 'toggle') {
        store.coupons = store.coupons.map((c) => (c.id === body.id ? { ...c, active: !c.active } : c));
        return Response.json({ coupons: store.coupons }, { headers: CORS_HEADERS });
      }
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) {
        return Response.json({ error: 'Coupon code is required' }, { status: 400, headers: CORS_HEADERS });
      }
      if (store.coupons.some((c) => c.code.toUpperCase() === code)) {
        return Response.json({ error: `Coupon "${code}" already exists` }, { status: 409, headers: CORS_HEADERS });
      }
      const rawAction = (body.couponAction || {}) as CouponAction;
      const nowIso = new Date().toISOString();
      const newCoupon = normalizeCoupon({
        id: `cpn-${Date.now()}`,
        code,
        name: String(body.name || '').trim(),
        discountPercent: rawAction.type === 'percent' ? rawAction.percent : undefined,
        active: true,
        startsAt: String(body.startsAt || nowIso),
        endsAt: body.endsAt ? String(body.endsAt) : null,
        action: rawAction,
        createdAt: nowIso,
      });
      store.coupons.unshift(newCoupon);
      return Response.json({ coupon: newCoupon, coupons: store.coupons }, { status: 201, headers: CORS_HEADERS });
    }

    if (resource === 'pricing') {
      store.pricing = { ...store.pricing, ...((body.pricing as Partial<PricingInput>) || {}) };
      return Response.json({ pricing: store.pricing }, { headers: CORS_HEADERS });
    }

    return Response.json({ error: 'Unknown resource' }, { status: 400, headers: CORS_HEADERS });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Panel write error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
