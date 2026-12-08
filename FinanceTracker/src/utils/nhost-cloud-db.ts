import { CloudProduct } from '@/utils/cloud-store';

const SUBDOMAIN = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN || 'ylllixqgmpirlkpdujwc';
const REGION = process.env.EXPO_PUBLIC_NHOST_REGION || 'eu-central-1';
const NHOST_GRAPHQL_URL =
  process.env.EXPO_PUBLIC_NHOST_GRAPHQL_URL ||
  `https://${SUBDOMAIN}.graphql.${REGION}.nhost.run/v1`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(id: string | null | undefined): id is string {
  return typeof id === 'string' && UUID_RE.test(id);
}

/** Exact columns of the live Nhost `public.products` table. */
const PRODUCT_FIELDS = `
  id
  title
  brand
  category
  price
  rating
  stock
  description
  image
  image_base64
  artwork_base64
  featured
  available_sizes
  creator_id
  creator_username
  creator_name
  royalty_percent
  is_community_design
  sales_count
  created_at
  updated_at
`;

interface NhostProductRow {
  id: string;
  title: string;
  brand: string;
  category: string;
  price: number | string;
  rating: number | string;
  stock: number;
  description: string;
  image: string;
  image_base64?: string | null;
  artwork_base64?: string | null;
  featured: boolean;
  available_sizes?: unknown;
  creator_id?: string | null;
  creator_username?: string | null;
  creator_name?: string | null;
  royalty_percent: number;
  is_community_design: boolean;
  sales_count: number;
  created_at: string;
  updated_at?: string;
}

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function rowToCloudProduct(row: NhostProductRow): CloudProduct {
  const sizes = Array.isArray(row.available_sizes)
    ? (row.available_sizes as unknown[]).map(String)
    : ALL_SIZES;
  return {
    id: row.id,
    title: row.title,
    brand: row.brand,
    category: row.category as CloudProduct['category'],
    price: Number(row.price) || 0,
    rating: Number(row.rating) || 5,
    stock: Number(row.stock) || 0,
    description: row.description || '',
    image: row.image_base64 || row.image,
    artwork_image: row.artwork_base64 ?? null,
    featured: Boolean(row.featured),
    available_sizes: sizes,
    selected_size: row.is_community_design ? 'ALL' : sizes[0] || 'M',
    creator_id: row.creator_id ?? null,
    creator_username: row.creator_username ?? null,
    creator_name: row.creator_name ?? null,
    royalty_percent: Number(row.royalty_percent) || 0,
    is_community_design: Boolean(row.is_community_design),
    sales_count: Number(row.sales_count) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Convert a CloudProduct (or patch) to only the columns that exist in `products`. */
export function cloudProductToRow(
  p: Partial<CloudProduct>,
  extra: { userId?: string } = {}
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.title !== undefined) row.title = p.title;
  if (p.brand !== undefined) row.brand = p.brand;
  if (p.category !== undefined) row.category = p.category;
  if (p.price !== undefined) row.price = p.price;
  if (p.rating !== undefined) row.rating = p.rating;
  if (p.stock !== undefined) row.stock = p.stock;
  if (p.description !== undefined) row.description = p.description;
  if (p.image !== undefined) {
    if (p.image.startsWith('data:')) {
      row.image_base64 = p.image;
      row.image = '/mockups/hoodie-front-dark.png';
    } else {
      row.image = p.image;
      row.image_base64 = null;
    }
  }
  if (p.artwork_image !== undefined) row.artwork_base64 = p.artwork_image;
  if (p.featured !== undefined) row.featured = p.featured;
  if (p.available_sizes !== undefined) row.available_sizes = p.available_sizes;
  if (p.creator_id !== undefined) row.creator_id = p.creator_id;
  if (p.creator_username !== undefined) row.creator_username = p.creator_username;
  if (p.creator_name !== undefined) row.creator_name = p.creator_name;
  if (p.royalty_percent !== undefined) row.royalty_percent = p.royalty_percent;
  if (p.is_community_design !== undefined) row.is_community_design = p.is_community_design;
  if (p.sales_count !== undefined) row.sales_count = p.sales_count;
  if (p.updated_at !== undefined) row.updated_at = p.updated_at;
  if (extra.userId && isUuid(extra.userId)) row.user_id = extra.userId;
  return row;
}

type GqlResult<T> = { ok: true; data: T } | { ok: false; missingTable: boolean; error: string };

async function nhostGql<T>(
  query: string,
  variables: Record<string, unknown>,
  bearerToken?: string | null
): Promise<GqlResult<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  try {
    const res = await fetch(NHOST_GRAPHQL_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: T;
      errors?: Array<{ message?: string }>;
    };
    if (!res.ok || json.errors?.length) {
      const msg = json.errors?.[0]?.message || `Nhost GraphQL error (${res.status})`;
      const missingTable = /not found in type/i.test(msg) || /no mutations exist/i.test(msg);
      return { ok: false, missingTable, error: msg };
    }
    return { ok: true, data: json.data as T };
  } catch (err) {
    return {
      ok: false,
      missingTable: false,
      error: err instanceof Error ? err.message : 'Network error calling Nhost GraphQL',
    };
  }
}

function mapResult<A, B>(res: GqlResult<A>, fn: (a: A) => B): GqlResult<B> {
  return res.ok ? { ok: true, data: fn(res.data) } : res;
}

/** Lists Wavie creator hoodies (rows with a creator) from Nhost PostgreSQL. */
export async function nhostListProducts(bearerToken?: string | null) {
  const res = await nhostGql<{ products: NhostProductRow[] }>(
    `query ListProducts {
      products(where: { creator_id: { _is_null: false } }, order_by: { created_at: desc }) {
        ${PRODUCT_FIELDS}
      }
    }`,
    {},
    bearerToken
  );
  return mapResult(res, (d) => ({ products: (d.products || []).map(rowToCloudProduct) }));
}

export async function nhostGetProductById(id: string, bearerToken?: string | null) {
  const res = await nhostGql<{ products_by_pk: NhostProductRow | null }>(
    `query GetProduct($id: uuid!) {
      products_by_pk(id: $id) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { id },
    bearerToken
  );
  return mapResult(res, (d) => ({
    products_by_pk: d.products_by_pk ? rowToCloudProduct(d.products_by_pk) : null,
  }));
}

export async function nhostInsertProduct(
  record: CloudProduct,
  bearerToken: string,
  userId?: string
) {
  const object = cloudProductToRow(record, { userId });
  const res = await nhostGql<{ insert_products_one: NhostProductRow }>(
    `mutation InsertProduct($object: products_insert_input!) {
      insert_products_one(object: $object) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { object },
    bearerToken
  );
  return mapResult(res, (d) => ({
    insert_products_one: d.insert_products_one ? rowToCloudProduct(d.insert_products_one) : null,
  }));
}

export async function nhostUpdateProduct(
  id: string,
  set: Partial<CloudProduct>,
  bearerToken: string
) {
  const res = await nhostGql<{ update_products_by_pk: NhostProductRow | null }>(
    `mutation UpdateProduct($id: uuid!, $set: products_set_input!) {
      update_products_by_pk(pk_columns: { id: $id }, _set: $set) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { id, set: cloudProductToRow(set) },
    bearerToken
  );
  return mapResult(res, (d) => ({
    update_products_by_pk: d.update_products_by_pk ? rowToCloudProduct(d.update_products_by_pk) : null,
  }));
}

export async function nhostDeleteProduct(id: string, bearerToken: string) {
  return nhostGql<{ delete_products_by_pk: { id: string } | null }>(
    `mutation DeleteProduct($id: uuid!) {
      delete_products_by_pk(id: $id) {
        id
      }
    }`,
    { id },
    bearerToken
  );
}
