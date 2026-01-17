// miniprogram/cloud/fake/handlers/auth.js
import { ROLE, DEMO_USERS, DB_CAP } from "../constants";
import { now, findMe } from "../utils";

export async function authLogin(ctx) {
  const { db, requesterOpenid } = ctx;
  const openid = requesterOpenid;
  const me = findMe(db, openid);

  if (me) {
    return { openid, isAdmin: true, role: me.role, scopes: me.scopes || [] };
  }
  return { openid, isAdmin: false, role: ROLE.USER, scopes: [] };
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
