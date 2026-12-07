import { requireWavieApiBase } from '@/services/api-base';
import { getAuthHeaders } from '@/services/auth-headers';
import { UserRole } from '@/services/nhost';
import { CouponAction, normalizeCoupon, PromoCoupon } from '@/utils/coupons';
import { PricingInput } from '@/utils/pricing';
import { UserStatus } from '@/utils/roles';

function getPanelBase(): string {
  return requireWavieApiBase();
}

async function panelFetch(pathAndQuery: string, init: RequestInit = {}): Promise<Response> {
  const existingHeaders = (init.headers || {}) as Record<string, string>;
  const headers = await getAuthHeaders(existingHeaders);
  return fetch(`${getPanelBase()}${pathAndQuery}`, { ...init, headers });
}

export interface PanelUser {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  status: UserStatus;
  roles: UserRole[];
  balance?: number;
  totalEarned?: number;
  designsSold?: number;
  createdAt: string;
}

export interface RoyaltyPayout {
  id: string;
  orderId: string;
  hoodieId: string;
  hoodieTitle: string;
  buyerName: string;
  creatorId: string;
  creatorUsername: string;
  creatorEmail?: string;
  quantity: number;
  saleAmount: number;
  royaltyPercent: number;
  earnedAmount: number;
  createdAt: string;
}

export interface CreatorWallet {
  balance: number;
  totalEarned: number;
  designsSold: number;
  payouts: RoyaltyPayout[];
}

export interface PanelOrderItem {
  id: string;
  title: string;
  image: string;
  size: string;
  quantity: number;
  price: number;
  primary_hex?: string;
  primary_r?: number;
  primary_g?: number;
  primary_b?: number;
  creatorId?: string | null;
  creatorUsername?: string | null;
  creatorName?: string | null;
  royaltyPercent?: number;
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';

export interface PanelOrder {
  id: string;
  customerEmail: string;
  customerName: string;
  items: PanelOrderItem[];
  total: number;
  shippingCost?: number;
  discountAmount?: number;
  couponCode?: string | null;
  giftName?: string | null;
  status: OrderStatus;
  createdAt: string;
}

export type PanelCoupon = PromoCoupon;

export interface PrivilegedDashboardData {
  users: PanelUser[];
  orders: PanelOrder[];
  coupons: PanelCoupon[];
  pricing?: PricingInput;
}

export interface CreateCouponPayload {
  code: string;
  name?: string;
  startsAt?: string;
  endsAt?: string | null;
  couponAction: CouponAction;
}

export async function fetchPrivilegedDashboard(): Promise<PrivilegedDashboardData> {
  const res = await panelFetch(`/api/privileged/panel`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load privileged panel (${res.status})`);
  }
  const data = (await res.json()) as PrivilegedDashboardData;
  return {
    ...data,
    coupons: (data.coupons || []).map((c) => normalizeCoupon(c)),
  };
}

export async function fetchCoupons(): Promise<PanelCoupon[]> {
  const res = await panelFetch(`/api/privileged/panel?resource=coupons`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = (await res.json()) as { coupons?: PanelCoupon[] };
  return (data.coupons || []).map((c) => normalizeCoupon(c));
}

export async function createUserByAdmin(input: {
  firstName: string;
  lastName: string;
  email: string;
  status: UserStatus;
  roles: UserRole[];
}): Promise<PanelUser[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'users', action: 'create', ...input }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not create user');
  return data.users as PanelUser[];
}

export async function updateUserStatusAndRoles(
  id: string,
  status: UserStatus,
  roles: UserRole[]
): Promise<PanelUser[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'users', action: 'update', id, status, roles }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update user');
  return data.users as PanelUser[];
}

export async function deleteUserByAdmin(id: string): Promise<PanelUser[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'users', action: 'delete', id }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not delete user');
  return data.users as PanelUser[];
}

export async function submitOrderRecord(input: {
  customerEmail: string;
  customerName: string;
  items: PanelOrderItem[];
  total: number;
  shippingCost?: number;
  discountAmount?: number;
  couponId?: string | null;
  couponCode?: string | null;
  giftName?: string | null;
  userId?: string | null;
  idempotencyKey?: string;
}): Promise<PanelOrder> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (input.idempotencyKey) {
    headers['Idempotency-Key'] = input.idempotencyKey;
  }
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ resource: 'orders', action: 'create', ...input }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not submit order');
  return data.order as PanelOrder;
}

export async function updateOrderStatusByAdmin(
  id: string,
  status: OrderStatus
): Promise<PanelOrder[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'orders', action: 'update-status', id, status }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update order');
  return data.orders as PanelOrder[];
}

export async function createPromoCoupon(payload: CreateCouponPayload): Promise<PanelCoupon[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      resource: 'coupons',
      action: 'create',
      code: payload.code,
      name: payload.name,
      startsAt: payload.startsAt,
      endsAt: payload.endsAt,
      couponAction: payload.couponAction,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not create coupon');
  return (data.coupons as PanelCoupon[]).map((c) => normalizeCoupon(c));
}

export async function togglePromoCoupon(id: string): Promise<PanelCoupon[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'coupons', action: 'toggle', id }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not toggle coupon');
  return (data.coupons as PanelCoupon[]).map((c) => normalizeCoupon(c));
}

export async function deletePromoCoupon(id: string): Promise<PanelCoupon[]> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'coupons', action: 'delete', id }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not delete coupon');
  return (data.coupons as PanelCoupon[]).map((c) => normalizeCoupon(c));
}

export async function savePricingConfig(pricing: PricingInput): Promise<PricingInput> {
  const res = await panelFetch(`/api/privileged/panel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'pricing', action: 'save', pricing }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not save pricing config');
  return data.pricing as PricingInput;
}

export async function fetchCreatorWallet(
  userId?: string | null,
  email?: string | null
): Promise<CreatorWallet> {
  const params = new URLSearchParams({ resource: 'wallet' });
  if (userId) params.set('userId', userId);
  if (email) params.set('email', email);
  const res = await panelFetch(`/api/privileged/panel?${params.toString()}`, { cache: 'no-store' });
  if (!res.ok) {
    return { balance: 0, totalEarned: 0, designsSold: 0, payouts: [] };
  }
  const data = (await res.json()) as { wallet?: CreatorWallet };
  return data.wallet ?? { balance: 0, totalEarned: 0, designsSold: 0, payouts: [] };
}
