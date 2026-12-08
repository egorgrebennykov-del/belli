import { PromoCoupon } from '@/utils/coupons';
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

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
};

export function getCloudStore(): WavieCloudStore {
  const g = globalThis as unknown as { __WAVIE_CLOUD_STORE__?: WavieCloudStore };
  if (!g.__WAVIE_CLOUD_STORE__) {
    g.__WAVIE_CLOUD_STORE__ = {
      products: [],
      users: [],
      orders: [],
      coupons: [],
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
