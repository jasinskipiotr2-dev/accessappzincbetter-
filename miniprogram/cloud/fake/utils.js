// miniprogram/cloud/fake/utils.js
import { DEV_OPENID_KEY, ROLE, ALLOWED_ROLES } from "./constants";

export function now() { return Date.now(); }

export function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map(s => String(s).trim()).filter(Boolean);
}

export function assert(cond, msg) {
  if (!cond) throw new Error(msg || "Assertion failed");
}

export function ensureAllowedRole(role) {
  const r = String(role || "").trim();
  if (!ALLOWED_ROLES.includes(r)) throw new Error("Invalid role");
  return r;
}

export function getCurrentOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || ("fake-user-" + now());
}

export function findMe(db, openid) {
  return (db.admin_users || []).find(u => u.openid === openid && u.status === "active") || null;
}

export function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) {
    return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  }
  if (requesterRole === ROLE.SENIOR) {
    return targetRole === ROLE.ADMIN;
  }
  return false;
}

export function requireAdmin(db, openid) {
  const me = findMe(db, openid);
  if (!me) throw new Error("Permission denied");
  return me;
}

export function requireAdminManage(me) {
  if (!me.scopes || !me.scopes.includes("admin_manage")) {
    throw new Error("Permission denied");
  }
}

/** ✅ profile helpers */
export function normalizeWechatId(v) {
  return String(v || "").trim();
}

export function getProfileByOpenid(db, openid) {
  return (db.user_profiles || []).find(p => p.openid === openid) || null;
}

export function getProfileByWechatId(db, wechatId) {
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  return (db.user_profiles || []).find(p => String(p.wechatId || "").trim() === w) || null;
}

export function ensureProfile(db, { openid, wechatId }) {
  db.user_profiles = db.user_profiles || [];
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  let p = db.user_profiles.find(x => x.openid === oid);
  const t = now();

  if (!p) {
    p = { openid: oid, wechatId: wid || `wx_${oid}`, created_at: t, updated_at: t };
    db.user_profiles.push(p);
  } else {
    // only update if non-empty and changed
    if (wid && wid !== String(p.wechatId || "").trim()) {
      p.wechatId = wid;
      p.updated_at = t;
    }
  }
  return p;
}

export function managedRolesFromScopes(scopes) {
  const set = new Set(normalizeScopes(scopes));
  return ALLOWED_ROLES.filter(r => set.has(r));
}

export function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of (childRoles || [])) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

export function getPendingInvitesForOpenid(db, openid) {
  const oid = String(openid || "").trim();
  if (!oid) return [];
  return (db.admin_invites || []).filter(inv =>
    inv &&
    inv.status === "pending" &&
    String(inv.to_openid || "").trim() === oid
  );
}

/**
 * 你的 seed/admin bootstrap 會用到
 */
export function upsertAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const idx = db.admin_users.findIndex(u => u.openid === record.openid);

  const fixed = {
    openid: String(record.openid || "").trim(),
    role: String(record.role || ROLE.ADMIN).trim(),
    scopes: normalizeScopes(record.scopes),
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system"
  };

  if (!fixed.openid) return;

  if (idx >= 0) {
    db.admin_users[idx] = {
      ...db.admin_users[idx],
      ...fixed,
      created_at: db.admin_users[idx].created_at || fixed.created_at,
      created_by: db.admin_users[idx].created_by || fixed.created_by
    };
  } else {
    db.admin_users.push(fixed);
  }
}

export function deriveNamePlate(role, form) {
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

export function resolveAllowedRolesForAdmin(me) {
  let allowedRoles = ["logistics", "supplier", "visitor"];
  if (me.role === ROLE.ADMIN) {
    allowedRoles = allowedRoles.filter(r => (me.scopes || []).includes(r));
    if (allowedRoles.length === 0) throw new Error("Permission denied");
  }
  return allowedRoles;
}
