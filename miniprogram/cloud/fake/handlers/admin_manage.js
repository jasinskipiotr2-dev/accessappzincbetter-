// miniprogram/cloud/fake/handlers/admin_manage.js
import { ROLE } from "../constants";
import {
  requireAdmin,
  requireAdminManage,
  canManageRole,
  normalizeScopes,
  managedRolesFromScopes,
  getProfileByOpenid,
  getProfileByWechatId,
  isSubsetRoles
} from "../utils";

export async function adminManageList(ctx) {
  const { db, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  let list = (db.admin_users || []).filter(u => u && u.status === "active");

  // Senior can only see self + ADMIN
  if (me.role === ROLE.SENIOR) {
    list = list.filter(u => u.openid === me.openid || u.role === ROLE.ADMIN);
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

  return { ok: true, admins };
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

  // role constraints
  if (nextRole) {
    if (nextRole === ROLE.SUPER) throw new Error("Invalid role");
    if (!canManageRole(me.role, nextRole)) throw new Error("Permission denied");
    target.role = nextRole;
  } else {
    // if no role change, still need permission to edit this target
    if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
  }

  // scope constraints: managed_roles must be subset of me scopes (for role scopes)
  if (!isSubsetRoles(managed_roles, me.scopes || [])) {
    throw new Error("managed_roles must be a subset of your scopes");
  }

  // keep non-role scopes (like admin_manage/event_audit/template_manage) untouched unless you want to manage them too
  const keep = normalizeScopes(target.scopes).filter(s => !["logistics","supplier","visitor"].includes(s));
  const nextScopes = [...keep, ...managed_roles];

  target.scopes = normalizeScopes(nextScopes);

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
