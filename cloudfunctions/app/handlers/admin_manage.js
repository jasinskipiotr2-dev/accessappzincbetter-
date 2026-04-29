// cloudfunctions/app/handlers/admin_manage.js
const { ROLE, ALLOWED_ROLES } = require("../constants");
const { db: cloudDb, findMe } = require("../db");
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

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function normalizeAdminName(v) {
  const s = safeTrim(v);
  return s.slice(0, 32);
}

function pickAdminName(u) {
  return safeTrim(
    u && (
      u.adminName ||
      u.admin_name ||
      u.displayName ||
      u.display_name ||
      u.nickname ||
      u.nickName
    )
  );
}

function canUseAdminManage(me) {
  if (!me) return false;
  if (me.role === ROLE.SUPER || me.role === ROLE.SENIOR) return true;

  const scopes = Array.isArray(me.scopes) ? me.scopes.map(String) : [];
  return scopes.includes("admin_manage");
}

async function getAdminByOpenid(db, openid) {
  const oid = safeTrim(openid);
  if (!oid) return null;

  const store = getStore(db);
  const q = await store.collection("admin_users").where({ openid: oid }).limit(1).get();
  return (q.data && q.data[0]) || null;
}

async function getAdminNameByOpenid(db, openid) {
  const u = await getAdminByOpenid(db, openid);
  return pickAdminName(u);
}

async function adminManageList(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  const canManageAdmins = canUseAdminManage(me);
  const myManaged = readManagedRoles(me);

  const res = await store.collection("admin_users").where({ status: "active" }).limit(200).get();
  let list = res.data || [];

  if (!canManageAdmins) {
    // 普通 admin：只允許看到自己，用於修改自己的顯示名稱 / 移除自己的管理員權限
    list = list.filter((u) => u.openid === me.openid);
  }

  const admins = [];
  for (const u of list) {
    const adminName = pickAdminName(u);
    const inviterOpenid = safeTrim(u.created_by);
    const inviterName = await getAdminNameByOpenid(db, inviterOpenid);

    admins.push({
      ...u,

      // frontend display fields
      adminName,
      displayName: adminName,
      inviterName,

      // keep openid only for internal actions
      managed_roles: readManagedRoles(u),
      inviter_openid: inviterOpenid
    });
  }

  admins.sort((a, b) => {
    const ra = rankRole(a.role);
    const rb = rankRole(b.role);
    if (ra !== rb) return ra - rb;
    return String(pickAdminName(a) || a.openid).localeCompare(String(pickAdminName(b) || b.openid));
  });

  return {
    ok: true,
    admins,
    myManaged,
    myAdminName: pickAdminName(me),
    myOpenid: safeTrim(me.openid || requesterOpenid),
    canManageAdmins
  };
}

async function adminManageUpdate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  const payload = data || {};
  const targetOpenid = safeTrim(payload.openid);
  const nextRole = safeTrim(payload.role);
  const nextAdminName = normalizeAdminName(payload.adminName || payload.admin_name);
  const hasAdminNamePatch =
    Object.prototype.hasOwnProperty.call(payload, "adminName") ||
    Object.prototype.hasOwnProperty.call(payload, "admin_name");

  const requestedManagedRoles = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];

  if (!targetOpenid) throw new Error("Missing openid");

  const q = await store.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
  if (!target) throw new Error("User not found");

  const isSelf = targetOpenid === requesterOpenid;

  // allow any admin to update only their own adminName
  const isSelfNameOnly =
    isSelf &&
    hasAdminNamePatch &&
    !nextRole &&
    requestedManagedRoles.length === 0;

  if (isSelfNameOnly) {
    await store.collection("admin_users").doc(target._id).update({
      data: {
        adminName: nextAdminName,
        admin_name: nextAdminName,
        displayName: nextAdminName,
        display_name: nextAdminName,
        updated_at: now()
      }
    });

    return { ok: true };
  }

  requireAdminManage(me);

  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");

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

  const updateData = {
    role: patchedRole,
    managed_roles: nextManaged,
    scopes: nextScopes,
    updated_at: now()
  };

  if (hasAdminNamePatch) {
    updateData.adminName = nextAdminName;
    updateData.admin_name = nextAdminName;
    updateData.displayName = nextAdminName;
    updateData.display_name = nextAdminName;
  }

  await store.collection("admin_users").doc(target._id).update({
    data: updateData
  });

  return { ok: true };
}

async function adminManageDelete(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  const targetOpenid = safeTrim(data && data.openid);
  if (!targetOpenid) throw new Error("Missing openid");

  const q = await store.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
  const target = (q.data && q.data[0]) || null;
  if (!target) throw new Error("User not found");

  const isSelf = targetOpenid === requesterOpenid;

  // ✅ 允許管理員移除自己的管理員權限
  if (isSelf) {
    if (target.role === ROLE.SUPER) {
      const superQ = await store.collection("admin_users").where({
        role: ROLE.SUPER,
        status: "active"
      }).limit(20).get();

      const activeSupers = (superQ.data || []).filter((u) => u && u.openid);
      if (activeSupers.length <= 1) {
        throw new Error("Cannot remove the last SUPER_ADMIN");
      }
    }

    await store.collection("admin_users").doc(target._id).remove();
    return { ok: true, selfRemoved: true };
  }

  requireAdminManage(me);

  if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
  if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

  if (me.role !== ROLE.SUPER) {
    const myManaged = readManagedRoles(me);
    const targetManaged = readManagedRoles(target);
    if (!hasOverlap(targetManaged, myManaged)) throw new Error("Permission denied");
  }

  await store.collection("admin_users").doc(target._id).remove();
  return { ok: true, selfRemoved: false };
}

module.exports = {
  adminManageList,
  adminManageUpdate,
  adminManageDelete
};