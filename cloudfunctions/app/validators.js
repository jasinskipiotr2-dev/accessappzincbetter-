// cloudfunctions/app/validators.js
import { ROLE, ALLOWED_ROLES } from "./constants";
import {
  assert,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeScopes
} from "./utils";

export function requireRole(role) {
  assert(ALLOWED_ROLES.includes(role), "Invalid role");
}

export function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  if (requesterRole === ROLE.SENIOR) return targetRole === ROLE.ADMIN;
  return false;
}

export function requireAdmin(me) {
  if (!me) throw new Error("Permission denied");
  return me;
}

export function requireAdminManage(me) {
  const scopes = me && Array.isArray(me.scopes) ? me.scopes : [];
  if (!scopes.includes("admin_manage")) throw new Error("Permission denied");
}

export function getAllowedRolesForAdmin(me) {
  // SUPER/SENIOR: full access
  if (me.role === ROLE.SUPER || me.role === ROLE.SENIOR) return ALLOWED_ROLES.slice();

  // ADMIN: prefer managed_roles
  const mr = normalizeManagedRoles(me.managed_roles);
  if (mr.length > 0) return mr;

  // fallback: derive from scopes
  const fromScopes = managedRolesFromScopes(me.scopes || []);
  if (fromScopes.length === 0) throw new Error("Permission denied");
  return fromScopes;
}

export function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of childRoles || []) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

export function canManageRoleForInvite(me, target_role) {
  if (target_role === ROLE.SUPER) return false;
  return canManageRole(me.role, target_role);
}

export function normalizeManagedRolesForAdminUpdate(roles) {
  return normalizeManagedRoles(roles);
}

export function normalizeScopesForUpdate(scopes) {
  return normalizeScopes(scopes);
}