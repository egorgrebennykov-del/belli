const BASE_SHIPPING = 12;
const FREE_SHIPPING_THRESHOLD = 200;

export class OrderValidationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

/**
 * Validates and evaluates a server-stored coupon against the server-computed subtotal & shipping.
 * Throws OrderValidationError(400|403|409) if invalid, inactive, expired, exhausted, or unauthorized.
 */
export function evaluateServerCoupon({ coupon, itemsSubtotal, baseShipping, userId }) {
  if (!coupon) {
    throw new OrderValidationError(400, 'Promo code does not exist.');
  }
  if (!coupon.active) {
    throw new OrderValidationError(400, `Coupon "${coupon.code}" is currently inactive.`);
  }

  const now = Date.now();
  const startsAt = coupon.startsAt || coupon.starts_at;
  const endsAt = coupon.endsAt ?? coupon.ends_at ?? null;
  if (startsAt && now < new Date(startsAt).getTime()) {
    throw new OrderValidationError(400, `Coupon "${coupon.code}" is not active yet.`);
  }
  if (endsAt && now > new Date(endsAt).getTime()) {
    throw new OrderValidationError(400, `Coupon "${coupon.code}" has expired.`);
  }

  const act = coupon.action || {};
  const target = act.target;
  if (target && target.applyToAll === false) {
    const allowedIds = Array.isArray(target.userIds) ? target.userIds : [];
    if (!userId || !allowedIds.includes(userId)) {
      throw new OrderValidationError(403, `Coupon "${coupon.code}" is not available for your account.`);
    }
  }

  const usedCount = Number(act.usedCount) || 0;
  const usedByUsers = Array.isArray(act.usedByUsers) ? act.usedByUsers : [];
  if (act.usageType === 'single_use' && usedCount >= 1) {
    throw new OrderValidationError(409, `Coupon "${coupon.code}" has already been redeemed.`);
  }
  if (act.usageType === 'limited' && act.maxUses != null && usedCount >= Number(act.maxUses)) {
    throw new OrderValidationError(409, `Coupon "${coupon.code}" has reached its redemption limit.`);
  }
  if (
    (act.usageType === 'single_use' || act.usageType === 'limited') &&
    userId &&
    usedByUsers.includes(userId)
  ) {
    throw new OrderValidationError(409, `You have already redeemed coupon "${coupon.code}".`);
  }

  if (act.minAmount != null && itemsSubtotal < Number(act.minAmount)) {
    throw new OrderValidationError(
      400,
      `Coupon "${coupon.code}" requires a minimum subtotal of ${Number(act.minAmount).toFixed(2)} €.`
    );
  }

  const type = act.type || (coupon.discountPercent ? 'percent' : 'percent');
  const applyToShipping = act.applyScope === 'with_shipping' || Boolean(act.applyToShipping);
  const eligibleBase = applyToShipping ? itemsSubtotal + baseShipping : itemsSubtotal;

  if (type === 'free_shipping') {
    return {
      discountAmount: baseShipping,
      effectiveShipping: 0,
      giftName: null,
      couponId: coupon.id,
      couponCode: coupon.code,
    };
  }

  if (type === 'gift') {
    return {
      discountAmount: 0,
      effectiveShipping: baseShipping,
      giftName: act.gift?.name || coupon.name || 'Wavie Bonus Gift',
      couponId: coupon.id,
      couponCode: coupon.code,
    };
  }

  let rawDiscount = 0;
  if (type === 'fixed') {
    rawDiscount = Math.max(0, Number(act.amount) || 0);
  } else {
    const pct = Math.max(0, Math.min(100, Number(act.percent ?? coupon.discountPercent ?? 0)));
    rawDiscount = (eligibleBase * pct) / 100;
  }

  if (act.maxAmount != null && Number(act.maxAmount) > 0) {
    rawDiscount = Math.min(rawDiscount, Number(act.maxAmount));
  }
  const cappedDiscount = round2(Math.min(rawDiscount, eligibleBase));

  return {
    discountAmount: cappedDiscount,
    effectiveShipping: baseShipping,
    giftName: null,
    couponId: coupon.id,
    couponCode: coupon.code,
  };
}

/**
 * Validates raw client order items against trusted server products, computes server-side
 * prices, stock deductions, shipping, discounts, final total, and trusted creator royalties.
 */
export function buildVerifiedOrderCalculation({
  rawItems,
  resolveProduct,
  coupon,
  hasCouponRequest,
  auth,
  customerName,
}) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new OrderValidationError(400, 'Order must contain at least one item.');
  }

  const verifiedItems = [];
  const royaltyEntries = [];
  let itemsSubtotal = 0;

  for (const raw of rawItems) {
    const productId = String(raw?.id || '').trim();
    if (!productId) {
      throw new OrderValidationError(400, 'Every order item must include a valid product id.');
    }

    const qty = Number(raw?.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new OrderValidationError(400, `Invalid quantity for product "${productId}".`);
    }

    const product = resolveProduct(productId);
    if (!product) {
      throw new OrderValidationError(400, `Product "${productId}" does not exist.`);
    }

    const availableStock = Number(product.stock ?? 0);
    if (availableStock < qty) {
      throw new OrderValidationError(
        409,
        `Insufficient stock for "${product.title}" (requested ${qty}, available ${availableStock}).`
      );
    }

    const trustedPrice = round2(Number(product.price));
    if (!(trustedPrice > 0)) {
      throw new OrderValidationError(400, `Invalid catalog price for "${product.title}".`);
    }

    const lineTotal = round2(trustedPrice * qty);
    itemsSubtotal = round2(itemsSubtotal + lineTotal);

    const trustedCreatorId = product.creator_id ? String(product.creator_id) : null;
    const trustedRoyaltyPercent =
      product.is_community_design !== false && trustedCreatorId ? 10 : 0;

    verifiedItems.push({
      id: product.id,
      title: product.title,
      image: product.image,
      size: String(raw?.size || 'M').trim().toUpperCase().slice(0, 6),
      quantity: qty,
      price: trustedPrice,
      primary_hex: product.primary_hex,
      primary_r: product.primary_r,
      primary_g: product.primary_g,
      primary_b: product.primary_b,
      creatorId: trustedCreatorId,
      creatorUsername: product.creator_username ?? null,
      creatorName: product.creator_name ?? null,
      royaltyPercent: trustedRoyaltyPercent,
    });

    if (trustedCreatorId && trustedRoyaltyPercent > 0) {
      const earnedAmount = round2((lineTotal * trustedRoyaltyPercent) / 100);
      if (earnedAmount > 0) {
        royaltyEntries.push({
          hoodieId: product.id,
          hoodieTitle: product.title,
          creatorId: trustedCreatorId,
          creatorUsername: String(product.creator_username || 'creator'),
          creatorEmail: '',
          quantity: qty,
          saleAmount: lineTotal,
          royaltyPercent: trustedRoyaltyPercent,
          earnedAmount,
        });
      }
    }
  }

  const baseShipping =
    itemsSubtotal <= 0 || itemsSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : BASE_SHIPPING;

  let discountAmount = 0;
  let effectiveShipping = baseShipping;
  let giftName = null;
  let appliedCouponId = null;
  let appliedCouponCode = null;

  if (hasCouponRequest) {
    const evalRes = evaluateServerCoupon({
      coupon,
      itemsSubtotal,
      baseShipping,
      userId: auth.userId,
    });
    discountAmount = evalRes.discountAmount;
    effectiveShipping = evalRes.effectiveShipping;
    giftName = evalRes.giftName;
    appliedCouponId = evalRes.couponId;
    appliedCouponCode = evalRes.couponCode;
  } else {
    // Server-verified VIP perk (NEVER trusted from client!)
    const isServerVip = (auth.roles || []).some((r) => String(r).toLowerCase() === 'vip');
    if (isServerVip) {
      discountAmount = round2((itemsSubtotal * 15) / 100);
      appliedCouponCode = 'VIP15';
    }
  }

  const serverTotal = Math.max(
    0,
    round2(itemsSubtotal + effectiveShipping - (appliedCouponCode && effectiveShipping === 0 && baseShipping > 0 && discountAmount === baseShipping ? 0 : discountAmount))
  );

  const safeCustomerName = String(customerName || auth.email?.split('@')[0] || 'Wavie Customer')
    .trim()
    .slice(0, 80);

  return {
    items: verifiedItems,
    itemsSubtotal,
    shippingCost: effectiveShipping,
    discountAmount,
    total: serverTotal,
    couponId: appliedCouponId,
    couponCode: appliedCouponCode,
    giftName,
    customerEmail: auth.email || `${auth.userId}@wavie.store`,
    customerName: safeCustomerName,
    royaltyEntries,
  };
}
