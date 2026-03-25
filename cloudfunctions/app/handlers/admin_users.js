// cloudfunctions/app/handlers/admin_users.js
import { db, now } from "../bootstrap";
import { ROLE } from "../constants";
import { requireAdmin, requireAdminManage, canManageRole } from "../validators";
import { assert, normalizeScopes } from "../utils";
import { findMe } from "../db";

export async function adminListUsers({ openid }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const res = await db.collection("admin_users").limit(200).get();
  let users = res.data || [];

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

  const exists = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  if (exists.data && exists.data.length) throw new Error("Admin already exists");

  await db.collection("admin_users").add({
    data: {
      openid: targetOpenid,
      role: targetRole,
      scopes: targetScopes,
      status: "active",
      created_at: now(),
      created_by: me.openid
    }
  });

  return { ok: true };
}

export async function adminDeleteUser({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  assert(targetOpenid, "Missing openid");

  const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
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

  const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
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

  const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await db.collection("admin_users").doc(target._id).update({
    data: { scopes: normalizeScopes(data && data.scopes) }
  });
  return { ok: true };
}