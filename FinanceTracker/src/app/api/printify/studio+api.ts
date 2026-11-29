const PRINTIFY_API = 'https://api.printify.com/v1';
const BLUEPRINT_ID = 92; // Unisex College Hoodie
const PROVIDER_ID = 72; // Print Clever

const COLOR_HEX_MAP: Record<string, string> = {
  'Jet Black': '#141418',
  'Arctic White': '#F7F5F0',
  Purple: '#6E56CF',
  'Oxford Navy': '#1D2942',
  'Heather Grey': '#9EA1A8',
  Charcoal: '#3B3D45',
  'Bottle Green': '#1E4631',
  'Hot Pink': '#E44B8D',
  'Fire Red': '#C62828',
  'Sky Blue': '#7BB8E8',
  'Sun Yellow': '#F7C948',
  'Hot Chocolate': '#4E342E',
};

function getToken() {
  const token = process.env.PRINTIFY_API_TOKEN;
  if (!token) {
    throw new Error('PRINTIFY_API_TOKEN is not configured in .env.local');
  }
  return token;
}

function getShopId() {
  return process.env.PRINTIFY_SHOP_ID || '29931979';
}

interface PrintifyVariant {
  id: number;
  title: string;
  options?: { color?: string; size?: string };
}

let cachedCatalogResponse: {
  blueprintId: number;
  providerId: number;
  colors: Array<{ name: string; hex: string; variants: Record<string, number> }>;
} | null = null;

export async function GET() {
  try {
    if (cachedCatalogResponse) {
      return Response.json(cachedCatalogResponse);
    }
    const token = getToken();
    const res = await fetch(
      `${PRINTIFY_API}/catalog/blueprints/${BLUEPRINT_ID}/print_providers/${PROVIDER_ID}/variants.json`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!res.ok) {
      return Response.json(
        { error: `Printify catalog error (${res.status})` },
        { status: res.status }
      );
    }

    const data = (await res.json()) as { variants?: PrintifyVariant[] };
    const colorMap = new Map<
      string,
      { name: string; hex: string; variants: Record<string, number> }
    >();

    for (const v of data.variants ?? []) {
      const color = v.options?.color;
      const size = v.options?.size;
      if (!color || !size || !COLOR_HEX_MAP[color]) continue;

      if (!colorMap.has(color)) {
        colorMap.set(color, {
          name: color,
          hex: COLOR_HEX_MAP[color],
          variants: {},
        });
      }
      colorMap.get(color)!.variants[size] = v.id;
    }

    cachedCatalogResponse = {
      blueprintId: BLUEPRINT_ID,
      providerId: PROVIDER_ID,
      colors: Array.from(colorMap.values()),
    };

    return Response.json(cachedCatalogResponse);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Printify studio error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const token = getToken();
    const shopId = getShopId();
    const body = (await request.json()) as {
      title: string;
      color: string;
      size: string;
      position: 'front' | 'back';
      scale: number;
      price: number;
      variantIds: number[];
      imageUrl?: string;
      imageBase64?: string;
    };

    if (!body.variantIds?.length) {
      return Response.json({ error: 'No Printify variants selected' }, { status: 400 });
    }

    // 1. Upload customer artwork to Printify Media Library
    const uploadPayload = body.imageBase64
      ? {
          file_name: `wavie-custom-${Date.now()}.png`,
          contents: body.imageBase64.replace(/^data:image\/\w+;base64,/, ''),
        }
      : {
          file_name: `wavie-custom-${Date.now()}.jpg`,
          url:
            body.imageUrl ||
            'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80',
        };

    const uploadRes = await fetch(`${PRINTIFY_API}/uploads/images.json`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(uploadPayload),
    });

    const uploadData = await uploadRes.json().catch(() => ({}));
    if (!uploadRes.ok || !uploadData?.id) {
      return Response.json(
        { error: uploadData?.message || 'Printify image upload failed', details: uploadData },
        { status: uploadRes.status || 400 }
      );
    }

    // 2. Create custom hoodie in Printify Shop
    const priceCents = Math.max(100, Math.round((Number(body.price) || 115) * 100));
    const clampedScale = Math.min(1, Math.max(0.4, Number(body.scale) || 0.75));

    const createRes = await fetch(`${PRINTIFY_API}/shops/${shopId}/products.json`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: body.title.trim() || `Custom Wavie Hoodie (${body.color})`,
        description: `Custom designed ${body.color} Unisex College Hoodie (${body.position} print, ${Math.round(clampedScale * 100)}% scale) created on Wavie Studio.`,
        blueprint_id: BLUEPRINT_ID,
        print_provider_id: PROVIDER_ID,
        variants: body.variantIds.map((id) => ({
          id,
          price: priceCents,
          is_enabled: true,
        })),
        print_areas: [
          {
            variant_ids: body.variantIds,
            placeholders: [
              {
                position: body.position || 'front',
                images: [
                  {
                    id: uploadData.id,
                    x: 0.5,
                    y: 0.45,
                    scale: clampedScale,
                    angle: 0,
                  },
                ],
              },
            ],
          },
        ],
      }),
    });

    const created = await createRes.json().catch(() => ({}));
    if (!createRes.ok) {
      return Response.json(
        { error: created?.message || 'Printify product creation failed', details: created },
        { status: createRes.status }
      );
    }

    const defaultImg =
      created?.images?.find((img: { is_default?: boolean }) => img.is_default)?.src ??
      created?.images?.[0]?.src ??
      body.imageUrl ??
      '';

    return Response.json(
      {
        product: {
          id: `printify-${created.id}`,
          title: created.title,
          brand: 'Wavie Custom × Printify',
          category: 'Graphic' as const,
          price: Number((priceCents / 100).toFixed(2)),
          rating: 5.0,
          stock: 10,
          description: created.description,
          image: defaultImg,
          featured: true,
          created_at: created.created_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Printify custom hoodie error' },
      { status: 500 }
    );
  }
}
