import Constants from 'expo-constants';

/**
 * Resolves the Wavie API base URL for Production (EXPO_PUBLIC_WAVIE_API_URL),
 * Web dev, iOS Simulator, Android Emulator, and Physical Phones on Wi-Fi.
 * In production builds (!__DEV__), never silently falls back to localhost.
 */
export function getWavieApiBase(): string {
  const configured = process.env.EXPO_PUBLIC_WAVIE_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }

  // Only allow local / LAN auto-discovery during development;
  // on deployed Web (EAS Hosting), same-origin serves the +api.ts routes directly.
  if (typeof __DEV__ !== 'undefined' && !__DEV__) {
    if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin.replace(/\/$/, '');
    }
    return '';
  }

  if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname || 'localhost';
    return `http://${host}:8082`;
  }

  // On native Expo Go (physical phone on Wi-Fi), extract the dev machine's LAN IP from Expo Constants
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri ||
    '';
  const host = hostUri.split(':')[0];
  if (host) {
    return `http://${host}:8082`;
  }
  return 'http://localhost:8082';
}

export function requireWavieApiBase(): string {
  const base = getWavieApiBase();
  if (!base) {
    throw new Error(
      'Backend API URL is not configured for production. Set EXPO_PUBLIC_WAVIE_API_URL to your HTTPS Wavie API endpoint.'
    );
  }
  return base;
}
