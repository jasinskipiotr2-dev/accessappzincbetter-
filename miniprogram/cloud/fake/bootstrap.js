// miniprogram/cloud/fake/bootstrap.js
const { dbGet, dbSet, ensureDbShape } = require("./db");
const { DEV_OPENID_KEY } = require("./constants");
const { runSeed } = require("./seed");

// Compatibility stub for modules that import cloud from bootstrap.
const cloud = null;

// Initialize local DB shape, seed demo data, and ensure a current dev OpenID.
function ensureBootstrap() {
  const db = ensureDbShape(dbGet());

  runSeed(db);
  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }

  return db;
}

// OpenID is provided by local dev storage in fake mode.
function getOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || "";
}

module.exports = {
  cloud,
  ensureBootstrap,
  getOpenid
};