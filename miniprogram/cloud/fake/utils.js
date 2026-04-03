// miniprogram/cloud/fake/utils.js
const { ROLE, ALLOWED_ROLES } = require("./constants");

function now() {
  return Date.now();
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "Assertion failed");
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function safeArr(v) {
  return Array.isArray(v) ? v : [];
}

function normalizeText(s) {
  return String(s ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .replace(/[\u0000-\u001F]/g, "");
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes
    .map((s) => String(s).trim())
    .filter(Boolean);
}

function normalizeManagedRoles(roles) {
  if (!Array.isArray(roles)) return [];
  const set = new Set();
  const out = [];
  roles.forEach((r) => {
    const v = String(r || "").trim();
    if (!v) return;
    if (!ALLOWED_ROLES.includes(v)) return;
    if (set.has(v)) return;
    set.add(v);
    out.push(v);
  });
  return out;
}

function uniq(list) {
  const set = new Set();
  const out = [];
  (list || []).forEach((x) => {
    const v = String(x || "").trim();
    if (!v) return;
    if (set.has(v)) return;
    set.add(v);
    out.push(v);
  });
  return out;
}

function ensureAllowedRole(role) {
  const r = String(role || "").trim();
  if (!ALLOWED_ROLES.includes(r)) throw new Error("Invalid role");
  return r;
}

function normalizeWechatId(v) {
  return String(v || "").trim();
}

function managedRolesFromScopes(scopes) {
  const set = new Set(normalizeScopes(scopes));
  return ALLOWED_ROLES.filter((r) => set.has(r));
}

function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of childRoles || []) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

function getPendingInvitesForOpenid(source, openid) {
  const oid = String(openid || "").trim();
  if (!oid) return [];

  const rows = Array.isArray(source)
    ? source
    : Array.isArray(source && source.admin_invites)
      ? source.admin_invites
      : [];

  return rows.filter(
    (inv) => inv && inv.status === "pending" && String(inv.to_openid || "").trim() === oid
  );
}

function deriveNamePlate(role, form) {
  const f = form || {};
  const name = String(f.name || "").trim();
  const plate = String(f.plate || f.plateNumberFull || f.plateNumber || "").trim();
  return { name, plate };
}

function resolveAllowedRolesForAdmin(me) {
  if (!me) throw new Error("Permission denied");

  const role = String(me.role || "").trim();

  if (role === ROLE.SUPER || role === ROLE.SENIOR) {
    return ALLOWED_ROLES.slice();
  }

  const managed = normalizeManagedRoles(me.managed_roles);
  if (managed.length > 0) return managed;

  const fromScopes = managedRolesFromScopes(me.scopes);
  if (fromScopes.length === 0) throw new Error("Permission denied");
  return fromScopes;
}

function genInviteCode() {
  const a = Math.random().toString(36).slice(2, 8);
  const b = Math.random().toString(36).slice(2, 8);
  return (a + b).toUpperCase();
}

function normalizeCode(code) {
  return String(code || "").trim().toUpperCase();
}

function toSet(arr) {
  return new Set((arr || []).map((x) => String(x)));
}

function hasOverlap(a, b) {
  const A = toSet(a);
  for (const x of b || []) {
    if (A.has(String(x))) return true;
  }
  return false;
}

function readManagedRoles(adminUser) {
  const mr = normalizeManagedRoles(adminUser && adminUser.managed_roles);
  if (mr.length > 0) return mr;
  return managedRolesFromScopes((adminUser && adminUser.scopes) || []);
}

function splitScopes(scopes) {
  const norm = normalizeScopes(scopes);
  const roleScopes = norm.filter((s) => ALLOWED_ROLES.includes(String(s)));
  const funcScopes = norm.filter((s) => !ALLOWED_ROLES.includes(String(s)));
  return { funcScopes, roleScopes };
}

function rankRole(r) {
  return r === ROLE.SUPER ? 0 : r === ROLE.SENIOR ? 1 : 2;
}

module.exports = {
  now,
  assert,
  safeStr,
  safeTrim,
  safeArr,
  normalizeText,
  normalizeScopes,
  normalizeManagedRoles,
  uniq,
  ensureAllowedRole,
  normalizeWechatId,
  managedRolesFromScopes,
  isSubsetRoles,
  getPendingInvitesForOpenid,
  deriveNamePlate,
  resolveAllowedRolesForAdmin,
  genInviteCode,
  normalizeCode,
  toSet,
  hasOverlap,
  readManagedRoles,
  splitScopes,
  rankRole
};