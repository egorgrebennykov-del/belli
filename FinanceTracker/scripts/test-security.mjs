import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import { createWavieServer } from './wavie-api-server.mjs';
import { fetchNhostJwks, resetRateLimitsForTests } from './wavie-auth.mjs';

function b64url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(JSON.stringify(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signRs256(payload, privateKey, kid = 'test-kid-1', headerOverrides = {}) {
  const header = { alg: 'RS256', typ: 'JWT', kid, ...headerOverrides };
  const signingInput = `${b64url(header)}.${b64url(payload)}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey);
  return `${signingInput}.${b64url(sig)}`;
}

// Generate an isolated RS256 keypair for deterministic cryptographic tests
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const testJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid-1', alg: 'RS256', use: 'sig' };

const { privateKey: wrongPrivateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const nowSec = Math.floor(Date.now() / 1000);

const regularUserToken = signRs256(
  {
    sub: 'usr-regular-100',
    email: 'regular@wavie.store',
    exp: nowSec + 3600,
    'https://hasura.io/jwt/claims': {
      'x-hasura-default-role': 'user',
      'x-hasura-allowed-roles': ['user'],
      'x-hasura-user-id': 'usr-regular-100',
    },
  },
  privateKey
);

const otherUserToken = signRs256(
  {
    sub: 'usr-other-200',
    email: 'other@wavie.store',
    exp: nowSec + 3600,
    'https://hasura.io/jwt/claims': {
      'x-hasura-default-role': 'user',
      'x-hasura-allowed-roles': ['user'],
      'x-hasura-user-id': 'usr-other-200',
    },
  },
  privateKey
);

const adminToken = signRs256(
  {
    sub: 'usr-demo-admin',
    email: 'admin@wavie.store',
    exp: nowSec + 3600,
    'https://hasura.io/jwt/claims': {
      'x-hasura-default-role': 'admin',
      'x-hasura-allowed-roles': ['user', 'admin'],
      'x-hasura-user-id': 'usr-demo-admin',
    },
  },
  privateKey
);

const expiredToken = signRs256(
  {
    sub: 'usr-demo-admin',
    email: 'admin@wavie.store',
    exp: nowSec - 60,
    'https://hasura.io/jwt/claims': {
      'x-hasura-default-role': 'admin',
      'x-hasura-allowed-roles': ['admin'],
      'x-hasura-user-id': 'usr-demo-admin',
    },
  },
  privateKey
);

const wrongSigToken = signRs256(
  {
    sub: 'usr-demo-admin',
    email: 'admin@wavie.store',
    exp: nowSec + 3600,
  },
  wrongPrivateKey
);

const algNoneToken = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
  sub: 'usr-demo-admin',
  exp: nowSec + 3600,
})}.`;

let server;
let baseUrl;

test.before(async () => {
  server = createWavieServer({ jwksOverride: [testJwk] });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('1. Live Nhost JWKS endpoint returns valid RS256 signing keys', async () => {
  const keys = await fetchNhostJwks(true);
  assert.ok(Array.isArray(keys) && keys.length > 0, 'Expected at least 1 JWK from Nhost');
  assert.equal(keys[0].alg, 'RS256');
  assert.equal(keys[0].kty, 'RSA');
});

test('2. Unauthenticated requests to protected endpoints return 401', async () => {
  resetRateLimitsForTests();
  const checks = [
    ['GET', '/api/privileged/panel'],
    ['GET', '/api/privileged/panel?resource=users'],
    ['GET', '/api/privileged/panel?resource=orders'],
    ['GET', '/api/privileged/panel?resource=pricing'],
    ['GET', '/api/privileged/panel?resource=wallet'],
    ['POST', '/api/privileged/panel', { resource: 'coupons', action: 'create', code: 'HACK' }],
    ['POST', '/api/storage/hoodies', { title: 'Unauth Hoodie', price: 35 }],
    ['PATCH', '/api/storage/hoodies?id=custom-1', { title: 'Hacked' }],
    ['DELETE', '/api/storage/hoodies?id=custom-1'],
  ];

  for (const [method, endpoint, body] of checks) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${endpoint}`);
  }
});

test('3. Expired, malformed, alg:none, wrong-signature, and unsigned tokens return 401', async () => {
  resetRateLimitsForTests();
  const badTokens = [
    expiredToken,
    wrongSigToken,
    algNoneToken,
    'not-a-jwt',
    'wavie-vip-token-forged123456',
  ];

  for (const tok of badTokens) {
    const res = await fetch(`${baseUrl}/api/privileged/panel`, {
      headers: { Authorization: `Bearer ${tok}` },
    });
    assert.equal(res.status, 401, `Expected 401 for invalid token: ${tok.slice(0, 20)}`);
  }
});

test('4. Regular authenticated user gets 403 on all admin endpoints (even if spoofing roles in body)', async () => {
  resetRateLimitsForTests();
  const adminReads = [
    '/api/privileged/panel',
    '/api/privileged/panel?resource=users',
    '/api/privileged/panel?resource=orders',
    '/api/privileged/panel?resource=pricing',
    '/api/privileged/panel?resource=royalties',
  ];
  for (const endpoint of adminReads) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      headers: { Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(res.status, 403, `Expected 403 for regular user on GET ${endpoint}`);
  }

  const adminWrites = [
    { resource: 'users', action: 'create', email: 'evil@wavie.store', status: 'privileged', roles: ['Admin'] },
    { resource: 'users', action: 'update', id: 'usr-regular-100', status: 'privileged', roles: ['Admin'] },
    { resource: 'users', action: 'delete', id: 'usr-demo-admin' },
    { resource: 'coupons', action: 'create', code: 'FREE100', couponAction: { type: 'percent', percent: 99 } },
    { resource: 'pricing', action: 'save', pricing: { purchaseCost: 1 } },
    { resource: 'orders', action: 'update-status', id: 'ORD-1', status: 'Delivered' },
  ];
  for (const body of adminWrites) {
    const res = await fetch(`${baseUrl}/api/privileged/panel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regularUserToken}`,
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 403, `Expected 403 for regular user on POST ${body.resource}:${body.action}`);
  }
});

test('5. Regular user can access own wallet, active coupons, and own hoodie CRUD (but not edit/delete others)', async () => {
  resetRateLimitsForTests();

  const walletRes = await fetch(`${baseUrl}/api/privileged/panel?resource=wallet`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(walletRes.status, 200);

  const couponsRes = await fetch(`${baseUrl}/api/privileged/panel?resource=coupons`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(couponsRes.status, 200);

  // Create hoodie as regular user (attempting to spoof creator_id -> server must force usr-regular-100)
  const createRes = await fetch(`${baseUrl}/api/storage/hoodies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({
      title: 'Security Test Hoodie',
      price: 45,
      creator_id: 'spoofed-admin-id',
      is_community_design: true,
    }),
  });
  assert.equal(createRes.status, 201);
  const { product } = await createRes.json();
  assert.equal(product.creator_id, 'usr-regular-100', 'Server must ignore client-supplied creator_id');

  // Another regular user tries to PATCH or DELETE -> 403 Forbidden
  const hijackPatch = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherUserToken}`,
    },
    body: JSON.stringify({ title: 'Hijacked' }),
  });
  assert.equal(hijackPatch.status, 403);

  const hijackDelete = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${otherUserToken}` },
  });
  assert.equal(hijackDelete.status, 403);

  // Owner updates and deletes own hoodie -> 200 OK
  const ownPatch = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({ title: 'Owner Updated Hoodie' }),
  });
  assert.equal(ownPatch.status, 200);

  const ownDelete = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(ownDelete.status, 200);
});

test('6. Verified Admin can access full privileged panel and perform admin mutations', async () => {
  resetRateLimitsForTests();

  const dashRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(dashRes.status, 200);
  const dash = await dashRes.json();
  assert.ok(Array.isArray(dash.users));
  assert.ok(Array.isArray(dash.coupons));

  const code = `SEC${Date.now().toString().slice(-5)}`;
  const createCouponRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      resource: 'coupons',
      action: 'create',
      code,
      name: 'Security Test Coupon',
      couponAction: { type: 'percent', percent: 10, applyScope: 'without_shipping', usageType: 'unlimited' },
    }),
  });
  assert.equal(createCouponRes.status, 201);
  const { coupon } = await createCouponRes.json();

  const delCouponRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ resource: 'coupons', action: 'delete', id: coupon.id }),
  });
  assert.equal(delCouponRes.status, 200);
});

test('7. SSRF protection blocks loopback/private URLs on /api/proxy-image', async () => {
  resetRateLimitsForTests();
  const res = await fetch(
    `${baseUrl}/api/proxy-image?url=${encodeURIComponent('http://127.0.0.1:8082/health')}`
  );
  assert.equal(res.status, 400);
});

test('8. Rate limiting enforces 429 Too Many Requests with Retry-After header', async () => {
  resetRateLimitsForTests();
  let got429 = false;
  for (let i = 0; i < 65; i++) {
    const res = await fetch(`${baseUrl}/api/privileged/panel`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.status === 429) {
      got429 = true;
      assert.ok(Number(res.headers.get('retry-after')) >= 1);
      break;
    }
  }
  assert.equal(got429, true, 'Expected rate limiter to trigger 429 after 60 req/min');
});

test('9. Creator cannot tamper with creator_id or royalty_percent on PATCH (403)', async () => {
  resetRateLimitsForTests();
  const createRes = await fetch(`${baseUrl}/api/storage/hoodies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({
      title: 'Anti Tamper Hoodie',
      price: 49,
      royalty_percent: 99,
      is_community_design: true,
    }),
  });
  assert.equal(createRes.status, 201);
  const { product } = await createRes.json();
  assert.equal(product.royalty_percent, 10, 'Server must enforce fixed 10% royalty on POST');

  const impersonateRes = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({ creator_id: 'usr-demo-admin' }),
  });
  assert.equal(impersonateRes.status, 403);

  const royaltyTamperRes = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({ royalty_percent: 50 }),
  });
  assert.equal(royaltyTamperRes.status, 403);

  // Clean up
  const delRes = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(delRes.status, 200);
});

test('10. Public marketplace browsing works without login while private personal hoodies stay private', async () => {
  resetRateLimitsForTests();

  const privRes = await fetch(`${baseUrl}/api/storage/hoodies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({
      title: 'My Private Personal Hoodie',
      price: 40,
      is_community_design: false,
    }),
  });
  assert.equal(privRes.status, 201);
  const { product: privHoodie } = await privRes.json();

  // Anonymous GET list works (200) and MUST NOT include private personal hoodie
  const anonListRes = await fetch(`${baseUrl}/api/storage/hoodies`);
  assert.equal(anonListRes.status, 200);
  const anonList = await anonListRes.json();
  assert.ok(!anonList.products.some((p) => p.id === privHoodie.id), 'Private hoodie must be hidden from anonymous list');

  // Anonymous or other user GET by id on private hoodie -> 403
  const anonSingle = await fetch(`${baseUrl}/api/storage/hoodies?id=${privHoodie.id}`);
  assert.equal(anonSingle.status, 403);
  const otherSingle = await fetch(`${baseUrl}/api/storage/hoodies?id=${privHoodie.id}`, {
    headers: { Authorization: `Bearer ${otherUserToken}` },
  });
  assert.equal(otherSingle.status, 403);

  // Owner can read own private hoodie -> 200
  const ownerSingle = await fetch(`${baseUrl}/api/storage/hoodies?id=${privHoodie.id}`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(ownerSingle.status, 200);

  // Admin can moderate (edit + delete) any hoodie -> 200
  const adminMod = await fetch(`${baseUrl}/api/storage/hoodies?id=${privHoodie.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ title: 'Moderated by Admin' }),
  });
  assert.equal(adminMod.status, 200);

  const adminDel = await fetch(`${baseUrl}/api/storage/hoodies?id=${privHoodie.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminDel.status, 200);
});

test('11. Server-side order pricing ignores tampered total/price/royalty/creatorId and credits real creator', async () => {
  resetRateLimitsForTests();

  // Creator A publishes a 50 € hoodie (stock defaults to 10)
  const createRes = await fetch(`${baseUrl}/api/storage/hoodies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regularUserToken}`,
    },
    body: JSON.stringify({
      title: 'Order Integrity Hoodie',
      price: 50,
      is_community_design: true,
    }),
  });
  assert.equal(createRes.status, 201);
  const { product } = await createRes.json();

  // Check creator A's wallet balance before order
  const beforeWalletRes = await fetch(`${baseUrl}/api/privileged/panel?resource=wallet`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  const beforeBalance = (await beforeWalletRes.json()).wallet.balance;

  // Buyer B submits a heavily tampered order (price=0.01, total=0.01, creatorId=usr-other-200, royaltyPercent=95)
  const idemKey = `idem-test-${Date.now()}`;
  const orderRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherUserToken}`,
      'Idempotency-Key': idemKey,
    },
    body: JSON.stringify({
      resource: 'orders',
      action: 'create',
      userId: 'spoofed-user',
      customerEmail: 'spoofed@evil.com',
      total: 0.01,
      shippingCost: 0,
      discountAmount: 999,
      items: [
        {
          id: product.id,
          title: 'Fake',
          price: 0.01,
          quantity: 2,
          size: 'L',
          creatorId: 'usr-other-200',
          royaltyPercent: 95,
        },
      ],
    }),
  });
  assert.equal(orderRes.status, 201);
  const { order } = await orderRes.json();

  // Must be 50*2 = 100 + 12 shipping = 112.00 € (NOT 0.01 €!)
  assert.equal(order.total, 112);
  assert.equal(order.shippingCost, 12);
  assert.equal(order.discountAmount, 0);
  assert.equal(order.userId, 'usr-other-200');
  assert.equal(order.customerEmail, 'other@wavie.store');
  assert.equal(order.items[0].price, 50);
  assert.equal(order.items[0].creatorId, 'usr-regular-100');
  assert.equal(order.items[0].royaltyPercent, 10);

  // Verify stock deducted (10 -> 8)
  const afterProdRes = await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`);
  const afterProd = (await afterProdRes.json()).product;
  assert.equal(afterProd.stock, 8);

  // Verify real creator (usr-regular-100) got +10.00 € (10% of 100 €)
  const afterWalletRes = await fetch(`${baseUrl}/api/privileged/panel?resource=wallet`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  const afterBalance = (await afterWalletRes.json()).wallet.balance;
  assert.equal(Number((afterBalance - beforeBalance).toFixed(2)), 10);

  // Replay with SAME Idempotency-Key -> 200 OK, same order.id, NO double stock deduction, NO double royalty!
  const replayRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherUserToken}`,
      'Idempotency-Key': idemKey,
    },
    body: JSON.stringify({
      resource: 'orders',
      action: 'create',
      items: [{ id: product.id, quantity: 2, size: 'L' }],
    }),
  });
  assert.equal(replayRes.status, 200);
  const replayJson = await replayRes.json();
  assert.equal(replayJson.idempotentReplay, true);
  assert.equal(replayJson.order.id, order.id);

  const afterReplayProd = (await (await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`)).json()).product;
  assert.equal(afterReplayProd.stock, 8, 'Idempotent replay must not deduct stock twice');
  const afterReplayWallet = (
    await (
      await fetch(`${baseUrl}/api/privileged/panel?resource=wallet`, {
        headers: { Authorization: `Bearer ${regularUserToken}` },
      })
    ).json()
  ).wallet.balance;
  assert.equal(afterReplayWallet, afterBalance, 'Idempotent replay must not credit royalty twice');

  // Insufficient stock (requested 20, available 8) -> 409 Conflict
  const overStockRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherUserToken}`,
    },
    body: JSON.stringify({
      resource: 'orders',
      action: 'create',
      items: [{ id: product.id, quantity: 20, size: 'L' }],
    }),
  });
  assert.equal(overStockRes.status, 409);

  // Non-existent coupon -> 400 Bad Request
  const badCouponRes = await fetch(`${baseUrl}/api/privileged/panel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherUserToken}`,
    },
    body: JSON.stringify({
      resource: 'orders',
      action: 'create',
      couponCode: 'FAKE999',
      items: [{ id: product.id, quantity: 1, size: 'M' }],
    }),
  });
  assert.equal(badCouponRes.status, 400);

  // Clean up test hoodie
  await fetch(`${baseUrl}/api/storage/hoodies?id=${product.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
});
