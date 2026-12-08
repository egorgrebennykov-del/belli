import { authenticateCloudRequest } from '@/utils/cloud-auth';
import {
  CloudProduct,
  CORS_HEADERS,
  getCloudStore,
  resolveOriginUrl,
} from '@/utils/cloud-store';
import {
  nhostDeleteProduct,
  nhostGetProductById,
  nhostInsertProduct,
  nhostListProducts,
  nhostUpdateProduct,
  isUuid,
} from '@/utils/nhost-cloud-db';
import { CREATOR_HOODIE_PRICE_EUR } from '@/utils/pricing';

function extractBearer(request: Request): string | null {
  const h = request.headers.get('authorization') || request.headers.get('Authorization');
  const m = h?.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

function withFixedCreatorPrice(product: CloudProduct): CloudProduct {
  if (!product.creator_id && product.is_community_design !== true) return product;
  return { ...product, price: CREATOR_HOODIE_PRICE_EUR };
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const origin = url.origin;
    const singleId = url.searchParams.get('id');
    const bearer = extractBearer(request);
    const store = getCloudStore();

    // 1. Try persistent Nhost PostgreSQL via GraphQL first
    if (singleId && isUuid(singleId)) {
      const dbSingle = await nhostGetProductById(singleId, bearer);
      if (dbSingle.ok) {
        if (!dbSingle.data.products_by_pk) {
          return Response.json({ product: null }, { status: 404, headers: CORS_HEADERS });
        }
        const p = withFixedCreatorPrice(dbSingle.data.products_by_pk);
        return Response.json(
          { product: { ...p, image: resolveOriginUrl(p.image, origin) }, storage: 'nhost-postgres' },
          { headers: CORS_HEADERS }
        );
      }
      if (!dbSingle.missingTable) {
        return Response.json(
          { error: `Could not load hoodie from database: ${dbSingle.error}` },
          { status: 502, headers: CORS_HEADERS }
        );
      }
    } else if (!singleId) {
      const dbList = await nhostListProducts(bearer);
      if (dbList.ok) {
        const products = (dbList.data.products || []).map((p) => {
          const pricedProduct = withFixedCreatorPrice(p);
          return { ...pricedProduct, image: resolveOriginUrl(pricedProduct.image, origin) };
        });
        return Response.json({ products, storage: 'nhost-postgres' }, { headers: CORS_HEADERS });
      }
      if (!dbList.missingTable) {
        return Response.json(
          { error: `Could not load hoodies from database: ${dbList.error}` },
          { status: 502, headers: CORS_HEADERS }
        );
      }
    }

    // 2. Fallback to warm cloud store if Nhost products table isn't tracked yet
    if (singleId) {
      const found = store.products.find((p) => p.id === singleId);
      if (!found) {
        return Response.json({ product: null }, { status: 404, headers: CORS_HEADERS });
      }
      return Response.json(
        {
          product: {
            ...withFixedCreatorPrice(found),
            image: resolveOriginUrl(found.image, origin),
          },
          storage: 'edge-memory',
        },
        { headers: CORS_HEADERS }
      );
    }

    const products = [...store.products]
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((p) => {
        const pricedProduct = withFixedCreatorPrice(p);
        return { ...pricedProduct, image: resolveOriginUrl(pricedProduct.image, origin) };
      });

    return Response.json({ products, storage: 'edge-memory' }, { headers: CORS_HEADERS });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage read error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const origin = url.origin;
    const store = getCloudStore();
    const authRes = await authenticateCloudRequest(request, { users: store.users });
    if (!authRes.ok) {
      return Response.json({ error: authRes.error }, { status: authRes.status, headers: CORS_HEADERS });
    }
    const bearer = extractBearer(request)!;
    const body = (await request.json()) as Record<string, unknown>;

    const designId = `custom-${Date.now()}`;
    const printSide = body.print_side === 'back' ? 'back' : 'front';
    const r = typeof body.primary_r === 'number' ? body.primary_r : 20;
    const g = typeof body.primary_g === 'number' ? body.primary_g : 20;
    const b = typeof body.primary_b === 'number' ? body.primary_b : 24;
    const isLight = 0.299 * r + 0.587 * g + 0.114 * b > 165;

    let imageValue = `/mockups/hoodie-${printSide}-${isLight ? 'light' : 'dark'}.png`;
    if (typeof body.hoodieImageBase64 === 'string' && body.hoodieImageBase64.trim()) {
      imageValue = body.hoodieImageBase64.startsWith('data:')
        ? body.hoodieImageBase64
        : `data:image/png;base64,${body.hoodieImageBase64}`;
    }

    let artworkValue: string | null = null;
    if (typeof body.artworkBase64 === 'string' && body.artworkBase64.trim()) {
      artworkValue = body.artworkBase64.startsWith('data:')
        ? body.artworkBase64
        : `data:image/png;base64,${body.artworkBase64}`;
    } else if (typeof body.artworkUrl === 'string') {
      artworkValue = body.artworkUrl;
    }

    const isCommunity = body.is_community_design !== false;
    const record: CloudProduct = {
      id: designId,
      title: String(body.title || 'Custom Wavie Hoodie').trim(),
      brand: String(body.brand || 'Wavie Custom Studio'),
      category: (body.category as CloudProduct['category']) || 'Graphic',
      price: CREATOR_HOODIE_PRICE_EUR,
      rating: 5.0,
      stock: Number(body.stock) || 10,
      description: String(body.description || ''),
      image: imageValue,
      artwork_image: artworkValue,
      featured: body.featured !== false,
      color_mode: body.color_mode === 'gradient' ? 'gradient' : 'solid',
      primary_hex: typeof body.primary_hex === 'string' ? body.primary_hex : '#141418',
      primary_r: typeof body.primary_r === 'number' ? body.primary_r : 20,
      primary_g: typeof body.primary_g === 'number' ? body.primary_g : 20,
      primary_b: typeof body.primary_b === 'number' ? body.primary_b : 24,
      secondary_hex: typeof body.secondary_hex === 'string' ? body.secondary_hex : null,
      secondary_r: typeof body.secondary_r === 'number' ? body.secondary_r : null,
      secondary_g: typeof body.secondary_g === 'number' ? body.secondary_g : null,
      secondary_b: typeof body.secondary_b === 'number' ? body.secondary_b : null,
      gradient_angle: Number(body.gradient_angle) || 135,
      fabric_pattern: String(body.fabric_pattern || 'solid'),
      print_side: printSide,
      artwork_x: Number(body.artwork_x) || 50,
      artwork_y: Number(body.artwork_y) || 46,
      artwork_scale: Number(body.artwork_scale) || 1,
      selected_size: isCommunity ? 'ALL' : String(body.selected_size || 'M'),
      available_sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
      objects_json: Array.isArray(body.objects_json) ? body.objects_json : [],
      creator_id: authRes.auth.userId,
      creator_username:
        typeof body.creator_username === 'string'
          ? body.creator_username
          : authRes.auth.email
            ? authRes.auth.email.split('@')[0]
            : 'community',
      creator_name: typeof body.creator_name === 'string' ? body.creator_name : 'Wavie Creator',
      royalty_percent: isCommunity ? 10 : 0,
      is_community_design: isCommunity,
      sales_count: 0,
      created_at: new Date().toISOString(),
    };

    // Persist permanently to Nhost PostgreSQL via GraphQL
    const dbRes = await nhostInsertProduct(record, bearer, authRes.auth.userId);
    if (dbRes.ok && dbRes.data.insert_products_one) {
      const saved = dbRes.data.insert_products_one;
      return Response.json(
        {
          product: { ...saved, image: resolveOriginUrl(saved.image, origin) },
          storageFolder: `nhost-postgres/${saved.id}`,
        },
        { status: 201, headers: CORS_HEADERS }
      );
    }
    if (!dbRes.ok && !dbRes.missingTable) {
      // Don't silently save to ephemeral memory: the hoodie would disappear on the next deploy.
      return Response.json(
        { error: `Could not save hoodie to database: ${dbRes.error}` },
        { status: 502, headers: CORS_HEADERS }
      );
    }

    // Fallback to warm cloud store if Nhost products table isn't tracked yet
    store.products.unshift(record);
    return Response.json(
      {
        product: { ...record, image: resolveOriginUrl(record.image, origin) },
        storageFolder: `eas-cloud/${designId}`,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage write error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const url = new URL(request.url);
    const origin = url.origin;
    const store = getCloudStore();
    const authRes = await authenticateCloudRequest(request, { users: store.users });
    if (!authRes.ok) {
      return Response.json({ error: authRes.error }, { status: authRes.status, headers: CORS_HEADERS });
    }
    const bearer = extractBearer(request)!;
    const body = (await request.json()) as Record<string, unknown>;
    const id = url.searchParams.get('id') || String(body.id || '');
    if (!id) {
      return Response.json({ error: 'Valid hoodie id is required' }, { status: 400, headers: CORS_HEADERS });
    }

    // Try Nhost PostgreSQL first
    const dbExisting = isUuid(id) ? await nhostGetProductById(id, bearer) : null;
    if (dbExisting && !dbExisting.ok && !dbExisting.missingTable) {
      return Response.json(
        { error: `Could not load hoodie from database: ${dbExisting.error}` },
        { status: 502, headers: CORS_HEADERS }
      );
    }
    if (dbExisting?.ok) {
      const existing = dbExisting.data.products_by_pk;
      if (!existing) {
        return Response.json({ error: 'Hoodie not found' }, { status: 404, headers: CORS_HEADERS });
      }
      if (!authRes.auth.isAdmin && (!existing.creator_id || existing.creator_id !== authRes.auth.userId)) {
        return Response.json(
          { error: 'Forbidden: you can only edit your own hoodies.' },
          { status: 403, headers: CORS_HEADERS }
        );
      }
      if (
        !authRes.auth.isAdmin &&
        ((body.creator_id !== undefined && String(body.creator_id) !== String(existing.creator_id ?? '')) ||
          (body.royalty_percent !== undefined &&
            Number(body.royalty_percent) !== Number(existing.royalty_percent ?? 0)))
      ) {
        return Response.json(
          { error: 'Forbidden: creator_id and royalty_percent cannot be modified.' },
          { status: 403, headers: CORS_HEADERS }
        );
      }
      const patch: Partial<CloudProduct> = {
        ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
        ...(body.brand !== undefined ? { brand: String(body.brand).trim() } : {}),
        ...(body.category !== undefined ? { category: body.category as CloudProduct['category'] } : {}),
        ...(existing.creator_id || existing.is_community_design
          ? { price: CREATOR_HOODIE_PRICE_EUR }
          : body.price !== undefined
            ? { price: Number(body.price) }
            : {}),
        ...(body.stock !== undefined ? { stock: Number(body.stock) } : {}),
        ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
        ...(body.featured !== undefined ? { featured: Boolean(body.featured) } : {}),
        ...(body.image !== undefined && body.image ? { image: String(body.image) } : {}),
        updated_at: new Date().toISOString(),
      };
      const dbUpd = await nhostUpdateProduct(id, patch, bearer);
      if (dbUpd.ok && dbUpd.data.update_products_by_pk) {
        const updated = dbUpd.data.update_products_by_pk;
        return Response.json(
          { product: { ...updated, image: resolveOriginUrl(updated.image, origin) } },
          { headers: CORS_HEADERS }
        );
      }
      return Response.json(
        { error: dbUpd.ok ? 'Update not permitted' : dbUpd.error },
        { status: 502, headers: CORS_HEADERS }
      );
    }

    // Fallback to warm cloud store
    const idx = store.products.findIndex((p) => p.id === id);
    if (idx < 0) {
      return Response.json({ error: 'Hoodie not found' }, { status: 404, headers: CORS_HEADERS });
    }
    const existing = store.products[idx];
    if (!authRes.auth.isAdmin && (!existing.creator_id || existing.creator_id !== authRes.auth.userId)) {
      return Response.json(
        { error: 'Forbidden: you can only edit your own hoodies.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }
    if (
      !authRes.auth.isAdmin &&
      ((body.creator_id !== undefined && String(body.creator_id) !== String(existing.creator_id ?? '')) ||
        (body.royalty_percent !== undefined &&
          Number(body.royalty_percent) !== Number(existing.royalty_percent ?? 0)))
    ) {
      return Response.json(
        { error: 'Forbidden: creator_id and royalty_percent cannot be modified.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }
    const updated: CloudProduct = {
      ...existing,
      ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
      ...(body.brand !== undefined ? { brand: String(body.brand).trim() } : {}),
      ...(body.category !== undefined ? { category: body.category as CloudProduct['category'] } : {}),
      ...(existing.creator_id || existing.is_community_design
        ? { price: CREATOR_HOODIE_PRICE_EUR }
        : body.price !== undefined
          ? { price: Number(body.price) }
          : {}),
      ...(body.stock !== undefined ? { stock: Number(body.stock) } : {}),
      ...(body.description !== undefined ? { description: String(body.description).trim() } : {}),
      ...(body.featured !== undefined ? { featured: Boolean(body.featured) } : {}),
      ...(body.image !== undefined && body.image ? { image: String(body.image) } : {}),
      updated_at: new Date().toISOString(),
    };
    store.products[idx] = updated;
    return Response.json(
      { product: { ...updated, image: resolveOriginUrl(updated.image, origin) } },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage update error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export const PUT = PATCH;

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const store = getCloudStore();
    const authRes = await authenticateCloudRequest(request, { users: store.users });
    if (!authRes.ok) {
      return Response.json({ error: authRes.error }, { status: authRes.status, headers: CORS_HEADERS });
    }
    const bearer = extractBearer(request)!;
    const id = url.searchParams.get('id');
    if (!id) {
      return Response.json({ error: 'Invalid hoodie id' }, { status: 400, headers: CORS_HEADERS });
    }

    // Try Nhost PostgreSQL first
    const dbExisting = isUuid(id) ? await nhostGetProductById(id, bearer) : null;
    if (dbExisting && !dbExisting.ok && !dbExisting.missingTable) {
      return Response.json(
        { error: `Could not load hoodie from database: ${dbExisting.error}` },
        { status: 502, headers: CORS_HEADERS }
      );
    }
    if (dbExisting?.ok) {
      const existing = dbExisting.data.products_by_pk;
      if (!existing) {
        return Response.json({ error: 'Hoodie not found' }, { status: 404, headers: CORS_HEADERS });
      }
      if (!authRes.auth.isAdmin && (!existing.creator_id || existing.creator_id !== authRes.auth.userId)) {
        return Response.json(
          { error: 'Forbidden: you can only delete your own hoodies.' },
          { status: 403, headers: CORS_HEADERS }
        );
      }
      const del = await nhostDeleteProduct(id, bearer);
      if (!del.ok || !del.data.delete_products_by_pk) {
        return Response.json(
          { error: del.ok ? 'Delete not permitted' : del.error },
          { status: 502, headers: CORS_HEADERS }
        );
      }
      return Response.json({ deleted: true }, { headers: CORS_HEADERS });
    }

    const existing = store.products.find((p) => p.id === id);
    if (!existing) {
      return Response.json({ error: 'Hoodie not found' }, { status: 404, headers: CORS_HEADERS });
    }
    if (!authRes.auth.isAdmin && (!existing.creator_id || existing.creator_id !== authRes.auth.userId)) {
      return Response.json(
        { error: 'Forbidden: you can only delete your own hoodies.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }
    store.products = store.products.filter((p) => p.id !== id);
    return Response.json({ deleted: true }, { headers: CORS_HEADERS });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Storage delete error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
