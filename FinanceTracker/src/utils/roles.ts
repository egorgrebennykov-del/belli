import { UserRole } from '@/services/nhost';

export type UserStatus = 'user' | 'privileged';

export interface DirectoryUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  passwordHash: string;
  status: UserStatus;
  roles: UserRole[];
  createdAt: string;
}

/**
 * Mirrors Al-Warda's resolveUserRoles:
 * - Non-privileged users ALWAYS have strictly ['User'].
 * - Privileged users ALWAYS include 'VIP' plus any assigned 'Admin' / 'Developer' roles, and never 'User'.
 */
export function resolveUserRoles(input?: {
  status?: string | null;
  roles?: string[] | null;
}): UserRole[] {
  if (!input) return ['User'];

  const normStatus = String(input.status || '').trim().toLowerCase();
  const isPriv =
    normStatus === 'privileged' ||
    normStatus === 'priveleged' ||
    normStatus === 'привилегированный' ||
    (input.roles ?? []).some((r) => {
      const nr = r.toLowerCase();
      return nr === 'vip' || nr === 'admin' || nr === 'developer';
    });

  if (!isPriv) {
    return ['User'];
  }

  const roleSet = new Set<UserRole>(['VIP']);
  for (const r of input.roles ?? []) {
    const nr = String(r).trim().toLowerCase();
    if (nr === 'admin' || nr === 'админ') roleSet.add('Admin');
    else if (nr === 'developer' || nr === 'девелопер' || nr === 'dev') roleSet.add('Developer');
    else if (nr === 'vip' || nr === 'вип') roleSet.add('VIP');
  }

  return Array.from(roleSet);
}

export function isPrivilegedUser(input?: {
  status?: string | null;
  roles?: string[] | null;
} | null): boolean {
  if (!input) return false;
  const roles = resolveUserRoles(input);
  return roles.some((r) => r === 'VIP' || r === 'Admin' || r === 'Developer');
}
