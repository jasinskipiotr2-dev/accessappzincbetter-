// miniprogram/cloud/fake/handlers/admin_users.js
const { ROLE } = require("../constants");
const {
  listAdminUsers,
  findAdminByOpenid,
  upsertAdmin,
  findMe
} = require("../db");
const { assert, now, normalizeScopes } = require("../utils");
const { requireAdmin, requireAdminManage, canManageRole } = require("../validators");

function getStore(db) {
  return db;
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
  const { db, data, requesterOpenid, setDb } = ctx;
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

  setDb(store);

  return { ok: true };
}

async function adminDeleteUser(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();

  assert(targetOpenid, "Missing openid");

  const target = await findAdminByOpenid(store, targetOpenid);

  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  const idx = (store.admin_users || []).findIndex((u) => u && u.openid === targetOpenid);

  if (idx < 0) throw new Error("User not found");

  store.admin_users.splice(idx, 1);
  setDb(store);

  return { ok: true };
}

async function adminSetStatus(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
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

  target.status = targetStatus;
  target.updated_at = now();

  setDb(store);

  return { ok: true };
}

async function adminUpdateScopes(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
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

  setDb(store);

  return { ok: true };
}

module.exports = {
  adminListUsers,
  adminCreateUser,
  adminDeleteUser,
  adminSetStatus,
  adminUpdateScopes
};