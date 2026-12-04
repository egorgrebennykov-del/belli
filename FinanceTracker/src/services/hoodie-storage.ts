import { getWavieApiBase } from '@/services/api-base';
import { BoutiqueProduct } from '@/services/nhost';
import { HoodieObjectLayer, StudioLayer } from '@/utils/ai-designer';

const API_BASE = getWavieApiBase();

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
  const res = await fetch(`${API_BASE}/api/storage/hoodies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.product) {
    throw new Error(data?.error || `Storage save failed (${res.status})`);
  }
  return data as { product: BoutiqueProduct; storageFolder: string };
}

export async function fetchStoredHoodies(): Promise<BoutiqueProduct[]> {
  try {
    const res = await fetch(`${API_BASE}/api/storage/hoodies`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: BoutiqueProduct[] };
    return data.products ?? [];
  } catch {
    return [];
  }
}

export async function fetchStoredHoodieById(id: string): Promise<BoutiqueProduct | null> {
  try {
    const res = await fetch(`${API_BASE}/api/storage/hoodies?id=${encodeURIComponent(id)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { product?: BoutiqueProduct | null };
    return data.product ?? null;
  } catch {
    return null;
  }
}

export async function deleteStoredHoodie(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/storage/hoodies?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Storage delete failed (${res.status})`);
  }
}
