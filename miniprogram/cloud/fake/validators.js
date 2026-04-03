// miniprogram/cloud/fake/validators.js
import { ROLE, ALLOWED_ROLES } from "./constants";
import { getSchema } from "./basic_form_schema";
import { getExitSchema } from "./exit_form_schema";
import {
  assert,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeScopes,
  safeTrim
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

/**
 * basic_form：schema-driven
 * - 必填欄位由 schema.fields 決定
 * - 必填附件由 schema.attachments 決定
 * - 僅支援新版 attachments = [{ key, required, ... }]
 */
export function validateBySchema(role, form) {
  const schema = getSchema(role);
  if (!schema) throw new Error("Invalid role");

  const f = form || {};

  // required fields
  for (const field of (schema.fields || [])) {
    if (!field || !field.key) continue;
    if (!field.required) continue;

    const v = safeTrim(f[field.key]);
    if (!v) {
      throw new Error(`Missing field: ${field.key}`);
    }
  }

  // required attachments
  for (const a of (schema.attachments || [])) {
    if (!a || !a.key) continue;
    if (!a.required) continue;

    const arr = f[a.key];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error(`Missing attachment: ${a.key}`);
    }
  }

  return true;
}

/**
 * exit_form：schema-driven
 * - 目前僅 logistics 需要 exit form
 */
export function validateExitForm(role, form) {
  const r = safeTrim(role);
  if (r !== "logistics") throw new Error("Exit form not required for this role");

  const schema = getExitSchema(r);
  if (!schema) throw new Error("Exit schema not found");

  const f = form || {};

  // required fields
  for (const field of (schema.fields || [])) {
    if (!field || !field.key) continue;
    if (!field.required) continue;

    const v = safeTrim(f[field.key]);
    if (!v) {
      throw new Error(`Missing field: ${field.key}`);
    }
  }

  // required attachments
  for (const a of (schema.attachments || [])) {
    if (!a || !a.key) continue;
    if (!a.required) continue;

    const arr = f[a.key];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error(`Missing attachment: ${a.key}`);
    }
  }

  return true;
}