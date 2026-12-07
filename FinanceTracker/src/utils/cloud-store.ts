import { CouponAction, normalizeCoupon, PromoCoupon } from '@/utils/coupons';
import { PricingInput, VERIFICATION_EXAMPLE_INPUT } from '@/utils/pricing';

export interface CloudProduct {
  id: string;
  title: string;
  brand: string;
  category: 'Oversized' | 'Zip-Up' | 'Heavyweight' | 'Cropped' | 'Graphic';
  price: number;
  rating: number;
  stock: number;
  description: string;
  image: string;
  artwork_image?: string | null;
  featured: boolean;
  color_mode?: 'solid' | 'gradient';
  primary_hex?: string;
  primary_r?: number;
  primary_g?: number;
  primary_b?: number;
  secondary_hex?: string | null;
  secondary_r?: number | null;
  secondary_g?: number | null;
  secondary_b?: number | null;
  gradient_angle?: number;
  fabric_pattern?: string;
  print_side?: 'front' | 'back';
  artwork_x?: number;
  artwork_y?: number;
  artwork_scale?: number;
  selected_size?: string;
  available_sizes?: string[];
  objects_json?: unknown[];
  creator_id?: string | null;
  creator_username?: string | null;
  creator_name?: string | null;
  royalty_percent?: number;
  is_community_design?: boolean;
  sales_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface CloudUser {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  status: 'user' | 'privileged';
  roles: string[];
  balance: number;
  totalEarned: number;
  designsSold: number;
  createdAt: string;
}

export interface CloudOrder {
  id: string;
  userId?: string | null;
  idempotencyKey?: string | null;
  customerEmail: string;
  customerName: string;
  items: Array<Record<string, unknown>>;
  total: number;
  shippingCost: number;
  discountAmount: number;
  couponCode: string | null;
  giftName: string | null;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

export interface CloudRoyalty {
  id: string;
  orderId: string;
  hoodieId: string;
  hoodieTitle: string;
  buyerName: string;
  creatorId: string;
  creatorUsername: string;
  creatorEmail: string;
  quantity: number;
  saleAmount: number;
  royaltyPercent: number;
  earnedAmount: number;
  createdAt: string;
}

export interface WavieCloudStore {
  products: CloudProduct[];
  users: CloudUser[];
  orders: CloudOrder[];
  coupons: PromoCoupon[];
  royalties: CloudRoyalty[];
  pricing: PricingInput;
}

const DEFAULT_PRODUCTS: CloudProduct[] = [
  {
    id: 'custom-wavie-001',
    title: 'Midnight Studio Drop',
    brand: 'by @test_vip_1',
    category: 'Graphic',
    price: 49,
    rating: 5.0,
    stock: 15,
    description:
      'Creator Hoodie by @test_vip_1 (10% royalty). All sizes (XS–XXL), front, Solid #141418.',
    image: '/mockups/hoodie-front-dark.png',
    featured: true,
    color_mode: 'solid',
    primary_hex: '#141418',
    primary_r: 20,
    primary_g: 20,
    primary_b: 24,
    gradient_angle: 135,
    fabric_pattern: 'solid',
    print_side: 'front',
    selected_size: 'ALL',
    available_sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    objects_json: [],
    creator_id: 'test_vip_1',
    creator_username: 'test_vip_1',
    creator_name: 'Test VIP',
    royalty_percent: 10,
    is_community_design: true,
    sales_count: 3,
    created_at: '2026-12-03T10:00:00.000Z',
  },
  {
    id: 'custom-wavie-002',
    title: 'Oversized Cloud Edition',
    brand: 'by @mia_street',
    category: 'Oversized',
    price: 55,
    rating: 4.9,
    stock: 12,
    description:
      'Creator Hoodie by @mia_street (10% royalty). All sizes (XS–XXL), back, Solid #F4F4F6.',
    image: '/mockups/hoodie-back-light.png',
    featured: true,
    color_mode: 'solid',
    primary_hex: '#F4F4F6',
    primary_r: 244,
    primary_g: 244,
    primary_b: 246,
    gradient_angle: 135,
    fabric_pattern: 'solid',
    print_side: 'back',
    selected_size: 'ALL',
    available_sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    objects_json: [],
    creator_id: 'usr-demo-user',
    creator_username: 'mia_street',
    creator_name: 'Mia Street',
    royalty_percent: 10,
    is_community_design: true,
    sales_count: 2,
    created_at: '2026-12-04T10:00:00.000Z',
  },
];

const DEFAULT_USERS: CloudUser[] = [
  {
    id: 'test_vip_1',
    firstName: 'Test',
    lastName: 'VIP',
    username: 'test_vip_1',
    email: 'test_vip_1@wavie.store',
    status: 'privileged',
    roles: ['VIP', 'Developer'],
    balance: 14.7,
    totalEarned: 14.7,
    designsSold: 3,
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
    balance: 11,
    totalEarned: 11,
    designsSold: 2,
    createdAt: '2026-11-29T12:00:00.000Z',
  },
];

const DEFAULT_COUPONS: PromoCoupon[] = [
  normalizeCoupon({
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
    } as CouponAction,
    createdAt: '2026-11-28T10:00:00.000Z',
  }),
  normalizeCoupon({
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
    } as CouponAction,
    createdAt: '2026-11-29T11:00:00.000Z',
  }),
];

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
};

export function getCloudStore(): WavieCloudStore {
  const g = globalThis as unknown as { __WAVIE_CLOUD_STORE__?: WavieCloudStore };
  if (!g.__WAVIE_CLOUD_STORE__) {
    g.__WAVIE_CLOUD_STORE__ = {
      products: [...DEFAULT_PRODUCTS],
      users: [...DEFAULT_USERS],
      orders: [],
      coupons: [...DEFAULT_COUPONS],
      royalties: [],
      pricing: { ...VERIFICATION_EXAMPLE_INPUT },
    };
  }
  return g.__WAVIE_CLOUD_STORE__;
}

export function resolveOriginUrl(pathOrUrl: string | null | undefined, origin: string): string {
  if (!pathOrUrl) return `${origin}/mockups/hoodie-front-dark.png`;
  if (pathOrUrl.startsWith('/')) return `${origin}${pathOrUrl}`;
  return pathOrUrl;
}
