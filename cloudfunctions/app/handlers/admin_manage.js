// cloudfunctions/app/handlers/admin_manage.js
const { ROLE, ALLOWED_ROLES } = require("../constants");
const { db: cloudDb, findMe, getProfileByOpenid, getProfileByWechatId } = require("../db");
const {
  hasOverlap,
  readManagedRoles,
  splitScopes,
  normalizeManagedRoles,
  rankRole,
  normalizeScopes,
  now
} = require("../utils");
const { requireAdmin, requireAdminManage, canManageRole } = require("../validators");

function getStore(db) {
  return db || cloudDb;
}

async function adminManageList(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const myManaged = readManagedRoles(me);

  const res = await store.collection("admin_users").where({ status: "active" }).limit(200).get();
  let list = res.data || [];

  // Role-level visibility (same as fake)
  if (me.role === ROLE.SENIOR) {
    list = list.filter((u) => u.openid === me.openid || u.role === ROLE.ADMIN);
  } else if (me.role === ROLE.ADMIN) {
    // keep current behavior
  }

  // Managed-roles overlap visibility for non-super
  if (me.role !== ROLE.SUPER) {
    list = list.filter((u) => {
      if (u.openid === me.openid) return true;
      const targetManaged = readManagedRoles(u);
      return hasOverlap(targetManaged, myManaged);
    });
  }

  // attach wechatId + managed_roles
  const admins = [];
  for (const u of list) {
    const p = await getProfileByOpenid(db, u.openid);
    const wechatId = p ? p.wechatId || "" : "";
    admins.push({ ...u, wechatId, managed_roles: readManagedRoles(u) });
  }

  admins.sort((a, b) => {
    const ra = rankRole(a.role);
    const rb = rankRole(b.role);
    if (ra !== rb) return ra - rb;
    return String(a.wechatId || a.openid).localeCompare(String(b.wechatId || b.openid));
  });

  return { ok: true, admins, myManaged };
}

async function adminManageUpdate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const payload = data || {};
  const targetOpenid = String(payload.openid || "").trim();
  const nextRole = String(payload.role || "").trim();
  const requestedManagedRoles = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];

  if (!targetOpenid) throw new Error("Missing openid");

  const q = await store.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
  if (!target) throw new Error("User not found");
  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");

  // role constraints
  let patchedRole = target.role;
  if (nextRole) {
    if (nextRole === ROLE.SUPER) throw new Error("Invalid role");
    if (!canManageRole(me.role, nextRole)) throw new Error("Permission denied");
    patchedRole = nextRole;
  } else {
    if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
  }

  const myManaged = readManagedRoles(me);
  const editableSet = me.role === ROLE.SUPER ? new Set(ALLOWED_ROLES) : new Set(myManaged);

  // normalize requested roles
  const requested = normalizeManagedRoles(requestedManagedRoles);

  for (const r of requested) {
    if (!editableSet.has(String(r))) throw new Error(`Cannot modify role: ${r}`);
  }

  const targetManagedCurrent = readManagedRoles(target);
  const locked = targetManagedCurrent.filter((r) => !editableSet.has(String(r)));
  const nextManaged = Array.from(new Set([...locked, ...requested]));

  if (nextManaged.length === 0) throw new Error("Admin must manage at least one role");

  const { funcScopes } = splitScopes(target.scopes);
  const nextScopes = normalizeScopes([...funcScopes, ...nextManaged]);

  await store.collection("admin_users").doc(target._id).update({
    data: {
      role: patchedRole,
      managed_roles: nextManaged,
      scopes: nextScopes,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminManageDelete(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const targetOpenid = String((data && data.openid) || "").trim();
  if (!targetOpenid) throw new Error("Missing openid");

  const q = await store.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
  if (!target) throw new Error("User not found");

  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  if (me.role !== ROLE.SUPER) {
    const myManaged = readManagedRoles(me);
    const targetManaged = readManagedRoles(target);
    if (!hasOverlap(targetManaged, myManaged)) throw new Error("Permission denied");
  }

  await store.collection("admin_users").doc(target._id).remove();
  return { ok: true };
}

async function adminSearchWechatId(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const qid = String((data && data.wechatId) || "").trim();
  if (!qid) return { ok: true, found: false };

  const p = await getProfileByWechatId(db, qid);
  if (!p) return { ok: true, found: false };

  return { ok: true, found: true, profile: { openid: p.openid, wechatId: p.wechatId } };
}

module.exports = {
  adminManageList,
  adminManageUpdate,
  adminManageDelete,
  adminSearchWechatId
};