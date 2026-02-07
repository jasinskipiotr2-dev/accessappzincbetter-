// miniprogram/cloud/fake/utils.js
import { DEV_OPENID_KEY, ROLE, ALLOWED_ROLES } from "./constants";

export function now() {
  return Date.now();
}

export function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes
    .map((s) => String(s).trim())
    .filter(Boolean);
}

export function normalizeManagedRoles(roles) {
  if (!Array.isArray(roles)) return [];
  // ✅ 只允許 ALLOWED_ROLES，並去重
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

export function uniq(list) {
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
  return (db.admin_users || []).find((u) => u.openid === openid && u.status === "active") || null;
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
  return (db.user_profiles || []).find((p) => p.openid === openid) || null;
}

export function getProfileByWechatId(db, wechatId) {
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  return (db.user_profiles || []).find((p) => String(p.wechatId || "").trim() === w) || null;
}

export function ensureProfile(db, { openid, wechatId }) {
  db.user_profiles = db.user_profiles || [];
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  let p = db.user_profiles.find((x) => x.openid === oid);
  const t = now();

  if (!p) {
    p = { openid: oid, wechatId: wid || `wx_${oid}`, created_at: t, updated_at: t };
    db.user_profiles.push(p);
  } else {
    if (wid && wid !== String(p.wechatId || "").trim()) {
      p.wechatId = wid;
      p.updated_at = t;
    }
  }
  return p;
}

export function managedRolesFromScopes(scopes) {
  const set = new Set(normalizeScopes(scopes));
  // ✅ 用 ALLOWED_ROLES 做交集，避免 utils 硬編 role keys
  return ALLOWED_ROLES.filter((r) => set.has(r));
}

export function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of childRoles || []) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

export function getPendingInvitesForOpenid(db, openid) {
  const oid = String(openid || "").trim();
  if (!oid) return [];
  return (db.admin_invites || []).filter(
    (inv) => inv && inv.status === "pending" && String(inv.to_openid || "").trim() === oid
  );
}

/**
 * ✅ 你的 seed/admin bootstrap 會用到
 * ✅ 同步 managed_roles <-> scopes，避免資料不一致導致後端 filter 出錯
 */
export function upsertAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const openid = String(record.openid || "").trim();
  if (!openid) return;

  const role = String(record.role || ROLE.ADMIN).trim();

  // 1) 先拿 incoming scopes / managed_roles
  const incomingScopes = normalizeScopes(record.scopes);
  const incomingManaged = normalizeManagedRoles(record.managed_roles);

  // 2) 統一規則：
  // - SUPER/SENIOR：managed_roles 固定全 ALLOWED_ROLES（你要更嚴格也可改）
  // - ADMIN：優先用 managed_roles；若沒給，就從 scopes 推回來
  let finalManaged = [];
  if (role === ROLE.SUPER || role === ROLE.SENIOR) {
    finalManaged = ALLOWED_ROLES.slice();
  } else {
    finalManaged = incomingManaged.length > 0 ? incomingManaged : managedRolesFromScopes(incomingScopes);
  }

  // 3) scopes 保留原有功能性 scope，同時確保包含 managed_roles（三個角色）
  const finalScopes = uniq([...(incomingScopes || []), ...(finalManaged || [])]);

  const fixed = {
    openid,
    role,
    scopes: finalScopes,
    managed_roles: finalManaged,
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system"
  };

  const idx = db.admin_users.findIndex((u) => u.openid === openid);

  if (idx >= 0) {
    db.admin_users[idx] = {
      ...db.admin_users[idx],
      ...fixed,
      // keep original created_at/created_by if exists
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
        (String(f.plateProvince || "") + String(f.plateNumber || "")) ||
        f.plateNumber ||
        ""
    ).trim();
    return { name, plate };
  }

  const name = String(f.name || "").trim();
  const plate = String(f.plateNumberFull || f.plateNumber || f.plate || "").trim();
  return { name, plate };
}

/**
 * ✅ 核心修正：用「managed_roles 優先、scopes fallback」
 * 不再硬寫 ["logistics","supplier","visitor"]，而是用 ALLOWED_ROLES
 */
export function resolveAllowedRolesForAdmin(me) {
  if (!me) throw new Error("Permission denied");

  const role = String(me.role || "").trim();

  // SUPER/SENIOR 預設全看（若你要改成依 managed_roles/scopes，也可以）
  if (role === ROLE.SUPER || role === ROLE.SENIOR) {
    return ALLOWED_ROLES.slice();
  }

  // ADMIN：優先看 managed_roles
  const managed = normalizeManagedRoles(me.managed_roles);
  if (managed.length > 0) return managed;

  // fallback：從 scopes 推回來
  const fromScopes = managedRolesFromScopes(me.scopes);
  if (fromScopes.length === 0) throw new Error("Permission denied");
  return fromScopes;
}
