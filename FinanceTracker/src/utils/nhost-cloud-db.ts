import { CloudProduct } from '@/utils/cloud-store';

const SUBDOMAIN = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN || 'ylllixqgmpirlkpdujwc';
const REGION = process.env.EXPO_PUBLIC_NHOST_REGION || 'eu-central-1';
const NHOST_GRAPHQL_URL =
  process.env.EXPO_PUBLIC_NHOST_GRAPHQL_URL ||
  `https://${SUBDOMAIN}.graphql.${REGION}.nhost.run/v1`;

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
  artwork_image
  featured
  color_mode
  primary_hex
  primary_r
  primary_g
  primary_b
  secondary_hex
  secondary_r
  secondary_g
  secondary_b
  gradient_angle
  fabric_pattern
  print_side
  artwork_x
  artwork_y
  artwork_scale
  selected_size
  available_sizes
  objects_json
  creator_id
  creator_username
  creator_name
  royalty_percent
  is_community_design
  sales_count
  created_at
  updated_at
`;

async function nhostGql<T>(
  query: string,
  variables: Record<string, unknown>,
  bearerToken?: string | null
): Promise<{ ok: true; data: T } | { ok: false; missingTable: boolean; error: string }> {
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
      const missingTable =
        /not found in type/i.test(msg) || /no mutations exist/i.test(msg);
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

export async function nhostListProducts(bearerToken?: string | null) {
  return nhostGql<{ products: CloudProduct[] }>(
    `query ListProducts {
      products(order_by: { created_at: desc }) {
        ${PRODUCT_FIELDS}
      }
    }`,
    {},
    bearerToken
  );
}

export async function nhostGetProductById(id: string, bearerToken?: string | null) {
  return nhostGql<{ products_by_pk: CloudProduct | null }>(
    `query GetProduct($id: String!) {
      products_by_pk(id: $id) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { id },
    bearerToken
  );
}

export async function nhostInsertProduct(record: CloudProduct, bearerToken: string) {
  return nhostGql<{ insert_products_one: CloudProduct }>(
    `mutation InsertProduct($object: products_insert_input!) {
      insert_products_one(object: $object) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { object: record },
    bearerToken
  );
}

export async function nhostUpdateProduct(
  id: string,
  set: Partial<CloudProduct>,
  bearerToken: string
) {
  return nhostGql<{ update_products_by_pk: CloudProduct | null }>(
    `mutation UpdateProduct($id: String!, $set: products_set_input!) {
      update_products_by_pk(pk_columns: { id: $id }, _set: $set) {
        ${PRODUCT_FIELDS}
      }
    }`,
    { id, set },
    bearerToken
  );
}

export async function nhostDeleteProduct(id: string, bearerToken: string) {
  return nhostGql<{ delete_products_by_pk: { id: string } | null }>(
    `mutation DeleteProduct($id: String!) {
      delete_products_by_pk(id: $id) {
        id
      }
    }`,
    { id },
    bearerToken
  );
}
