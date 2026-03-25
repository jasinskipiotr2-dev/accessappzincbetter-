// miniprogram/cloud/fake/db.js
import { ROLE, ALLOWED_ROLES } from "./constants";
import {
  now,
  normalizeScopes,
  uniq,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeWechatId
} from "./utils";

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

// -------------------------
// Admin auth helpers
// -------------------------
export function findMe(db, openid) {
  return (db.admin_users || []).find((u) => u && u.openid === openid && u.status === "active") || null;
}

export function findAdminByOpenid(db, openid) {
  const oid = String(openid || "").trim();
  if (!oid) return null;
  return (db.admin_users || []).find((u) => u && u.openid === oid) || null;
}

export function listAdminUsers(db) {
  return Array.isArray(db && db.admin_users) ? db.admin_users : [];
}

export function safeGetOneById(db, collection, id) {
  const name = String(collection || "").trim();
  const docId = String(id || "").trim();
  if (!name || !docId) return null;

  const rows = Array.isArray(db && db[name]) ? db[name] : [];
  return rows.find((x) => x && x._id === docId) || null;
}

export function safeCountEventsBy(db, filter = {}) {
  const rows = Array.isArray(db && db.events) ? db.events : [];
  const entries = Object.entries(filter || {});
  return rows.filter((row) => {
    return entries.every(([k, v]) => row && row[k] === v);
  }).length;
}

// -------------------------
// user_profiles helpers (FAKE)
// -------------------------
export function getProfileByOpenid(db, openid) {
  const oid = String(openid || "").trim();
  if (!oid) return null;
  return (db.user_profiles || []).find((p) => p && p.openid === oid) || null;
}

export function getProfileByWechatId(db, wechatId) {
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  return (db.user_profiles || []).find((p) => String((p && p.wechatId) || "").trim() === w) || null;
}

export function listProfiles(db) {
  return Array.isArray(db && db.user_profiles) ? db.user_profiles : [];
}

export function ensureProfile(db, { openid, wechatId }) {
  db.user_profiles = db.user_profiles || [];
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  let p = db.user_profiles.find((x) => x.openid === oid);
  const t = now();

  if (!p) {
    p = { openid: oid, wechatId: wid || `wx_${oid}`, created_at: t, updated_at: t };
    db.user_profiles.push(p);
  } else {
    if (wid && wid !== String(p.wechatId || "").trim()) {
      p.wechatId = wid;
      p.updated_at = t;
    }
  }
  return p;
}

// -------------------------
// events helpers (FAKE)
// -------------------------
export function listEvents(db) {
  return Array.isArray(db && db.events) ? db.events : [];
}

export function listEventRecords(db) {
  return Array.isArray(db && db.event_records) ? db.event_records : [];
}

// -------------------------
// upsertAdmin (FAKE) - keep scopes + managed_roles consistent
// -------------------------
export function upsertAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const openid = String(record.openid || "").trim();
  if (!openid) return;

  const role = String(record.role || ROLE.ADMIN).trim();

  const incomingScopes = normalizeScopes(record.scopes);
  const incomingManaged = normalizeManagedRoles(record.managed_roles);

  let finalManaged = [];
  if (role === ROLE.SUPER || role === ROLE.SENIOR) {
    finalManaged = ALLOWED_ROLES.slice();
  } else {
    finalManaged = incomingManaged.length > 0 ? incomingManaged : managedRolesFromScopes(incomingScopes);
  }

  const finalScopes = uniq([...(incomingScopes || []), ...(finalManaged || [])]);

  const fixed = {
    openid,
    role,
    scopes: finalScopes,
    managed_roles: finalManaged,
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system"
  };

  const idx = db.admin_users.findIndex((u) => u.openid === openid);

  if (idx >= 0) {
    db.admin_users[idx] = {
      ...db.admin_users[idx],
      ...fixed,
      created_at: db.admin_users[idx].created_at || fixed.created_at,
      created_by: db.admin_users[idx].created_by || fixed.created_by
    };
  } else {
    db.admin_users.push(fixed);
  }
}

export function inviterCanGrantAdminManage(db, inviterOpenid) {
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;
  const inviter = (db.admin_users || []).find((u) => u && u.openid === oid && u.status === "active") || null;
  if (!inviter) return false;
  return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
}