import { CORS_HEADERS } from '@/utils/cloud-store';

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const target = url.searchParams.get('url');
  if (!target || !/^https?:\/\//i.test(target)) {
    return Response.json({ error: 'Invalid url parameter' }, { status: 400, headers: CORS_HEADERS });
  }
  try {
    const upstream = await fetch(target);
    if (!upstream.ok) {
      return new Response('Upstream fetch failed', {
        status: upstream.status,
        headers: CORS_HEADERS,
      });
    }
    const contentType = upstream.headers.get('content-type') || 'image/png';
    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err) {
    return new Response(err instanceof Error ? err.message : 'Proxy error', {
      status: 502,
      headers: CORS_HEADERS,
    });
  }
}
