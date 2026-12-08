import { authenticateCloudRequest } from '@/utils/cloud-auth';
import { CloudProduct, CORS_HEADERS, getCloudStore } from '@/utils/cloud-store';
import { CouponAction, normalizeCoupon, validateCouponForCart } from '@/utils/coupons';
import { isUuid, nhostGetProductById } from '@/utils/nhost-cloud-db';
import { CREATOR_HOODIE_PRICE_EUR, PricingInput } from '@/utils/pricing';

function extractBearer(request: Request): string | null {
  const authorization = request.headers.get('authorization') || request.headers.get('Authorization');
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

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

      const rawIdemKey =
        request.headers.get('idempotency-key') ||
        request.headers.get('Idempotency-Key') ||
        (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : null);
      const idempotencyKey = rawIdemKey ? rawIdemKey.trim().slice(0, 128) : null;
      if (idempotencyKey) {
        const existing = store.orders.find((o) => o.idempotencyKey === idempotencyKey);
        if (existing) {
          if (existing.userId && existing.userId !== authRes.auth.userId && !authRes.auth.isAdmin) {
            return Response.json(
              { error: 'Idempotency key belongs to another user.' },
              { status: 403, headers: CORS_HEADERS }
            );
          }
          return Response.json(
            { order: existing, idempotentReplay: true },
            { status: 200, headers: CORS_HEADERS }
          );
        }
      }

      const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
      if (rawItems.length === 0) {
        return Response.json(
          { error: 'Order must contain at least one item.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const verifiedItems: Array<Record<string, unknown>> = [];
      let itemsSubtotal = 0;
      for (const raw of rawItems) {
        const pid = String(raw.id || '').trim();
        const qty = Number(raw.quantity);
        if (!pid || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          return Response.json({ error: `Invalid item or quantity for "${pid}".` }, { status: 400, headers: CORS_HEADERS });
        }
        let product: CloudProduct | null =
          store.products.find((p) => p.id === pid) ?? null;
        if (!product && isUuid(pid)) {
          const dbProduct = await nhostGetProductById(pid, extractBearer(request));
          if (!dbProduct.ok && !dbProduct.missingTable) {
            return Response.json(
              { error: `Could not load product "${pid}" from database: ${dbProduct.error}` },
              { status: 502, headers: CORS_HEADERS }
            );
          }
          if (dbProduct.ok) {
            product = dbProduct.data.products_by_pk;
          }
        }
        if (!product) {
          return Response.json({ error: `Product "${pid}" does not exist.` }, { status: 400, headers: CORS_HEADERS });
        }
        if (product.stock < qty) {
          return Response.json(
            { error: `Insufficient stock for "${product.title}" (available ${product.stock}).` },
            { status: 409, headers: CORS_HEADERS }
          );
        }
        const trustedPrice =
          product.creator_id || product.is_community_design === true
            ? CREATOR_HOODIE_PRICE_EUR
            : Number(Number(product.price).toFixed(2));
        itemsSubtotal = Number((itemsSubtotal + trustedPrice * qty).toFixed(2));
        verifiedItems.push({
          id: product.id,
          title: product.title,
          image: product.image,
          size: String(raw.size || 'M').trim().toUpperCase().slice(0, 6),
          quantity: qty,
          price: trustedPrice,
          creatorId: product.creator_id ?? null,
          creatorUsername: product.creator_username ?? null,
          creatorName: product.creator_name ?? null,
          royaltyPercent: product.is_community_design !== false && product.creator_id ? 10 : 0,
        });
      }

      const baseShipping = itemsSubtotal <= 0 || itemsSubtotal >= 200 ? 0 : 12;
      let effectiveShipping = baseShipping;
      let discountAmount = 0;
      let appliedCouponCode: string | null = null;
      let appliedCouponId: string | null = null;
      let giftName: string | null = null;

      const hasCouponReq = Boolean(body.couponId || (body.couponCode && String(body.couponCode).trim()));
      if (hasCouponReq) {
        const cleanCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
        const found = store.coupons.find(
          (c) => (body.couponId && c.id === body.couponId) || (cleanCode && c.code.toUpperCase() === cleanCode)
        );
        const check = validateCouponForCart({
          coupon: found,
          itemsSubtotal,
          shippingCost: baseShipping,
          userId: authRes.auth.userId,
        });
        if (!check.valid || !found) {
          return Response.json(
            { error: check.error || 'Invalid promo code.' },
            { status: 400, headers: CORS_HEADERS }
          );
        }
        appliedCouponId = found.id;
        appliedCouponCode = found.code;
        if (check.isFreeShipping) {
          effectiveShipping = 0;
          discountAmount = baseShipping;
        } else {
          discountAmount = Number(check.deduction.toFixed(2));
        }
        giftName = check.giftName ?? null;
      } else if (authRes.auth.roles.some((r) => r.toLowerCase() === 'vip')) {
        discountAmount = Number(((itemsSubtotal * 15) / 100).toFixed(2));
        appliedCouponCode = 'VIP15';
      }

      const serverTotal = Math.max(
        0,
        Number(
          (
            itemsSubtotal +
            effectiveShipping -
            (effectiveShipping === 0 && baseShipping > 0 && discountAmount === baseShipping ? 0 : discountAmount)
          ).toFixed(2)
        )
      );

      // Deduct stock & increment sales_count
      for (const item of verifiedItems) {
        const pIdx = store.products.findIndex((p) => p.id === String(item.id));
        if (pIdx >= 0) {
          store.products[pIdx] = {
            ...store.products[pIdx],
            stock: Math.max(0, store.products[pIdx].stock - Number(item.quantity)),
            sales_count: (store.products[pIdx].sales_count || 0) + Number(item.quantity),
          };
        }
      }

      // Redeem coupon
      if (appliedCouponId) {
        store.coupons = store.coupons.map((c) => {
          if (c.id !== appliedCouponId) return c;
          const usedByUsers = Array.isArray(c.action.usedByUsers) ? [...c.action.usedByUsers] : [];
          if (!usedByUsers.includes(authRes.auth.userId)) usedByUsers.push(authRes.auth.userId);
          return {
            ...c,
            action: { ...c.action, usedCount: (Number(c.action.usedCount) || 0) + 1, usedByUsers },
          };
        });
      }

      const newOrder = {
        id: `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
        userId: authRes.auth.userId,
        idempotencyKey,
        customerEmail: authRes.auth.email || `${authRes.auth.userId}@wavie.store`,
        customerName: String(body.customerName || authRes.auth.email?.split('@')[0] || 'Wavie Customer'),
        items: verifiedItems,
        total: serverTotal,
        shippingCost: effectiveShipping,
        discountAmount,
        couponCode: appliedCouponCode,
        giftName,
        status: 'Pending',
        paymentStatus: 'Unpaid',
        createdAt: new Date().toISOString(),
      };
      store.orders.unshift(newOrder);

      // Credit verified creator royalties from trusted product metadata
      for (const item of verifiedItems) {
        const creatorId = item.creatorId ? String(item.creatorId) : null;
        const royaltyPercent = Number(item.royaltyPercent) || 0;
        if (!creatorId || royaltyPercent <= 0) continue;
        const qty = Number(item.quantity);
        const saleAmount = Number((Number(item.price) * qty).toFixed(2));
        const earnedAmount = Number(((saleAmount * royaltyPercent) / 100).toFixed(2));
        if (earnedAmount <= 0) continue;

        store.royalties.unshift({
          id: `roy-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          orderId: newOrder.id,
          hoodieId: String(item.id),
          hoodieTitle: String(item.title),
          buyerName: newOrder.customerName,
          creatorId,
          creatorUsername: String(item.creatorUsername || 'creator'),
          creatorEmail: '',
          quantity: qty,
          saleAmount,
          royaltyPercent,
          earnedAmount,
          createdAt: newOrder.createdAt,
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
      }

      return Response.json(
        { order: newOrder, orders: authRes.auth.isAdmin ? store.orders : undefined, idempotentReplay: false },
        { status: 201, headers: CORS_HEADERS }
      );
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
