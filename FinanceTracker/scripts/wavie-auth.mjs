import crypto from 'node:crypto';

const SUBDOMAIN = process.env.EXPO_PUBLIC_NHOST_SUBDOMAIN || 'ylllixqgmpirlkpdujwc';
const REGION = process.env.EXPO_PUBLIC_NHOST_REGION || 'eu-central-1';
const NHOST_AUTH_URL = (
  process.env.EXPO_PUBLIC_NHOST_AUTH_URL ||
  `https://${SUBDOMAIN}.auth.${REGION}.nhost.run/v1`
).replace(/\/$/, '');

const JWKS_URL = `${NHOST_AUTH_URL}/.well-known/jwks.json`;
const JWKS_TTL_MS = 10 * 60 * 1000; // 10 minutes

let jwksCache = { keys: [], fetchedAt: 0 };
const rateLimitBuckets = new Map();

function base64UrlToBuffer(segment) {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function parseJsonSegment(segment) {
  try {
    return JSON.parse(base64UrlToBuffer(segment).toString('utf8'));
  } catch {
    return null;
  }
}

export async function fetchNhostJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && jwksCache.keys.length > 0 && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return jwksCache.keys;
  }
  const res = await fetch(JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Nhost JWKS (${res.status})`);
  }
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new Error('Nhost JWKS returned no signing keys');
  }
  jwksCache = { keys, fetchedAt: now };
  return keys;
}

/**
 * Verifies an RS256 Nhost JWT access token against Nhost's JWKS public keys.
 * Optional `jwksOverride` is strictly for automated unit testing with test RSA keys.
 */
export async function verifyNhostJwt(token, jwksOverride = null) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Missing access token');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT structure');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = parseJsonSegment(headerB64);
  const payload = parseJsonSegment(payloadB64);

  if (!header || !payload || typeof header !== 'object' || typeof payload !== 'object') {
    throw new Error('Malformed JWT encoding');
  }

  // Strictly enforce RS256 to prevent alg:none or HS256 confusion attacks
  if (header.alg !== 'RS256') {
    throw new Error(`Unsupported JWT algorithm: ${String(header.alg || 'none')}`);
  }

  let keys = jwksOverride || (await fetchNhostJwks(false));
  let jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];

  // Key rotation fallback: force refresh JWKS once if kid not in cache
  if (!jwk && !jwksOverride) {
    keys = await fetchNhostJwks(true);
    jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
  }

  if (!jwk) {
    throw new Error('Unknown JWT signing key (kid)');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = base64UrlToBuffer(signatureB64);

  const validSig = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!validSig) {
    throw new Error('Invalid JWT signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
    throw new Error('Access token has expired');
  }
  if (typeof payload.nbf === 'number' && nowSec < payload.nbf) {
    throw new Error('Access token is not yet valid');
  }

  const hasuraClaims = payload['https://hasura.io/jwt/claims'] || {};
  const userId = String(payload.sub || hasuraClaims['x-hasura-user-id'] || '').trim();
  if (!userId) {
    throw new Error('JWT missing subject (sub) claim');
  }

  const allowedRoles = Array.isArray(hasuraClaims['x-hasura-allowed-roles'])
    ? hasuraClaims['x-hasura-allowed-roles'].map((r) => String(r).toLowerCase())
    : [];
  const defaultRole = hasuraClaims['x-hasura-default-role']
    ? String(hasuraClaims['x-hasura-default-role']).toLowerCase()
    : 'user';

  return {
    userId,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
    hasuraRoles: Array.from(new Set([defaultRole, ...allowedRoles])),
    exp: payload.exp,
    rawClaims: payload,
  };
}

/**
 * Extracts Bearer token from Authorization header.
 */
export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Server-side role verification: NEVER trusts roles from the mobile client body/headers.
 * Admin status is granted ONLY if:
 *   1. The signed Nhost JWT Hasura claims include 'admin' or 'developer', OR
 *   2. The server-side users table/directory marks this verified userId/email as privileged with Admin/Developer role.
 */
export function resolveServerAuthContext(verifiedJwt, serverUsers = []) {
  const jwtHasAdmin = verifiedJwt.hasuraRoles.some(
    (r) => r === 'admin' || r === 'developer'
  );

  const matchedUser = serverUsers.find(
    (u) =>
      (verifiedJwt.userId && u.id === verifiedJwt.userId) ||
      (verifiedJwt.email && String(u.email || '').toLowerCase() === verifiedJwt.email)
  );

  const dbRoles = Array.isArray(matchedUser?.roles)
    ? matchedUser.roles.map((r) => String(r).toLowerCase())
    : [];
  const dbIsPrivileged = String(matchedUser?.status || '').toLowerCase() === 'privileged';
  const dbHasAdmin =
    dbIsPrivileged && dbRoles.some((r) => r === 'admin' || r === 'developer');

  const isAdmin = jwtHasAdmin || dbHasAdmin;
  const roles = Array.from(
    new Set([
      ...verifiedJwt.hasuraRoles,
      ...(matchedUser?.roles || []),
      ...(isAdmin ? ['Admin'] : ['User']),
    ])
  );

  return {
    userId: verifiedJwt.userId,
    email: verifiedJwt.email || (matchedUser?.email ? String(matchedUser.email).toLowerCase() : null),
    roles,
    isAdmin,
    exp: verifiedJwt.exp,
  };
}

/**
 * Centralized authentication & authorization middleware for wavie-api-server.mjs.
 * Returns { ok: true, auth } or { ok: false, status: 401|403, error: string }.
 */
export async function authenticateRequest(req, { getUsers, requireAdmin = false, jwksOverride = null } = {}) {
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Provide a valid Bearer access token.',
    };
  }

  let verified;
  try {
    verified = await verifyNhostJwt(token, jwksOverride);
  } catch (err) {
    return {
      ok: false,
      status: 401,
      error: err instanceof Error ? err.message : 'Invalid or expired access token.',
    };
  }

  const users = typeof getUsers === 'function' ? await getUsers() : [];
  const auth = resolveServerAuthContext(verified, users);

  if (requireAdmin && !auth.isAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: administrator privileges are required for this operation.',
    };
  }

  return { ok: true, auth };
}

/**
 * Sliding-window IP rate limiter.
 */
export function checkRateLimit(req, bucket = 'default', maxRequests = 60, windowMs = 60_000) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || 'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const timestamps = (rateLimitBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitBuckets.set(key, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests() {
  rateLimitBuckets.clear();
}

/**
 * Blocks SSRF attempts against loopback/private network addresses in /api/proxy-image.
 */
export function isSafePublicImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
