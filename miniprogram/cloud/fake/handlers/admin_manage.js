// miniprogram/cloud/fake/handlers/admin_manage.js
import { ROLE, ALLOWED_ROLES } from "../constants";
import {
  requireAdmin,
  requireAdminManage,
  canManageRole,
  normalizeScopes,
  normalizeManagedRoles,
  managedRolesFromScopes,
  getProfileByOpenid,
  getProfileByWechatId
} from "../utils";

function toSet(arr) {
  return new Set((arr || []).map((x) => String(x)));
}

function hasOverlap(a, b) {
  const A = toSet(a);
  for (const x of (b || [])) if (A.has(String(x))) return true;
  return false;
}

// ✅ roles = managed_roles 優先；若空才從 scopes 推回來（相容舊資料）
function readManagedRoles(adminUser) {
  const mr = normalizeManagedRoles(adminUser && adminUser.managed_roles);
  if (mr.length > 0) return mr;
  return managedRolesFromScopes((adminUser && adminUser.scopes) || []);
}

// ✅ 把 scopes 分成：功能 scopes / role scopes
function splitScopes(scopes) {
  const norm = normalizeScopes(scopes);
  const roleScopes = norm.filter((s) => ALLOWED_ROLES.includes(String(s)));
  const funcScopes = norm.filter((s) => !ALLOWED_ROLES.includes(String(s)));
  return { funcScopes, roleScopes };
}

export async function adminManageList(ctx) {
  const { db, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const myManaged = readManagedRoles(me); // ✅ 用 managed_roles 優先

  let list = (db.admin_users || []).filter((u) => u && u.status === "active");

  // ---- Role-level visibility (existing rule) ----
  if (me.role === ROLE.SENIOR) {
    // Senior: can see self + ADMIN only
    list = list.filter((u) => u.openid === me.openid || u.role === ROLE.ADMIN);
  } else if (me.role === ROLE.ADMIN) {
    // Admin: 你目前設計仍允許看到部分 admin（重疊 managed roles）
    // 若你想更嚴格：只看自己，可改這行：list = list.filter(u => u.openid === me.openid);
  }

  // ---- Managed-roles scope visibility ----
  // SUPER sees all (no filtering)
  if (me.role !== ROLE.SUPER) {
    list = list.filter((u) => {
      if (u.openid === me.openid) return true;
      const targetManaged = readManagedRoles(u);
      return hasOverlap(targetManaged, myManaged);
    });
  }

  // attach wechatId + managed_roles (display)
  const admins = list.map((u) => {
    const p = getProfileByOpenid(db, u.openid);
    const wechatId = p ? (p.wechatId || "") : "";
    const managed_roles = readManagedRoles(u);
    return { ...u, wechatId, managed_roles };
  });

  // sort: SUPER > SENIOR > ADMIN > by wechatId/openid
  const rank = (r) => (r === ROLE.SUPER ? 0 : r === ROLE.SENIOR ? 1 : 2);
  admins.sort((a, b) => {
    const ra = rank(a.role),
      rb = rank(b.role);
    if (ra !== rb) return ra - rb;
    return String(a.wechatId || a.openid).localeCompare(String(b.wechatId || b.openid));
  });

  return { ok: true, admins, myManaged };
}

export async function adminManageUpdate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const payload = data || {};
  const openid = String(payload.openid || "").trim();
  const nextRole = String(payload.role || "").trim();
  const requestedManagedRoles = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];

  if (!openid) throw new Error("Missing openid");

  const target = (db.admin_users || []).find((u) => u && u.openid === openid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");

  // ---- Role constraints ----
  if (nextRole) {
    if (nextRole === ROLE.SUPER) throw new Error("Invalid role");
    if (!canManageRole(me.role, nextRole)) throw new Error("Permission denied");
    target.role = nextRole;
  } else {
    if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
  }

  // ---- Managed-role constraints (partial-edit with locks) ----
  const myManaged = readManagedRoles(me);
  const editableSet = me.role === ROLE.SUPER ? new Set(ALLOWED_ROLES) : new Set(myManaged);

  // 1) normalize requested roles (only allowed roles, uniq)
  const requested = normalizeManagedRoles(requestedManagedRoles);

  // 2) reject any requested role not editable by me
  for (const r of requested) {
    if (!editableSet.has(String(r))) {
      throw new Error(`Cannot modify role: ${r}`);
    }
  }

  // 3) read target current managed roles (prefer managed_roles)
  const targetManagedCurrent = readManagedRoles(target);

  // 4) lock the roles I cannot edit (keep them unchanged)
  const locked = targetManagedCurrent.filter((r) => !editableSet.has(String(r)));

  // 5) new managed roles = locked + requested (requested is editable set only)
  const nextManaged = Array.from(new Set([...locked, ...requested]));

  if (nextManaged.length === 0) {
    throw new Error("Admin must manage at least one role");
  }

  // 6) keep target functional scopes (admin_manage/event_audit/...) but remove old role scopes
  const { funcScopes } = splitScopes(target.scopes);

  // 7) write back with consistency:
  //    - managed_roles is the source of truth
  //    - scopes = funcScopes + managed_roles (for compatibility)
  target.managed_roles = nextManaged;
  target.scopes = normalizeScopes([...funcScopes, ...nextManaged]);

  setDb(db);
  return { ok: true };
}

export async function adminManageDelete(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const openid = String((data && data.openid) || "").trim();
  if (!openid) throw new Error("Missing openid");

  const idx = (db.admin_users || []).findIndex((u) => u && u.openid === openid);
  if (idx < 0) throw new Error("User not found");

  const target = db.admin_users[idx];
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  // managed-role overlap check for non-super
  if (me.role !== ROLE.SUPER) {
    const myManaged = readManagedRoles(me);
    const targetManaged = readManagedRoles(target);
    if (!hasOverlap(targetManaged, myManaged)) throw new Error("Permission denied");
  }

  db.admin_users.splice(idx, 1);
  setDb(db);
  return { ok: true };
}

export async function adminSearchWechatId(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const q = String((data && data.wechatId) || "").trim();
  if (!q) return { ok: true, found: false };

  const p = getProfileByWechatId(db, q);
  if (!p) return { ok: true, found: false };

  return { ok: true, found: true, profile: { openid: p.openid, wechatId: p.wechatId } };
}
