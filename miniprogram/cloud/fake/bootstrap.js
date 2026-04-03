// miniprogram/cloud/fake/bootstrap.js
import { dbGet, dbSet, ensureDbShape } from "./db";
import { DEV_OPENID_KEY } from "./constants";
import { runSeed } from "./seed";

// FAKE: keep the same export shape as REAL.
// There is no real cloud runtime here, so expose null as compatibility stub.
export const cloud = null;

// FAKE: initialize local db shape, seed demo data, and ensure a current dev openid.
export function ensureBootstrap() {
  const db = ensureDbShape(dbGet());

  runSeed(db);
  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }

  return db;
}

// FAKE: current openid comes from local dev storage.
export function getOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || "";
}