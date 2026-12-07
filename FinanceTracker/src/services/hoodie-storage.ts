import { requireWavieApiBase } from '@/services/api-base';
import { getAuthHeaders } from '@/services/auth-headers';
import { BoutiqueProduct, ProductInput } from '@/services/nhost';
import { HoodieObjectLayer, StudioLayer } from '@/utils/ai-designer';

export interface SaveCustomHoodiePayload {
  title: string;
  brand?: string;
  category?: 'Oversized' | 'Zip-Up' | 'Heavyweight' | 'Cropped' | 'Graphic';
  price: number;
  description: string;
  color_mode: 'solid' | 'gradient';
  primary_hex: string;
  primary_r: number;
  primary_g: number;
  primary_b: number;
  secondary_hex?: string | null;
  secondary_r?: number | null;
  secondary_g?: number | null;
  secondary_b?: number | null;
  gradient_angle: number;
  fabric_pattern: string;
  print_side: 'front' | 'back';
  artwork_x: number;
  artwork_y: number;
  artwork_scale: number;
  selected_size: string;
  objects_json: HoodieObjectLayer[];
  layers?: StudioLayer[];
  hoodieImageBase64?: string;
  artworkBase64?: string;
  artworkUrl?: string | null;
  creator_id?: string | null;
  creator_username?: string | null;
  creator_name?: string | null;
  royalty_percent?: number;
  is_community_design?: boolean;
}

export async function saveHoodieToProjectStorage(
  payload: SaveCustomHoodiePayload
): Promise<{ product: BoutiqueProduct; storageFolder: string }> {
  const apiBase = requireWavieApiBase();
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${apiBase}/api/storage/hoodies`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.product) {
    throw new Error(data?.error || `Storage save failed (${res.status})`);
  }
  return data as { product: BoutiqueProduct; storageFolder: string };
}

export async function fetchStoredHoodies(): Promise<BoutiqueProduct[]> {
  const apiBase = requireWavieApiBase();
  const headers = await getAuthHeaders();
  let res: Response;
  try {
    res = await fetch(`${apiBase}/api/storage/hoodies`, { cache: 'no-store', headers });
  } catch {
    throw new Error(`Unable to reach Wavie API server at ${apiBase}. Check your internet connection.`);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Failed to load hoodies (${res.status})`);
  }
  const data = (await res.json()) as { products?: BoutiqueProduct[] };
  return data.products ?? [];
}

export async function fetchStoredHoodieById(id: string): Promise<BoutiqueProduct | null> {
  const apiBase = requireWavieApiBase();
  const headers = await getAuthHeaders();
  let res: Response;
  try {
    res = await fetch(`${apiBase}/api/storage/hoodies?id=${encodeURIComponent(id)}`, {
      cache: 'no-store',
      headers,
    });
  } catch {
    throw new Error(`Unable to reach Wavie API server at ${apiBase}. Check your internet connection.`);
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Failed to load hoodie (${res.status})`);
  }
  const data = (await res.json()) as { product?: BoutiqueProduct | null };
  return data.product ?? null;
}

export async function updateStoredHoodie(
  id: string,
  patch: Partial<ProductInput>
): Promise<BoutiqueProduct> {
  const apiBase = requireWavieApiBase();
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(`${apiBase}/api/storage/hoodies?id=${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ id, ...patch }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.product) {
    throw new Error(data?.error || `Storage update failed (${res.status})`);
  }
  return data.product as BoutiqueProduct;
}

export async function deleteStoredHoodie(id: string): Promise<void> {
  const apiBase = requireWavieApiBase();
  const headers = await getAuthHeaders();
  const res = await fetch(`${apiBase}/api/storage/hoodies?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Storage delete failed (${res.status})`);
  }
}
