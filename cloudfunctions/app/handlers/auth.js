// cloudfunctions/app/handlers/auth.js
const { ROLE } = require("../constants");
const { findMe, ensureProfile, getProfileByOpenid } = require("../db");
const { normalizeManagedRoles, managedRolesFromScopes } = require("../utils");

async function authLogin({ openid }) {
  try {
    // ensure profile exists (wechatId simulation)
    const defaultWechatId = `wx_${openid}`;
    await ensureProfile({ openid, wechatId: defaultWechatId });

    const profile = await getProfileByOpenid(openid);
    const wechatId = profile ? profile.wechatId || defaultWechatId : defaultWechatId;

    const me = await findMe(openid);

    if (me) {
      const scopes = Array.isArray(me.scopes) ? me.scopes : [];
      const managed_roles =
        normalizeManagedRoles(me.managed_roles).length > 0
          ? normalizeManagedRoles(me.managed_roles)
          : managedRolesFromScopes(scopes);

      // pendingInvite：fake 目前其實沒有有效 to_openid 綁定，所以這裡先固定 false
      return {
        openid,
        wechatId,
        isAdmin: true,
        role: me.role,
        scopes,
        managed_roles,
        pendingInvite: false
      };
    }

    return {
      openid,
      wechatId,
      isAdmin: false,
      role: ROLE.USER,
      scopes: [],
      managed_roles: [],
      pendingInvite: false
    };
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "");
    console.error("[authLogin] error:", e);

    if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
      // collection missing -> treat as fresh env
      return { openid, isAdmin: false, role: ROLE.USER, scopes: [], managed_roles: [], pendingInvite: false };
    }
    throw e;
  }
}

module.exports = { authLogin };
