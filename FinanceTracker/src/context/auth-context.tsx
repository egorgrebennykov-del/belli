import React, { createContext, use, useEffect, useState } from 'react';

import {
  nhostRefreshSession,
  nhostSignIn,
  nhostSignOut,
  nhostSignUp,
  nhostUpdateDisplayName,
  NhostSession,
  NhostUser,
  UserRole,
} from '@/services/nhost';
import { deleteSecureItem, getSecureItem, setSecureItem } from '@/services/secure-storage';
import { isPrivilegedUser, resolveUserRoles } from '@/utils/roles';

const SESSION_KEY = 'belli_nhost_session';

/**
 * Decodes signed Nhost JWT Hasura claims for UI display only.
 * Actual authorization is ALWAYS enforced server-side via RS256 JWKS verification.
 */
function extractRolesFromJwtForUi(accessToken?: string): UserRole[] {
  if (!accessToken) return ['User'];
  try {
    const parts = accessToken.split('.');
    if (parts.length !== 3) return ['User'];
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64)) as Record<string, unknown>;
    const hasura = (json['https://hasura.io/jwt/claims'] || {}) as Record<string, unknown>;
    const allowed = Array.isArray(hasura['x-hasura-allowed-roles'])
      ? (hasura['x-hasura-allowed-roles'] as unknown[]).map((r) => String(r))
      : [];
    const defRole = hasura['x-hasura-default-role'] ? [String(hasura['x-hasura-default-role'])] : [];
    const combined = [...defRole, ...allowed];
    return resolveUserRoles({ roles: combined });
  } catch {
    return ['User'];
  }
}

interface AuthContextValue {
  user: NhostUser | null;
  accessToken: string | undefined;
  isHydrated: boolean;
  isAuthenticated: boolean;
  isPrivileged: boolean;
  hasRole: (role: UserRole) => boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<{ verificationRequired: boolean }>;
  logout: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  updateAvatar: (uri: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<NhostSession | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const rawSession = await getSecureItem(SESSION_KEY);

        if (!active) return;

        if (rawSession) {
          const parsed = JSON.parse(rawSession) as NhostSession;
          // Purge any legacy mock/non-JWT sessions automatically
          const isRealJwt =
            typeof parsed?.accessToken === 'string' && parsed.accessToken.split('.').length === 3;
          if (!parsed?.refreshToken || !isRealJwt) {
            await deleteSecureItem(SESSION_KEY);
          } else {
            try {
              const refreshed = await nhostRefreshSession(parsed.refreshToken);
              const roles = extractRolesFromJwtForUi(refreshed.accessToken);
              const merged: NhostSession = {
                ...refreshed,
                user: {
                  ...refreshed.user,
                  avatarUrl: refreshed.user.avatarUrl || parsed.user?.avatarUrl,
                  roles,
                },
              };
              if (active) {
                setSession(merged);
                await setSecureItem(SESSION_KEY, JSON.stringify(merged));
              }
            } catch {
              // Refresh failed (expired or revoked token) -> force clean sign-in
              await deleteSecureItem(SESSION_KEY);
            }
          }
        }
      } catch {
        await deleteSecureItem(SESSION_KEY).catch(() => {});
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
    const roles = extractRolesFromJwtForUi(next.accessToken);
    const enriched: NhostSession = {
      ...next,
      user: { ...next.user, roles },
    };
    setSession(enriched);
    await setSecureItem(SESSION_KEY, JSON.stringify(enriched));
  };

  const login = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    const nextSession = await nhostSignIn(cleanEmail, password);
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
    if (tokenToRevoke) {
      await nhostSignOut(tokenToRevoke);
    }
  };

  const updateDisplayName = async (displayName: string) => {
    if (!session) {
      throw new Error('You must be signed in to update your profile.');
    }

    const cleanDisplayName = displayName.trim();
    if (!cleanDisplayName) {
      throw new Error('Please enter your name.');
    }

    await nhostUpdateDisplayName(session.accessToken, cleanDisplayName);
    await persistSession({
      ...session,
      user: { ...session.user, displayName: cleanDisplayName },
    });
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

  return (
    <AuthContext
      value={{
        user: session?.user ? { ...session.user, roles: resolvedRoles } : null,
        accessToken: session?.accessToken,
        isHydrated,
        isAuthenticated: Boolean(session?.accessToken),
        isPrivileged: isPrivilegedUser(session?.user),
        hasRole,
        login,
        register,
        logout,
        updateDisplayName,
        updateAvatar,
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
