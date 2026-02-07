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

  db.dev_user_openids = db.dev_user_openids || [];
  db.dev_user_openids = db.dev_user_openids.filter(id => String(id) !== target);
  setDb(db);

  const current = wx.getStorageSync("DEV_CURRENT_OPENID");
  if (String(current) === target) {
    wx.setStorageSync("DEV_CURRENT_OPENID", "fake-super-admin");
  }

  return { ok: true };
}
