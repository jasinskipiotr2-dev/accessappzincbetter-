// cloudfunctions/app/handlers/auth.js
const { ROLE } = require("../constants");
const { findMe, ensureProfile, getProfileByOpenid } = require("../db");
const { normalizeManagedRoles, managedRolesFromScopes } = require("../utils");

function getStore(db) {
  return db;
}

async function authLogin(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);
  const openid = requesterOpenid;

  try {
    const defaultWechatId = `wx_${openid}`;

    await ensureProfile(store, {
      openid,
      wechatId: defaultWechatId
    });

    const profile = await getProfileByOpenid(store, openid);
    const wechatId = profile ? (profile.wechatId || defaultWechatId) : defaultWechatId;
    const me = await findMe(store, openid);

    if (me) {
      const scopes = Array.isArray(me.scopes) ? me.scopes : [];
      const normalizedManagedRoles = normalizeManagedRoles(me.managed_roles);
      const managed_roles = normalizedManagedRoles.length > 0
        ? normalizedManagedRoles
        : managedRolesFromScopes(scopes);

      return {
        openid,
        wechatId,
        isAdmin: true,
        role: me.role,
        scopes,
        managed_roles
      };
    }

    return {
      openid,
      wechatId,
      isAdmin: false,
      role: ROLE.USER,
      scopes: [],
      managed_roles: []
    };
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "");

    console.error("[authLogin] error:", e);

    // Treat missing collections as a fresh environment.
    if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
      return {
        openid,
        wechatId: `wx_${openid}`,
        isAdmin: false,
        role: ROLE.USER,
        scopes: [],
        managed_roles: []
      };
    }

    throw e;
  }
}

module.exports = {
  authLogin
};