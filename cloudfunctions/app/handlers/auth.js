// cloudfunctions/app/handlers/auth.js
import { ROLE } from "../constants";
import { findMe, ensureProfile, getProfileByOpenid } from "../db";
import { normalizeManagedRoles, managedRolesFromScopes } from "../utils";

function getStore(db) {
  return db;
}

export async function authLogin(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);
  const openid = requesterOpenid;

  try {
    // ensure profile exists (wechatId simulation)
    const defaultWechatId = `wx_${openid}`;
    await ensureProfile(store, { openid, wechatId: defaultWechatId });

    const profile = await getProfileByOpenid(store, openid);
    const wechatId = profile ? (profile.wechatId || defaultWechatId) : defaultWechatId;

    const me = await findMe(store, openid);

    if (me) {
      const scopes = Array.isArray(me.scopes) ? me.scopes : [];
      const managed_roles =
        normalizeManagedRoles(me.managed_roles).length > 0
          ? normalizeManagedRoles(me.managed_roles)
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

    if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
      // collection missing -> treat as fresh env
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