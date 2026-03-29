// cloudfunctions/app/handlers/admin_users.js
import { db, now } from "../bootstrap";
import { ROLE } from "../constants";
import { requireAdmin, requireAdminManage, canManageRole } from "../validators";
import { assert, normalizeScopes } from "../utils";
import { findMe, findAdminByOpenid, listAdminUsers, upsertAdmin } from "../db";

export async function adminListUsers({ openid }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  let users = await listAdminUsers();

  if (me.role === ROLE.SENIOR) {
    users = users.filter((u) => u.role === ROLE.ADMIN || u.openid === me.openid);
  }
  return { users };
}

export async function adminCreateUser({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const newUser = (data && data.newUser) || {};
  const targetOpenid = String(newUser.openid || "").trim();
  const targetRole = String(newUser.role || ROLE.ADMIN).trim();
  const targetScopes = normalizeScopes(newUser.scopes);

  assert(targetOpenid, "Missing newUser.openid");
  if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
  if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");

  const exists = await findAdminByOpenid(targetOpenid);
  if (exists) throw new Error("Admin already exists");

  await upsertAdmin({
    openid: targetOpenid,
    role: targetRole,
    scopes: targetScopes,
    status: "active",
    created_at: now(),
    created_by: me.openid
  });

  return { ok: true };
}

export async function adminDeleteUser({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  assert(targetOpenid, "Missing openid");

  const target = await findAdminByOpenid(targetOpenid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await db.collection("admin_users").doc(target._id).remove();
  return { ok: true };
}

export async function adminSetStatus({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  const targetStatus = String((data && data.status) || "").trim();
  assert(targetOpenid, "Missing openid");
  if (!(targetStatus === "active" || targetStatus === "disabled")) throw new Error("Invalid status");

  const target = await findAdminByOpenid(targetOpenid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await db.collection("admin_users").doc(target._id).update({
    data: { status: targetStatus }
  });
  return { ok: true };
}

export async function adminUpdateScopes({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  assert(targetOpenid, "Missing openid");

  const target = await findAdminByOpenid(targetOpenid);
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await upsertAdmin({
    ...target,
    openid: target.openid,
    role: target.role,
    scopes: normalizeScopes(data && data.scopes),
    status: target.status || "active",
    created_at: target.created_at,
    created_by: target.created_by
  });

  return { ok: true };
}