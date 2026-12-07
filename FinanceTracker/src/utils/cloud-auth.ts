import { CloudUser } from '@/utils/cloud-store';

const SUBDOMAIN = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN || 'ylllixqgmpirlkpdujwc';
const REGION = process.env.EXPO_PUBLIC_NHOST_REGION || 'eu-central-1';
const NHOST_AUTH_URL = (
  process.env.EXPO_PUBLIC_NHOST_AUTH_URL ||
  `https://${SUBDOMAIN}.auth.${REGION}.nhost.run/v1`
).replace(/\/$/, '');

const JWKS_URL = `${NHOST_AUTH_URL}/.well-known/jwks.json`;
const JWKS_TTL_MS = 10 * 60 * 1000;

interface JwkRecord {
  kid?: string;
  alg?: string;
  kty: string;
  n?: string;
  e?: string;
}

let jwksCache: { keys: JwkRecord[]; fetchedAt: number } = { keys: [], fetchedAt: 0 };

function base64UrlToUint8Array(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function parseJsonSegment(segment: string): Record<string, unknown> | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchJwks(forceRefresh = false): Promise<JwkRecord[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache.keys.length > 0 && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const res = await fetch(JWKS_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Failed to fetch Nhost JWKS (${res.status})`);
  }
  const data = (await res.json()) as { keys?: JwkRecord[] };
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new Error('Nhost JWKS returned no signing keys');
  }
  jwksCache = { keys, fetchedAt: now };
  return keys;
}

export interface VerifiedCloudAuth {
  userId: string;
  email: string | null;
  roles: string[];
  isAdmin: boolean;
  exp: number;
}

export async function authenticateCloudRequest(
  request: Request,
  options: { users?: CloudUser[]; requireAdmin?: boolean } = {}
): Promise<
  | { ok: true; auth: VerifiedCloudAuth }
  | { ok: false; status: 401 | 403; error: string }
> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  const match = authHeader?.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : null;

  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Provide a valid Bearer access token.',
    };
  }

  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Malformed JWT structure');
    const [headerB64, payloadB64, sigB64] = parts;
    const header = parseJsonSegment(headerB64);
    const payload = parseJsonSegment(payloadB64);
    if (!header || !payload) throw new Error('Malformed JWT encoding');
    if (header.alg !== 'RS256') throw new Error(`Unsupported JWT algorithm: ${String(header.alg || 'none')}`);

    let keys = await fetchJwks(false);
    let jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
    if (!jwk) {
      keys = await fetchJwks(true);
      jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
    }
    if (!jwk) throw new Error('Unknown JWT signing key');

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlToUint8Array(sigB64);
    const dataBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes.buffer as ArrayBuffer,
      dataBytes
    );
    if (!valid) throw new Error('Invalid JWT signature');

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
      throw new Error('Access token has expired');
    }
    if (typeof payload.nbf === 'number' && nowSec < payload.nbf) {
      throw new Error('Access token is not yet valid');
    }

    const hasuraClaims = (payload['https://hasura.io/jwt/claims'] || {}) as Record<string, unknown>;
    const userId = String(payload.sub || hasuraClaims['x-hasura-user-id'] || '').trim();
    if (!userId) throw new Error('JWT missing subject (sub) claim');

    const allowedRoles = Array.isArray(hasuraClaims['x-hasura-allowed-roles'])
      ? (hasuraClaims['x-hasura-allowed-roles'] as unknown[]).map((r) => String(r).toLowerCase())
      : [];
    const defaultRole = hasuraClaims['x-hasura-default-role']
      ? String(hasuraClaims['x-hasura-default-role']).toLowerCase()
      : 'user';
    const hasuraRoles = Array.from(new Set([defaultRole, ...allowedRoles]));

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    const matchedUser = (options.users || []).find(
      (u) => (userId && u.id === userId) || (email && u.email.toLowerCase() === email)
    );
    const dbRoles = Array.isArray(matchedUser?.roles)
      ? matchedUser.roles.map((r) => r.toLowerCase())
      : [];
    const isAdmin =
      hasuraRoles.some((r) => r === 'admin' || r === 'developer') ||
      (matchedUser?.status === 'privileged' &&
        dbRoles.some((r) => r === 'admin' || r === 'developer'));

    if (options.requireAdmin && !isAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: administrator privileges are required for this operation.',
      };
    }

    return {
      ok: true,
      auth: {
        userId,
        email: email || matchedUser?.email?.toLowerCase() || null,
        roles: Array.from(new Set([...hasuraRoles, ...(matchedUser?.roles || [])])),
        isAdmin,
        exp: payload.exp,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 401,
      error: err instanceof Error ? err.message : 'Invalid or expired access token.',
    };
  }
}
