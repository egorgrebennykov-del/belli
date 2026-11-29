import { BoutiqueProduct } from '@/services/nhost';

export interface PrintifyShopStatus {
  connected: boolean;
  shop: {
    id: number;
    title: string;
    sales_channel: string;
  } | null;
  error?: string;
}

export async function fetchPrintifyShopStatus(): Promise<PrintifyShopStatus> {
  try {
    const res = await fetch('/api/printify/shop');
    if (!res.ok) {
      return { connected: false, shop: null, error: `HTTP ${res.status}` };
    }
    return (await res.json()) as PrintifyShopStatus;
  } catch {
    return { connected: false, shop: null };
  }
}

export async function fetchPrintifyProducts(): Promise<BoutiqueProduct[]> {
  try {
    const res = await fetch('/api/printify/products', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: BoutiqueProduct[] };
    return data.products ?? [];
  } catch {
    return [];
  }
}

export async function fetchPrintifyProductById(id: string): Promise<BoutiqueProduct | null> {
  try {
    const res = await fetch(`/api/printify/products?id=${encodeURIComponent(id)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { product?: BoutiqueProduct | null };
    return data.product ?? null;
  } catch {
    return null;
  }
}

export async function createPrintifyProduct(input: {
  title: string;
  description: string;
  price: number;
  image?: string;
}): Promise<BoutiqueProduct> {
  const res = await fetch('/api/printify/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.product) {
    throw new Error(data?.error || `Printify create failed (${res.status})`);
  }
  return data.product as BoutiqueProduct;
}

export async function deletePrintifyProduct(id: string): Promise<void> {
  const res = await fetch(`/api/printify/products?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Printify delete failed (${res.status})`);
  }
}

export interface StudioColorOption {
  name: string;
  hex: string;
  variants: Record<string, number>;
}

export interface PrintifyStudioOptions {
  blueprintId: number;
  providerId: number;
  colors: StudioColorOption[];
}

export const DEFAULT_STUDIO_OPTIONS: PrintifyStudioOptions = {
  blueprintId: 92,
  providerId: 72,
  colors: [
    { name: 'Jet Black', hex: '#141418', variants: { XS: 34065, S: 34079, M: 34093, L: 34107, XL: 34121 } },
    { name: 'Arctic White', hex: '#F7F5F0', variants: { XS: 34057, S: 34071, M: 34085, L: 34099, XL: 34113 } },
    { name: 'Purple', hex: '#6E56CF', variants: { XS: 34068, S: 34082, M: 34096, L: 34110, XL: 34124 } },
    { name: 'Oxford Navy', hex: '#1D2942', variants: { XS: 34067, S: 34081, M: 34095, L: 34109, XL: 34123 } },
    { name: 'Heather Grey', hex: '#9EA1A8', variants: { XS: 34062, S: 34076, M: 34090, L: 34104, XL: 34118 } },
    { name: 'Charcoal', hex: '#3B3D45', variants: { XS: 34060, S: 34074, M: 34088, L: 34102, XL: 34116 } },
    { name: 'Bottle Green', hex: '#1E4631', variants: { XS: 34058, S: 34072, M: 34086, L: 34100, XL: 34114 } },
    { name: 'Hot Pink', hex: '#E44B8D', variants: { XS: 34064, S: 34078, M: 34092, L: 34106, XL: 34120 } },
    { name: 'Fire Red', hex: '#C62828', variants: { XS: 34061, S: 34075, M: 34089, L: 34103, XL: 34117 } },
    { name: 'Sky Blue', hex: '#7BB8E8', variants: { XS: 34069, S: 34083, M: 34097, L: 34111, XL: 34125 } },
    { name: 'Sun Yellow', hex: '#F7C948', variants: { XS: 34070, S: 34084, M: 34098, L: 34112, XL: 34126 } },
    { name: 'Hot Chocolate', hex: '#4E342E', variants: { XS: 34063, S: 34077, M: 34091, L: 34105, XL: 34119 } },
  ],
};

export async function fetchPrintifyStudioOptions(): Promise<PrintifyStudioOptions> {
  try {
    const res = await fetch('/api/printify/studio');
    if (!res.ok) return DEFAULT_STUDIO_OPTIONS;
    const data = (await res.json()) as PrintifyStudioOptions;
    return data?.colors?.length ? data : DEFAULT_STUDIO_OPTIONS;
  } catch {
    return DEFAULT_STUDIO_OPTIONS;
  }
}

export async function createCustomPrintifyHoodie(input: {
  title: string;
  color: string;
  size: string;
  position: 'front' | 'back';
  scale: number;
  price: number;
  variantIds: number[];
  imageUrl?: string;
  imageBase64?: string;
}): Promise<BoutiqueProduct> {
  const res = await fetch('/api/printify/studio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.product) {
    throw new Error(data?.error || `Failed to sync custom hoodie (${res.status})`);
  }
  return data.product as BoutiqueProduct;
}
