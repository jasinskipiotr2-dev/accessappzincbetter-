// cloudfunctions/app/utils.js
const { ROLE, ALLOWED_ROLES } = require("./constants");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

function normalizeText(s) {
  return String(s ?? "")
    .normalize("NFKC") // ✅ 全形英數 -> 半形
    .replace(/[\u200B-\u200F\uFEFF]/g, "") // 零寬字元
    .replace(/[\u0000-\u001F]/g, ""); // 控制字元
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map((s) => String(s).trim()).filter(Boolean);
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

function managedRolesFromScopes(scopes) {
  const set = new Set(normalizeScopes(scopes));
  return ALLOWED_ROLES.filter((r) => set.has(r));
}

function deriveNamePlate(role, form) {
  const f = form || {};
  if (role === "logistics") {
    const name = String(f.driverName || f.name || "").trim();
    const plate = String(
      f.plateNumberFull ||
        ((f.plateProvince || "") + (f.plateNumber || "")) ||
        f.plateNumber ||
        ""
    ).trim();
    return { name, plate };
  }

  const name = String(f.name || "").trim();
  const plate = String(f.plateNumberFull || f.plateNumber || f.plate || "").trim();
  return { name, plate };
}

function normalizeWechatId(v) {
  return String(v || "").trim();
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
  for (const x of b || []) if (A.has(String(x))) return true;
  return false;
}

// roles = managed_roles 優先；若空才從 scopes 推回來（相容舊資料）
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
  assert,
  safeStr,
  normalizeText,
  normalizeScopes,
  uniq,
  normalizeManagedRoles,
  managedRolesFromScopes,
  deriveNamePlate,
  normalizeWechatId,
  genInviteCode,
  normalizeCode,
  toSet,
  hasOverlap,
  readManagedRoles,
  splitScopes,
  rankRole
};
