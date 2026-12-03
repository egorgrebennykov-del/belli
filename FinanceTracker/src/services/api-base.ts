import Constants from 'expo-constants';

/**
 * Resolves the Wavie API base URL for Web, iOS Simulator, Android Emulator, and Physical Phones on Wi-Fi.
 */
export function getWavieApiBase(): string {
  if (process.env.EXPO_PUBLIC_WAVIE_API_URL) {
    return process.env.EXPO_PUBLIC_WAVIE_API_URL.replace(/\/$/, '');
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
