// miniprogram/cloud/fake/handlers/admin_users.js
import { ROLE } from "../constants";
import { requireAdmin, requireAdminManage, canManageRole } from "../validators";
import { now, normalizeScopes } from "../utils";
import { listAdminUsers, findAdminByOpenid, upsertAdmin } from "../db";

export async function adminListUsers(ctx) {
  const { db, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  let users = listAdminUsers(db);
  if (me.role === ROLE.SENIOR) {
    users = users.filter((u) => u.role === ROLE.ADMIN || u.openid === me.openid);
  }
  return { users };
}

export async function adminCreateUser(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const newUser = (data && data.newUser) || {};
  const targetOpenid = String(newUser.openid || "").trim();
  const targetRole = String(newUser.role || ROLE.ADMIN).trim();
  const targetScopes = normalizeScopes(newUser.scopes);

  if (!targetOpenid) throw new Error("Missing newUser.openid");
  if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
  if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");
  if (findAdminByOpenid(db, targetOpenid)) throw new Error("Admin already exists");

  upsertAdmin(db, {
    openid: targetOpenid,
    role: targetRole,
    scopes: targetScopes,
    status: "active",
    created_at: now(),
    created_by: me.openid
  });

  setDb(db);
  return { ok: true };
}

export async function adminDeleteUser(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const { openid } = data || {};
  const targetOpenid = String(openid || "").trim();
  if (!targetOpenid) throw new Error("Missing openid");

  const idx = listAdminUsers(db).findIndex((u) => u && u.openid === targetOpenid);
  if (idx < 0) throw new Error("User not found");

  const target = db.admin_users[idx];
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  db.admin_users.splice(idx, 1);
  setDb(db);
  return { ok: true };
}

export async function adminSetStatus(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const { openid, status } = data || {};
  const targetOpenid = String(openid || "").trim();
  const targetStatus = String(status || "").trim();
  if (!targetOpenid) throw new Error("Missing openid");
  if (targetStatus !== "active" && targetStatus !== "disabled") throw new Error("Invalid status");

  const target = findAdminByOpenid(db, targetOpenid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  target.status = targetStatus;
  setDb(db);
  return { ok: true };
}

export async function adminUpdateScopes(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const { openid, scopes } = data || {};
  const targetOpenid = String(openid || "").trim();
  if (!targetOpenid) throw new Error("Missing openid");

  const target = findAdminByOpenid(db, targetOpenid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  upsertAdmin(db, {
    ...target,
    openid: target.openid,
    role: target.role,
    scopes: normalizeScopes(scopes),
    status: target.status || "active",
    created_at: target.created_at,
    created_by: target.created_by
  });

  setDb(db);
  return { ok: true };
}