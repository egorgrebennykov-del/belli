import { getSecureItem } from '@/services/secure-storage';

const SESSION_KEY = 'belli_nhost_session';

/**
 * Reads the authenticated user's Nhost JWT access token from SecureStore
 * and returns HTTP Authorization headers for backend API calls.
 */
export async function getAuthHeaders(
  extraHeaders: Record<string, string> = {}
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...extraHeaders };
  try {
    const raw = await getSecureItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { accessToken?: string };
      if (parsed?.accessToken) {
        headers.Authorization = `Bearer ${parsed.accessToken}`;
      }
    }
  } catch {
    // Ignore storage parse error; server will enforce 401
  }
  return headers;
}
