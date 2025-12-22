// miniprogram/cloud/fake/db.js
const KEY = "FAKE_DB_V1";

function load() {
  return wx.getStorageSync(KEY) || {
    admin_users: [],
    event_records: [],
    templates: [],
    dev_user_openids: [],

    // ✅ 新增：用來存 basic_form 提交資料，給 admin 之後讀取
    basic_forms: [],
  };
}

function save(db) {
  wx.setStorageSync(KEY, db);
}

export function dbGet() { return load(); }
export function dbSet(db) { save(db); }

// 小工具：生成 id
export function genId(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}
