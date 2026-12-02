import { UserRole } from '@/services/nhost';
import { UserStatus } from '@/utils/roles';

export interface PanelUser {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  status: UserStatus;
  roles: UserRole[];
  createdAt: string;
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
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';

export interface PanelOrder {
  id: string;
  customerEmail: string;
  customerName: string;
  items: PanelOrderItem[];
  total: number;
  couponCode?: string | null;
  status: OrderStatus;
  createdAt: string;
}

export interface PanelCoupon {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  createdAt: string;
}

export interface PrivilegedDashboardData {
  users: PanelUser[];
  orders: PanelOrder[];
  coupons: PanelCoupon[];
}

export async function fetchPrivilegedDashboard(): Promise<PrivilegedDashboardData> {
  const res = await fetch('/api/privileged/panel', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load privileged panel (${res.status})`);
  }
  return (await res.json()) as PrivilegedDashboardData;
}

export async function createUserByAdmin(input: {
  firstName: string;
  lastName: string;
  email: string;
  status: UserStatus;
  roles: UserRole[];
}): Promise<PanelUser[]> {
  const res = await fetch('/api/privileged/panel', {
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
  const res = await fetch('/api/privileged/panel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'users', action: 'update', id, status, roles }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update user');
  return data.users as PanelUser[];
}

export async function deleteUserByAdmin(id: string): Promise<PanelUser[]> {
  const res = await fetch('/api/privileged/panel', {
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
  couponCode?: string | null;
}): Promise<PanelOrder> {
  const res = await fetch('/api/privileged/panel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  const res = await fetch('/api/privileged/panel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'orders', action: 'update-status', id, status }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not update order');
  return data.orders as PanelOrder[];
}

export async function createPromoCoupon(
  code: string,
  discountPercent: number
): Promise<PanelCoupon[]> {
  const res = await fetch('/api/privileged/panel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'coupons', action: 'create', code, discountPercent }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not create coupon');
  return data.coupons as PanelCoupon[];
}

export async function deletePromoCoupon(id: string): Promise<PanelCoupon[]> {
  const res = await fetch('/api/privileged/panel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resource: 'coupons', action: 'delete', id }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not delete coupon');
  return data.coupons as PanelCoupon[];
}
