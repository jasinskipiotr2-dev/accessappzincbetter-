// miniprogram/cloud/fake/handlers/auth.js
const { ROLE, DEMO_USERS, DB_CAP } = require("../constants");
const { findMe, ensureProfile, getProfileByOpenid } = require("../db");
const { now, normalizeManagedRoles, managedRolesFromScopes } = require("../utils");

function getStore(db) {
  return db;
}

async function authLogin(ctx) {
  const { db, requesterOpenid, setDb } = ctx;
  const store = getStore(db);
  const openid = requesterOpenid;

  const defaultWechatId = `wx_${openid}`;

  await ensureProfile(store, {
    openid,
    wechatId: defaultWechatId
  });

  const profile = await getProfileByOpenid(store, openid);
  const wechatId = profile ? (profile.wechatId || defaultWechatId) : defaultWechatId;
  const me = await findMe(store, openid);

  if (setDb) {
    setDb(store);
  }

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
}

// Fake-only development helpers for login switching and local cleanup.
async function devListLoginOpenids(ctx) {
  const { db } = ctx;
  const store = getStore(db);

  const presets = [
    "fake-super-admin",
    "fake-senior-admin",
    "fake-admin-logistics",

    DEMO_USERS.logistics,
    DEMO_USERS.supplier,
    DEMO_USERS.visitor,

    "fake-user-example"
  ];

  const admins = (store.admin_users || []).map((u) => u.openid);
  const users = store.dev_user_openids || [];

  const set = new Set();
  const merged = [];

  [...presets, ...admins, ...users].forEach((id) => {
    const openid = String(id || "").trim();

    if (!openid) return;
    if (set.has(openid)) return;

    set.add(openid);
    merged.push(openid);
  });

  return { openids: merged };
}

async function devGenerateUserOpenid(ctx) {
  const { db, setDb } = ctx;
  const store = getStore(db);

  const openid = `fake-user-${now()}`;

  store.dev_user_openids = store.dev_user_openids || [];
  store.dev_user_openids.unshift(openid);
  store.dev_user_openids = store.dev_user_openids.slice(0, DB_CAP.dev_user_openids);

  await ensureProfile(store, {
    openid,
    wechatId: `wx_${openid}`
  });

  setDb(store);

  wx.setStorageSync("DEV_CURRENT_OPENID", openid);

  return {
    ok: true,
    openid
  };
}

async function devDeleteUserOpenid(ctx) {
  const { db, data, setDb } = ctx;
  const store = getStore(db);

  const { openid } = data || {};
  const target = String(openid || "").trim();

  if (!target) throw new Error("Missing openid");

  if (!target.startsWith("fake-user-")) {
    throw new Error("Only fake-user-* can be deleted");
  }

  store.dev_user_openids = store.dev_user_openids || [];

  const beforeDev = store.dev_user_openids.length;

  store.dev_user_openids = store.dev_user_openids.filter(
    (id) => String(id) !== target
  );

  function purgeByOpenid(arr, key = "openid") {
    if (!Array.isArray(arr)) {
      return { arr: [], removed: 0 };
    }

    const before = arr.length;

    const next = arr.filter(
      (x) => !(x && String(x[key] || "").trim() === target)
    );

    return {
      arr: next,
      removed: before - next.length
    };
  }

  function purgeEventRecords(arr) {
    if (!Array.isArray(arr)) {
      return { arr: [], removed: 0 };
    }

    const before = arr.length;

    const next = arr.filter((x) => {
      if (!x) return false;

      const actor = String(x.actor || "").trim();

      return actor !== target;
    });

    return {
      arr: next,
      removed: before - next.length
    };
  }

  store.user_profiles = store.user_profiles || [];

  const beforeProfiles = store.user_profiles.length;

  store.user_profiles = store.user_profiles.filter(
    (p) => !(p && String(p.openid || "").trim() === target)
  );

  store.admin_users = store.admin_users || [];

  const beforeAdmins = store.admin_users.length;

  store.admin_users = store.admin_users.filter(
    (u) => !(u && String(u.openid || "").trim() === target)
  );

  store.admin_invites = store.admin_invites || [];

  const beforeInvites = store.admin_invites.length;

  store.admin_invites = store.admin_invites.filter((inv) => {
    if (!inv) return false;

    const from = String(inv.from_openid || "").trim();
    const redeemed = String(inv.redeemed_by || "").trim();

    return from !== target && redeemed !== target;
  });

  const r1 = purgeByOpenid(store.basic_forms || [], "openid");

  store.basic_forms = r1.arr;

  const r2 = purgeByOpenid(store.safety_agreements || [], "openid");

  store.safety_agreements = r2.arr;

  const r3 = purgeByOpenid(store.events || [], "openid");

  store.events = r3.arr;

  const r4 = purgeByOpenid(store.exit_forms || [], "openid");

  store.exit_forms = r4.arr;

  const r5 = purgeEventRecords(store.event_records || []);

  store.event_records = r5.arr;

  setDb(store);

  const current = wx.getStorageSync("DEV_CURRENT_OPENID");

  if (String(current) === target) {
    wx.setStorageSync("DEV_CURRENT_OPENID", "fake-super-admin");
  }

  return {
    ok: true,
    removed: {
      dev_user_openids: beforeDev - (store.dev_user_openids || []).length,
      user_profiles: beforeProfiles - (store.user_profiles || []).length,
      admin_users: beforeAdmins - (store.admin_users || []).length,
      admin_invites: beforeInvites - (store.admin_invites || []).length,
      basic_forms: r1.removed,
      safety_agreements: r2.removed,
      events: r3.removed,
      exit_forms: r4.removed,
      event_records: r5.removed
    }
  };
}

module.exports = {
  authLogin,
  devListLoginOpenids,
  devGenerateUserOpenid,
  devDeleteUserOpenid
};