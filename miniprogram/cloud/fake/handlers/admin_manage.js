// miniprogram/cloud/fake/handlers/admin_manage.js
import { ROLE, ALLOWED_ROLES } from "../constants";
import {
  requireAdmin,
  requireAdminManage,
  canManageRole,
  normalizeScopes,
  managedRolesFromScopes,
  getProfileByOpenid,
  getProfileByWechatId
} from "../utils";

function toSet(arr) {
  return new Set((arr || []).map(String));
}

function intersect(a, b) {
  const A = toSet(a);
  for (const x of (b || [])) if (A.has(String(x))) return true;
  return false;
}

export async function adminManageList(ctx) {
  const { db, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const myManaged = managedRolesFromScopes(me.scopes || []);

  let list = (db.admin_users || []).filter(u => u && u.status === "active");

  // ---- Role-level visibility (existing rule) ----
  if (me.role === ROLE.SENIOR) {
    // Senior can only see self + ADMIN
    list = list.filter(u => u.openid === me.openid || u.role === ROLE.ADMIN);
  } else if (me.role === ROLE.ADMIN) {
    // Admin: can only see self (role-level). We'll still allow showing peers by managed-scope overlap,
    // but Admin cannot edit anyway. If you want "admin_manage" admins to see peers, keep it.
    // (Requirement says: admin sees subset within scope. We'll allow it.)
  }

  // ---- Managed-roles scope visibility (NEW) ----
  // SUPER sees all (no filtering)
  if (me.role !== ROLE.SUPER) {
    list = list.filter(u => {
      if (u.openid === me.openid) return true;
      const targetManaged = managedRolesFromScopes(u.scopes || []);
      return intersect(targetManaged, myManaged);
    });
  }

  // attach wechatId + managed_roles for display
  const admins = list.map(u => {
    const p = getProfileByOpenid(db, u.openid);
    const wechatId = p ? (p.wechatId || "") : "";
    const managed_roles = managedRolesFromScopes(u.scopes || []);
    return { ...u, wechatId, managed_roles };
  });

  // sort: SUPER > SENIOR > ADMIN > by wechatId
  const rank = (r) => (r === ROLE.SUPER ? 0 : r === ROLE.SENIOR ? 1 : 2);
  admins.sort((a, b) => {
    const ra = rank(a.role), rb = rank(b.role);
    if (ra !== rb) return ra - rb;
    return String(a.wechatId || a.openid).localeCompare(String(b.wechatId || b.openid));
  });

  return {
    ok: true,
    admins,
    myManaged // optional: useful for debugging/UI, harmless
  };
}

export async function adminManageUpdate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const payload = data || {};
  const openid = String(payload.openid || "").trim();
  const nextRole = String(payload.role || "").trim();
  const managed_roles = Array.isArray(payload.managed_roles) ? payload.managed_roles.map(String) : [];

  if (!openid) throw new Error("Missing openid");

  const target = (db.admin_users || []).find(u => u && u.openid === openid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");

  // ---- role constraints (existing) ----
  if (nextRole) {
    if (nextRole === ROLE.SUPER) throw new Error("Invalid role");
    if (!canManageRole(me.role, nextRole)) throw new Error("Permission denied");
    target.role = nextRole;
  } else {
    if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
  }

  // ---- scope constraints (NEW: partial-edit with locks) ----
  const myManaged = managedRolesFromScopes(me.scopes || []);
  const editableSet = me.role === ROLE.SUPER ? new Set(ALLOWED_ROLES) : new Set(myManaged);

  // Reject any attempt to modify roles outside editable set
  for (const r of managed_roles) {
    const k = String(r);
    if (!editableSet.has(k)) {
      throw new Error(`Cannot modify role: ${k}`);
    }
  }

  const targetScopesNorm = normalizeScopes(target.scopes);
  const targetManagedCurrent = managedRolesFromScopes(targetScopesNorm);

  const keepNonRoleScopes = targetScopesNorm.filter(s => !ALLOWED_ROLES.includes(String(s)));
  const keepUneditableRoleScopes = targetManagedCurrent.filter(r => !editableSet.has(String(r)));

  // what requester wants (editable roles only)
  const nextEditableRoles = managed_roles.filter(r => editableSet.has(String(r)));

  // final role scopes = (uneditable existing) + (editable requested)
  const nextRoleScopes = Array.from(new Set([...keepUneditableRoleScopes, ...nextEditableRoles]));

  if (nextRoleScopes.length === 0) {
    throw new Error("Admin must manage at least one role");
  }

  target.scopes = normalizeScopes([...keepNonRoleScopes, ...nextRoleScopes]);

  setDb(db);
  return { ok: true };
}

export async function adminManageDelete(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const openid = String((data && data.openid) || "").trim();
  if (!openid) throw new Error("Missing openid");

  const idx = (db.admin_users || []).findIndex(u => u && u.openid === openid);
  if (idx < 0) throw new Error("User not found");

  const target = db.admin_users[idx];
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  // NEW: managed-role scope visibility also applies to delete (non-super)
  if (me.role !== ROLE.SUPER) {
    const myManaged = managedRolesFromScopes(me.scopes || []);
    const targetManaged = managedRolesFromScopes(target.scopes || []);
    const hasOverlap = intersect(targetManaged, myManaged);
    if (!hasOverlap) throw new Error("Permission denied");
  }

  db.admin_users.splice(idx, 1);
  setDb(db);
  return { ok: true };
}

// 保留：如果你之後還要 wechatId search（目前 invite 已不用）也可留著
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
