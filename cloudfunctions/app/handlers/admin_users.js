// cloudfunctions/app/handlers/admin_users.js
const { ROLE } = require("../constants");
const {
  db: cloudDb,
  findMe,
  findAdminByOpenid,
  listAdminUsers,
  upsertAdmin
} = require("../db");
const { assert, normalizeScopes, now } = require("../utils");
const { requireAdmin, requireAdminManage, canManageRole } = require("../validators");

function getStore(db) {
  return db || cloudDb;
}

async function adminListUsers(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  let users = await listAdminUsers(store);

  if (me.role === ROLE.SENIOR) {
    users = users.filter((u) => u.role === ROLE.ADMIN || u.openid === me.openid);
  }

  return { users };
}

async function adminCreateUser(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  const newUser = (data && data.newUser) || {};
  const targetOpenid = String(newUser.openid || "").trim();
  const targetRole = String(newUser.role || ROLE.ADMIN).trim();
  const targetScopes = normalizeScopes(newUser.scopes);

  assert(targetOpenid, "Missing newUser.openid");

  if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
  if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");

  const exists = await findAdminByOpenid(store, targetOpenid);

  if (exists) throw new Error("Admin already exists");

  await upsertAdmin(store, {
    openid: targetOpenid,
    role: targetRole,
    scopes: targetScopes,
    status: "active",
    created_at: now(),
    created_by: me.openid
  });

  return { ok: true };
}

async function adminDeleteUser(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();

  assert(targetOpenid, "Missing openid");

  const target = await findAdminByOpenid(store, targetOpenid);

  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await store.collection("admin_users").doc(target._id).remove();

  return { ok: true };
}

async function adminSetStatus(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  const targetStatus = String((data && data.status) || "").trim();

  assert(targetOpenid, "Missing openid");

  if (!(targetStatus === "active" || targetStatus === "disabled")) {
    throw new Error("Invalid status");
  }

  const target = await findAdminByOpenid(store, targetOpenid);

  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await store.collection("admin_users").doc(target._id).update({
    data: {
      status: targetStatus,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminUpdateScopes(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();

  assert(targetOpenid, "Missing openid");

  const target = await findAdminByOpenid(store, targetOpenid);

  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  await upsertAdmin(store, {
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

module.exports = {
  adminListUsers,
  adminCreateUser,
  adminDeleteUser,
  adminSetStatus,
  adminUpdateScopes
};