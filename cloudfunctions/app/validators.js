// cloudfunctions/app/validators.js
const { ROLE, ALLOWED_ROLES } = require("./constants");
const { assert, normalizeManagedRoles, managedRolesFromScopes, normalizeScopes } = require("./utils");

function requireRole(role) {
  assert(ALLOWED_ROLES.includes(role), "Invalid role");
}

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  if (requesterRole === ROLE.SENIOR) return targetRole === ROLE.ADMIN;
  return false;
}

function requireAdmin(me) {
  if (!me) throw new Error("Permission denied");
  return me;
}

function requireAdminManage(me) {
  const scopes = me && Array.isArray(me.scopes) ? me.scopes : [];
  if (!scopes.includes("admin_manage")) throw new Error("Permission denied");
}

function getAllowedRolesForAdmin(me) {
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

function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of childRoles || []) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

function canManageRoleForInvite(me, target_role) {
  if (target_role === ROLE.SUPER) return false;
  return canManageRole(me.role, target_role);
}

function normalizeManagedRolesForAdminUpdate(roles) {
  return normalizeManagedRoles(roles);
}

function normalizeScopesForUpdate(scopes) {
  return normalizeScopes(scopes);
}

module.exports = {
  requireRole,
  canManageRole,
  requireAdmin,
  requireAdminManage,
  getAllowedRolesForAdmin,
  isSubsetRoles,
  canManageRoleForInvite,
  normalizeManagedRolesForAdminUpdate,
  normalizeScopesForUpdate
};
