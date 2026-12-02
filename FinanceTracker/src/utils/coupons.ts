export type CouponType = 'percent' | 'fixed' | 'free_shipping' | 'gift';
export type CouponUsageType = 'unlimited' | 'single' | 'limited';
export type CouponApplyScope = 'without_shipping' | 'with_shipping';

export type CouponAction = {
  type: CouponType;
  applyScope?: CouponApplyScope;
  applyToShipping?: boolean;
  percent?: number;
  amount?: number;
  minAmount?: number;
  maxAmount?: number;
  usageType: CouponUsageType;
  maxUses?: number | null;
  usedCount: number;
  usedByUsers: string[];
  gift?: {
    name: string;
  };
  target: {
    applyToAll: boolean;
    userIds: string[];
  };
};

export type PromoCoupon = {
  id: string;
  code: string;
  name?: string;
  /** Legacy compatibility field */
  discountPercent?: number;
  active: boolean;
  startsAt?: string;
  endsAt?: string | null;
  action: CouponAction;
  createdAt: string;
};

export type CouponValidationResult = {
  valid: boolean;
  error?: string;
  deduction: number;
  isFreeShipping: boolean;
  applyWithShipping: boolean;
  giftName?: string;
  discountDescription?: string;
  action?: CouponAction;
};

/**
 * Normalizes legacy coupons (with only discountPercent) into the full Al-Warda action schema.
 */
export function normalizeCoupon(raw: Partial<PromoCoupon> & { id: string; code: string }): PromoCoupon {
  const fallbackPercent =
    typeof raw.discountPercent === 'number' && !Number.isNaN(raw.discountPercent)
      ? raw.discountPercent
      : 10;

  const existingAction = raw.action;
  const action: CouponAction = existingAction
    ? {
        type: existingAction.type || 'percent',
        applyScope:
          existingAction.applyScope ||
          (existingAction.applyToShipping ? 'with_shipping' : 'without_shipping'),
        applyToShipping: Boolean(
          existingAction.applyToShipping || existingAction.applyScope === 'with_shipping'
        ),
        percent: existingAction.percent,
        amount: existingAction.amount,
        minAmount: existingAction.minAmount,
        maxAmount: existingAction.maxAmount,
        usageType: existingAction.usageType || (existingAction.maxUses === 1 ? 'single' : 'unlimited'),
        maxUses: existingAction.maxUses ?? null,
        usedCount: Number(existingAction.usedCount) || 0,
        usedByUsers: Array.isArray(existingAction.usedByUsers) ? existingAction.usedByUsers : [],
        gift: existingAction.gift,
        target: {
          applyToAll: existingAction.target?.applyToAll !== false,
          userIds: Array.isArray(existingAction.target?.userIds)
            ? existingAction.target.userIds
            : [],
        },
      }
    : {
        type: 'percent',
        applyScope: 'without_shipping',
        applyToShipping: false,
        percent: fallbackPercent,
        usageType: 'unlimited',
        maxUses: null,
        usedCount: 0,
        usedByUsers: [],
        target: {
          applyToAll: true,
          userIds: [],
        },
      };

  return {
    id: raw.id,
    code: raw.code.trim().toUpperCase(),
    name: raw.name || '',
    discountPercent: action.type === 'percent' ? action.percent : raw.discountPercent,
    active: raw.active !== false,
    startsAt: raw.startsAt || raw.createdAt || new Date().toISOString(),
    endsAt: raw.endsAt ?? null,
    action,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function formatCouponSummary(coupon: PromoCoupon): string {
  const act = coupon.action;
  if (act.type === 'free_shipping') return 'Free Shipping';
  if (act.type === 'gift') return `🎁 ${act.gift?.name || 'Free Gift'}`;
  if (act.type === 'fixed') {
    const cap = act.minAmount ? ` (min $${act.minAmount})` : '';
    return `$${Number(act.amount || 0).toFixed(0)} OFF${cap}`;
  }
  const pct = Number(act.percent || 0);
  const extras: string[] = [];
  if (act.minAmount) extras.push(`min $${act.minAmount}`);
  if (act.maxAmount) extras.push(`max $${act.maxAmount}`);
  return `${pct}% OFF${extras.length ? ` (${extras.join(', ')})` : ''}`;
}

/**
 * Validates whether a coupon can be applied to the current bag state.
 * Mirrors Al-Warda's validateCouponForCart logic.
 */
export function validateCouponForCart({
  coupon,
  itemsSubtotal,
  shippingCost,
  userId,
}: {
  coupon: PromoCoupon | null | undefined;
  itemsSubtotal: number;
  shippingCost: number;
  userId?: string | null;
}): CouponValidationResult {
  if (!coupon || !coupon.action) {
    return {
      valid: false,
      error: 'Coupon not found',
      deduction: 0,
      isFreeShipping: false,
      applyWithShipping: false,
    };
  }

  if (!coupon.active) {
    return {
      valid: false,
      error: 'This coupon is currently paused',
      deduction: 0,
      isFreeShipping: false,
      applyWithShipping: false,
    };
  }

  const now = new Date();
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return {
      valid: false,
      error: 'This coupon is not active yet',
      deduction: 0,
      isFreeShipping: false,
      applyWithShipping: false,
    };
  }

  if (coupon.endsAt && new Date(coupon.endsAt) < now) {
    return {
      valid: false,
      error: 'This coupon has expired',
      deduction: 0,
      isFreeShipping: false,
      applyWithShipping: false,
    };
  }

  const act = coupon.action;

  // Target audience check
  if (act.target?.applyToAll === false && Array.isArray(act.target.userIds)) {
    if (!userId || !act.target.userIds.includes(userId)) {
      return {
        valid: false,
        error: 'This personalized coupon is not available for your account',
        deduction: 0,
        isFreeShipping: false,
        applyWithShipping: false,
      };
    }
  }

  // Usage limit check
  const usageType = act.usageType || (act.maxUses === 1 ? 'single' : 'unlimited');
  const usedCount = Number(act.usedCount) || 0;
  const usedByUsers = Array.isArray(act.usedByUsers) ? act.usedByUsers : [];

  if (usageType === 'single') {
    if (usedCount >= 1) {
      return {
        valid: false,
        error: 'This single-use coupon has already been redeemed',
        deduction: 0,
        isFreeShipping: false,
        applyWithShipping: false,
      };
    }
    if (userId && usedByUsers.includes(userId)) {
      return {
        valid: false,
        error: 'You have already used this coupon',
        deduction: 0,
        isFreeShipping: false,
        applyWithShipping: false,
      };
    }
  } else if (usageType === 'limited') {
    const maxUses = Math.max(1, Number(act.maxUses) || 1);
    if (usedCount >= maxUses) {
      return {
        valid: false,
        error: `Usage limit reached (${usedCount}/${maxUses})`,
        deduction: 0,
        isFreeShipping: false,
        applyWithShipping: false,
      };
    }
  }

  const applyWithShipping = Boolean(
    act.applyToShipping === true || act.applyScope === 'with_shipping'
  );
  const baseOrderAmount = applyWithShipping ? itemsSubtotal + shippingCost : itemsSubtotal;

  // Minimum purchase amount check
  if (act.minAmount != null && !Number.isNaN(Number(act.minAmount))) {
    const min = Number(act.minAmount);
    if (min > 0 && baseOrderAmount < min) {
      return {
        valid: false,
        error: `Minimum order amount for this coupon is $${min.toFixed(2)}`,
        deduction: 0,
        isFreeShipping: false,
        applyWithShipping,
      };
    }
  }

  let deduction = 0;
  let isFreeShipping = false;
  let giftName: string | undefined;
  let discountDescription = '';

  if (act.type === 'free_shipping') {
    isFreeShipping = true;
    deduction = shippingCost;
    discountDescription =
      shippingCost > 0
        ? `Free Shipping (save $${shippingCost.toFixed(2)})`
        : 'Free Shipping applied';
  } else if (act.type === 'percent') {
    const percent = Math.min(100, Math.max(0, Number(act.percent) || 0));
    const raw = (baseOrderAmount * percent) / 100;
    const max = Number(act.maxAmount);
    deduction = !Number.isNaN(max) && max > 0 ? Math.min(raw, max) : raw;
    deduction = Math.min(deduction, itemsSubtotal + shippingCost);
    discountDescription = `${percent}% OFF (-$${deduction.toFixed(2)})${
      applyWithShipping ? ' incl. shipping' : ''
    }`;
  } else if (act.type === 'fixed') {
    const fixed = Math.max(0, Number(act.amount) || 0);
    deduction = Math.min(fixed, baseOrderAmount);
    discountDescription = `$${deduction.toFixed(2)} OFF${
      applyWithShipping ? ' incl. shipping' : ''
    }`;
  } else if (act.type === 'gift') {
    deduction = 0;
    giftName = act.gift?.name?.trim() || coupon.name?.trim() || 'Wavie Bonus Gift';
    discountDescription = `🎁 Free Gift: ${giftName}`;
  }

  return {
    valid: true,
    deduction: Number(deduction.toFixed(2)),
    isFreeShipping,
    applyWithShipping,
    giftName,
    discountDescription,
    action: act,
  };
}

export function generateCouponCode(prefix = 'WAVIE'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${suffix}`;
}
