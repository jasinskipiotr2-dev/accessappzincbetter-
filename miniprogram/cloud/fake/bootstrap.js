// miniprogram/cloud/fake/bootstrap.js
import { dbGet, dbSet } from "./db";
import { DEV_OPENID_KEY } from "./constants";
import { runSeed } from "./seed";

export function ensureBootstrap() {
  const db = dbGet();
  db.admin_users = db.admin_users || [];
  db.admin_invites = db.admin_invites || [];
  db.user_profiles = db.user_profiles || [];
  db.event_records = db.event_records || [];
  db.templates = db.templates || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.basic_forms = db.basic_forms || [];
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];
  db.exit_forms = db.exit_forms || [];
  db.entry_guides = db.entry_guides || [];
  db.__seed = db.__seed || {};

  runSeed(db);
  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }
}