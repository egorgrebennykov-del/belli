// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path');

const STORAGE_ROOT = path.resolve(process.cwd(), 'public', 'storage', 'hoodies');

function ensureStorageRoot() {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/^data:image\/[\w+.-]+;base64,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function GET(request: Request) {
  try {
    ensureStorageRoot();
    const url = new URL(request.url);
    const singleId = url.searchParams.get('id');

    const entries = fs.readdirSync(STORAGE_ROOT, { withFileTypes: true });
    const products: Record<string, unknown>[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const metaPath = path.join(STORAGE_ROOT, entry.name, 'metadata.json');
      if (!fs.existsSync(metaPath)) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (singleId && meta.id === singleId) {
          return Response.json({ product: meta });
        }
        products.push(meta);
      } catch {
        // skip invalid metadata
      }
    }

    if (singleId) {
      return Response.json({ product: null }, { status: 404 });
    }

    products.sort((a, b) =>
      String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
    );

    return Response.json({ products });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage read error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    ensureStorageRoot();
    const body = (await request.json()) as {
      title: string;
      brand?: string;
      category?: string;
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
      objects_json: unknown[];
      hoodieImageBase64?: string;
      artworkBase64?: string;
      artworkUrl?: string | null;
      creator_id?: string | null;
      creator_username?: string | null;
      creator_name?: string | null;
      royalty_percent?: number;
      is_community_design?: boolean;
    };

    const designId = `custom-${Date.now()}`;
    const designDir = path.join(STORAGE_ROOT, designId);
    fs.mkdirSync(designDir, { recursive: true });

    let hoodiePublicPath = '/storage/hoodies/' + designId + '/hoodie.png';
    if (body.hoodieImageBase64) {
      fs.writeFileSync(
        path.join(designDir, 'hoodie.png'),
        base64ToUint8Array(body.hoodieImageBase64)
      );
    } else {
      hoodiePublicPath =
        'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80';
    }

    let artworkPublicPath: string | null = null;
    if (body.artworkBase64) {
      fs.writeFileSync(
        path.join(designDir, 'artwork.png'),
        base64ToUint8Array(body.artworkBase64)
      );
      artworkPublicPath = `/storage/hoodies/${designId}/artwork.png`;
    } else if (body.artworkUrl && body.artworkUrl.startsWith('http')) {
      try {
        const imgRes = await fetch(body.artworkUrl);
        if (imgRes.ok) {
          const buf = await imgRes.arrayBuffer();
          fs.writeFileSync(path.join(designDir, 'artwork.png'), new Uint8Array(buf));
          artworkPublicPath = `/storage/hoodies/${designId}/artwork.png`;
        } else {
          artworkPublicPath = body.artworkUrl;
        }
      } catch {
        artworkPublicPath = body.artworkUrl;
      }
    }

    const record = {
      id: designId,
      title: body.title.trim() || 'Custom Wavie Hoodie',
      brand: body.brand || 'Wavie Custom Studio',
      category: body.category || 'Graphic',
      price: Number(body.price) || 115,
      rating: 5.0,
      stock: 10,
      description: body.description,
      image: hoodiePublicPath,
      artwork_image: artworkPublicPath,
      featured: true,
      color_mode: body.color_mode,
      primary_hex: body.primary_hex,
      primary_r: body.primary_r,
      primary_g: body.primary_g,
      primary_b: body.primary_b,
      secondary_hex: body.secondary_hex ?? null,
      secondary_r: body.secondary_r ?? null,
      secondary_g: body.secondary_g ?? null,
      secondary_b: body.secondary_b ?? null,
      gradient_angle: body.gradient_angle,
      fabric_pattern: body.fabric_pattern,
      print_side: body.print_side,
      artwork_x: body.artwork_x,
      artwork_y: body.artwork_y,
      artwork_scale: body.artwork_scale,
      selected_size: body.selected_size,
      objects_json: body.objects_json ?? [],
      creator_id: body.creator_id ?? null,
      creator_username: body.creator_username ?? 'community',
      creator_name: body.creator_name ?? 'Wavie Creator',
      royalty_percent: Math.max(5, Math.min(35, Number(body.royalty_percent) || 15)),
      is_community_design: body.is_community_design !== false,
      sales_count: 0,
      created_at: new Date().toISOString(),
    };

    fs.writeFileSync(path.join(designDir, 'metadata.json'), JSON.stringify(record, null, 2), 'utf8');

    return Response.json(
      {
        product: record,
        storageFolder: `public/storage/hoodies/${designId}`,
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage save error' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    ensureStorageRoot();
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id || !/^custom-\d+$/.test(id)) {
      return Response.json({ error: 'Invalid custom hoodie id' }, { status: 400 });
    }
    const targetDir = path.join(STORAGE_ROOT, id);
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    return Response.json({ deleted: true, id });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage delete error' },
      { status: 500 }
    );
  }
}
