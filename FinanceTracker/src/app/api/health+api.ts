import { CORS_HEADERS } from '@/utils/cloud-store';

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export function GET() {
  return Response.json(
    {
      ok: true,
      service: 'wavie-eas-cloud',
      runtime: 'eas-hosting',
      timestamp: new Date().toISOString(),
    },
    { headers: CORS_HEADERS }
  );
}
