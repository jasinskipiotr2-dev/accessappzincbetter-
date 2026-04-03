// miniprogram/cloud/fake/bootstrap.js
const { dbGet, dbSet, ensureDbShape } = require("./db");
const { DEV_OPENID_KEY } = require("./constants");
const { runSeed } = require("./seed");

// FAKE: keep the same export shape as REAL.
// There is no real cloud runtime here, so expose null as compatibility stub.
const cloud = null;

// FAKE: initialize local db shape, seed demo data, and ensure a current dev openid.
function ensureBootstrap() {
  const db = ensureDbShape(dbGet());

  runSeed(db);
  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }

  return db;
}

// FAKE: current openid comes from local dev storage.
function getOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || "";
}

module.exports = {
  cloud,
  ensureBootstrap,
  getOpenid
};