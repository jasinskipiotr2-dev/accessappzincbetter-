// miniprogram/cloud/fake/db.js
const KEY = "FAKE_DB_V1";

function load() {
  return wx.getStorageSync(KEY) || {
    admin_users: [],
    event_records: [],
    templates: [],
    dev_user_openids: [],
  };
}

function save(db) {
  wx.setStorageSync(KEY, db);
}

export function dbGet() { return load(); }
export function dbSet(db) { save(db); }

// 小工具：生成 id
export function genId(prefix="id") {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random()*10000)}`;
}
