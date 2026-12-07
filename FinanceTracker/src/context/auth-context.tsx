import React, { createContext, use, useEffect, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';

import {
  nhostRefreshSession,
  nhostSignIn,
  nhostSignOut,
  nhostSignUp,
  NhostSession,
  NhostUser,
  UserRole,
} from '@/services/nhost';
import { deleteSecureItem, getSecureItem, setSecureItem } from '@/services/secure-storage';
import { hashPassword } from '@/utils/crypto';
import { isPrivilegedUser, resolveUserRoles } from '@/utils/roles';

const SESSION_KEY = 'belli_nhost_session';
const BIOMETRICS_KEY = 'belli_biometrics_enabled';

const TEST_ACCOUNTS = [
  {
    id: 'test_vip_1',
    username: 'test_vip_1',
    email: 'test_vip_1@wavie.store',
    password: 'test_vip_1',
    roles: ['VIP', 'Developer'] as UserRole[],
  },
  {
    id: 'test_user_1',
    username: 'test_user_1',
    email: 'test_user_1@wavie.store',
    password: 'test_user_1',
    roles: ['User'] as UserRole[],
  },
];

interface AuthContextValue {
  user: NhostUser | null;
  accessToken: string | undefined;
  isHydrated: boolean;
  isAuthenticated: boolean;
  isPrivileged: boolean;
  biometricsEnabled: boolean;
  biometricsAvailable: boolean;
  hasRole: (role: UserRole) => boolean;
  toggleUserRole: (role: UserRole) => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<{ verificationRequired: boolean }>;
  logout: () => Promise<void>;
  updateAvatar: (uri: string) => Promise<void>;
  toggleBiometrics: (enabled: boolean) => Promise<boolean>;
  authenticateWithBiometrics: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<NhostSession | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const [rawSession, rawBio, hasHardware, isEnrolled] = await Promise.all([
          getSecureItem(SESSION_KEY),
          getSecureItem(BIOMETRICS_KEY),
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
        ]);

        if (!active) return;
        setBiometricsAvailable(Boolean(hasHardware && isEnrolled));
        setBiometricsEnabled(rawBio === 'true');

        if (rawSession) {
          const parsed = JSON.parse(rawSession) as NhostSession;
          if (parsed?.refreshToken === 'local-vip-refresh') {
            if (active) setSession(parsed);
          } else if (parsed?.refreshToken) {
            try {
              const refreshed = await nhostRefreshSession(parsed.refreshToken);
              const merged: NhostSession = {
                ...refreshed,
                user: {
                  ...refreshed.user,
                  roles: parsed.user?.roles?.length ? parsed.user.roles : ['User'],
                },
              };
              if (active) {
                setSession(merged);
                await setSecureItem(SESSION_KEY, JSON.stringify(merged));
              }
            } catch {
              if (active && parsed.accessToken) {
                setSession(parsed);
              }
            }
          }
        }
      } catch {
        // Ignore corrupted session
      } finally {
        if (active) {
          setIsHydrated(true);
        }
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const persistSession = async (next: NhostSession) => {
    setSession(next);
    await setSecureItem(SESSION_KEY, JSON.stringify(next));
  };

  const login = async (identifier: string, password: string) => {
    const clean = identifier.trim().toLowerCase();

    // Provisioned test accounts (test_vip_1 & test_user_1) verified with SHA-256 hash
    const matchedTest = TEST_ACCOUNTS.find(
      (acc) => clean === acc.username || clean === acc.email
    );
    if (matchedTest) {
      const providedHash = await hashPassword(matchedTest.email, password);
      const expectedHash = await hashPassword(matchedTest.email, matchedTest.password);

      if (providedHash !== expectedHash) {
        throw new Error(`Invalid password for ${matchedTest.username}.`);
      }

      await persistSession({
        accessToken: `wavie-vip-token-${providedHash.slice(0, 16)}`,
        refreshToken: 'local-vip-refresh',
        user: {
          id: matchedTest.id,
          email: matchedTest.email,
          displayName: matchedTest.username,
          roles: matchedTest.roles,
        },
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      throw new Error(
        'Enter your full email address (e.g. name@wavie.store), or use test_vip_1 / test_user_1.'
      );
    }

    const nextSession = await nhostSignIn(clean, password);
    await persistSession(nextSession);
  };

  const register = async (input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => {
    const displayName = `${input.firstName.trim()} ${input.lastName.trim()}`.trim();
    const res = await nhostSignUp({
      email: input.email,
      password: input.password,
      displayName,
    });

    if (res.session) {
      await persistSession(res.session);
    }

    return { verificationRequired: res.verificationRequired };
  };

  const logout = async () => {
    const tokenToRevoke = session?.refreshToken;
    setSession(null);
    await deleteSecureItem(SESSION_KEY);
    if (tokenToRevoke && tokenToRevoke !== 'local-vip-refresh') {
      await nhostSignOut(tokenToRevoke);
    }
  };

  const updateAvatar = async (uri: string) => {
    if (!session) return;
    const updated: NhostSession = {
      ...session,
      user: { ...session.user, avatarUrl: uri },
    };
    await persistSession(updated);
  };

  const resolvedRoles = resolveUserRoles({
    status: isPrivilegedUser(session?.user) ? 'privileged' : 'user',
    roles: session?.user?.roles,
  });

  const hasRole = (role: UserRole): boolean => {
    return resolvedRoles.includes(role);
  };

  const toggleUserRole = async (role: UserRole) => {
    if (!session) return;
    const currentRoles = session.user.roles ?? ['User'];
    const exists = currentRoles.includes(role);
    const nextRoles: UserRole[] = exists
      ? currentRoles.filter((r) => r !== role)
      : [...currentRoles, role];

    const finalRoles: UserRole[] = nextRoles.length > 0 ? nextRoles : ['User'];
    await persistSession({
      ...session,
      user: { ...session.user, roles: finalRoles },
    });
  };

  const authenticateWithBiometrics = async (): Promise<boolean> => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Wavie Studio',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use Passcode',
      });
      return result.success;
    } catch {
      return false;
    }
  };

  const toggleBiometrics = async (enabled: boolean): Promise<boolean> => {
    if (enabled) {
      const ok = await authenticateWithBiometrics();
      if (!ok) return false;
    }
    setBiometricsEnabled(enabled);
    await setSecureItem(BIOMETRICS_KEY, enabled ? 'true' : 'false');
    return true;
  };

  return (
    <AuthContext
      value={{
        user: session?.user ? { ...session.user, roles: resolvedRoles } : null,
        accessToken: session?.accessToken,
        isHydrated,
        isAuthenticated: Boolean(session?.accessToken),
        isPrivileged: isPrivilegedUser(session?.user),
        biometricsEnabled,
        biometricsAvailable,
        hasRole,
        toggleUserRole,
        login,
        register,
        logout,
        updateAvatar,
        toggleBiometrics,
        authenticateWithBiometrics,
      }}>
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
