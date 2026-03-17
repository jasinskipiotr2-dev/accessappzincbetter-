// miniprogram/cloud/fake/db.js
const KEY = "FAKE_DB_V1";

function load() {
  return wx.getStorageSync(KEY) || {
    admin_users: [],
    admin_invites: [],
    user_profiles: [],

    event_records: [],
    templates: [],
    basic_forms: [],

    // ✅ 安全事項文字（未來 admin 可更新）
    safety_rules: {
      eng: "",
      chs: "",
      cht: ""
    },

    // ✅ 使用者提交的安全同意紀錄
    safety_agreements: [],

    // ✅ 新增：事件清單（客戶端歷史事件）
    events: [],
    exit_forms: [],

    // ✅ 新增：entry guide（admin 可編輯）
    entry_guides: [],

    // ✅ 新增：seed 記錄，避免 demo 重複建立
    __seed: {},
    // 測試環境openid與wechatid對應表
    dev_user_openids: []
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
