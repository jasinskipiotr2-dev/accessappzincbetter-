// miniprogram/cloud/fake/handlers/auth.js
import { ROLE, DEMO_USERS, DB_CAP } from "../constants";
import { now, findMe, ensureProfile, getProfileByOpenid, getPendingInvitesForOpenid } from "../utils";

export async function authLogin(ctx) {
  const { db, requesterOpenid } = ctx;
  const openid = requesterOpenid;

  // ✅ ensure profile exists (simulate wechatid)
  const defaultWechatId = `wx_${openid}`;
  ensureProfile(db, { openid, wechatId: defaultWechatId });

  const profile = getProfileByOpenid(db, openid);
  const wechatId = profile ? (profile.wechatId || "") : defaultWechatId;

  const me = findMe(db, openid);
  const pending = getPendingInvitesForOpenid(db, openid);

  // ✅ IMPORTANT: setDb is not in auth ctx currently, but db object will be persisted by fakeCallFunction setDb only when handler calls it.
  // We can rely on ensureBootstrap/dbSet already persisted profile for known accounts; for generated users it's ok even if not persisted,
  // but better: you can add setDb into ctx for authLogin too if you want. (Current fakeCallFunction already has setDb, so OK.)
  if (ctx.setDb) ctx.setDb(db);

  if (me) {
    return {
      openid,
      wechatId,
      isAdmin: true,
      role: me.role,
      scopes: me.scopes || [],
      pendingInvite: pending.length > 0
    };
  }

  return {
    openid,
    wechatId,
    isAdmin: false,
    role: ROLE.USER,
    scopes: [],
    pendingInvite: pending.length > 0
  };
}

export async function devListLoginOpenids(ctx) {
  const { db } = ctx;

  const presets = [
    "fake-super-admin",
    "fake-senior-admin",
    "fake-admin-logistics",

    DEMO_USERS.logistics,
    DEMO_USERS.supplier,
    DEMO_USERS.visitor,

    "fake-user-example"
  ];

  const admins = (db.admin_users || []).map(u => u.openid);
  const users = (db.dev_user_openids || []);

  const set = new Set();
  const merged = [];
  [...presets, ...admins, ...users].forEach(id => {
    const openid = String(id || "").trim();
    if (!openid) return;
    if (set.has(openid)) return;
    set.add(openid);
    merged.push(openid);
  });

  return { openids: merged };
}

export async function devGenerateUserOpenid(ctx) {
  const { db, setDb } = ctx;

  const openid = "fake-user-" + now();
  db.dev_user_openids = db.dev_user_openids || [];
  db.dev_user_openids.unshift(openid);
  db.dev_user_openids = db.dev_user_openids.slice(0, DB_CAP.dev_user_openids);

  ensureProfile(db, { openid, wechatId: `wx_${openid}` });

  setDb(db);
  wx.setStorageSync("DEV_CURRENT_OPENID", openid);
  return { ok: true, openid };
}

export async function devDeleteUserOpenid(ctx) {
  const { db, data, setDb } = ctx;

  const { openid } = (data || {});
  const target = String(openid || "").trim();
  if (!target) throw new Error("Missing openid");

  if (!target.startsWith("fake-user-")) {
    throw new Error("Only fake-user-* can be deleted");
  }

  // ----- remove from dev user list -----
  db.dev_user_openids = db.dev_user_openids || [];
  const beforeDev = db.dev_user_openids.length;
  db.dev_user_openids = db.dev_user_openids.filter(id => String(id) !== target);

  // ----- purge all user-related data in fake DB -----
  const purgeByOpenid = (arr, key = "openid") => {
    if (!Array.isArray(arr)) return { arr: [], removed: 0 };
    const before = arr.length;
    const next = arr.filter(x => !(x && String(x[key] || "").trim() === target));
    return { arr: next, removed: before - next.length };
  };

  const purgeEventRecords = (arr) => {
    if (!Array.isArray(arr)) return { arr: [], removed: 0 };
    const before = arr.length;
    const next = arr.filter(x => {
      if (!x) return false;
      const actor = String(x.actor || "").trim();
      return actor !== target;
    });
    return { arr: next, removed: before - next.length };
  };

  // profiles
  db.user_profiles = db.user_profiles || [];
  const beforeProfiles = db.user_profiles.length;
  db.user_profiles = db.user_profiles.filter(p => !(p && String(p.openid || "").trim() === target));

  // admin users (如果他曾被邀請成 admin，也一起清掉)
  db.admin_users = db.admin_users || [];
  const beforeAdmins = db.admin_users.length;
  db.admin_users = db.admin_users.filter(u => !(u && String(u.openid || "").trim() === target));

  // admin invites (如果這個 fake-user 曾建立/兌換邀請，也清掉)
  db.admin_invites = db.admin_invites || [];
  const beforeInvites = db.admin_invites.length;
  db.admin_invites = db.admin_invites.filter(inv => {
    if (!inv) return false;
    const from = String(inv.from_openid || "").trim();
    const redeemed = String(inv.redeemed_by || "").trim();
    return from !== target && redeemed !== target;
  });

  // forms / events / exit_forms
  const r1 = purgeByOpenid(db.basic_forms || [], "openid");
  db.basic_forms = r1.arr;

  const r2 = purgeByOpenid(db.safety_agreements || [], "openid");
  db.safety_agreements = r2.arr;

  const r3 = purgeByOpenid(db.events || [], "openid");
  db.events = r3.arr;

  const r4 = purgeByOpenid(db.exit_forms || [], "openid");
  db.exit_forms = r4.arr;

  const r5 = purgeEventRecords(db.event_records || []);
  db.event_records = r5.arr;

  // persist
  setDb(db);

  // also reset current dev identity if it is deleted (client side)
  const current = wx.getStorageSync("DEV_CURRENT_OPENID");
  if (String(current) === target) {
    wx.setStorageSync("DEV_CURRENT_OPENID", "fake-super-admin");
  }

  return {
    ok: true,
    removed: {
      dev_user_openids: beforeDev - (db.dev_user_openids || []).length,
      user_profiles: beforeProfiles - (db.user_profiles || []).length,
      admin_users: beforeAdmins - (db.admin_users || []).length,
      admin_invites: beforeInvites - (db.admin_invites || []).length,
      basic_forms: r1.removed,
      safety_agreements: r2.removed,
      events: r3.removed,
      exit_forms: r4.removed,
      event_records: r5.removed
    }
  };
}
