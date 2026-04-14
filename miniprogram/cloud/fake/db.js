// miniprogram/cloud/fake/db.js
const { ROLE, ALLOWED_ROLES } = require("./constants");
const {
  now,
  normalizeScopes,
  uniq,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeWechatId
} = require("./utils");

const KEY = "FAKE_DB_V1";

function buildEmptyDb() {
  return {
    privacy_doc_versions: [],
    privacy_docs_current: {
      termsVersionId: "",
      privacyVersionId: "",
      updated_at: 0
    },
    user_privacy_consents: [],
    
    admin_users: [],
    admin_invites: [],
    user_profiles: [],

    event_records: [],
    templates: [],
    basic_forms: [],

    safety_rules: {
      eng: "",
      chs: "",
      cht: ""
    },

    safety_agreements: [],
    events: [],
    exit_forms: [],
    entry_guides: [],
    __seed: {},
    dev_user_openids: []
  };
}

function ensureDbShape(db) {
  const next = db || buildEmptyDb();

  next.privacy_doc_versions = Array.isArray(next.privacy_doc_versions) ? next.privacy_doc_versions : [];
  next.privacy_docs_current = next.privacy_docs_current || {
    termsVersionId: "",
    privacyVersionId: "",
    updated_at: 0
  };
  next.user_privacy_consents = Array.isArray(next.user_privacy_consents) ? next.user_privacy_consents : [];
  next.admin_users = next.admin_users || [];
  next.admin_invites = next.admin_invites || [];
  next.user_profiles = next.user_profiles || [];
  next.event_records = next.event_records || [];
  next.templates = next.templates || [];
  next.basic_forms = next.basic_forms || [];
  next.safety_rules = next.safety_rules || { eng: "", chs: "", cht: "" };
  next.safety_agreements = next.safety_agreements || [];
  next.events = next.events || [];
  next.exit_forms = next.exit_forms || [];
  next.entry_guides = next.entry_guides || [];
  next.__seed = next.__seed || {};
  next.dev_user_openids = next.dev_user_openids || [];

  return next;
}

function load() {
  return ensureDbShape(wx.getStorageSync(KEY) || buildEmptyDb());
}

function save(db) {
  wx.setStorageSync(KEY, ensureDbShape(db));
}

function dbGet() {
  return load();
}

function dbSet(db) {
  save(db);
}

function genId(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

// -------------------------
// Admin auth helpers
// -------------------------
function findMe(db, openid) {
  const store = ensureDbShape(db);
  return (store.admin_users || []).find((u) => u && u.openid === openid && u.status === "active") || null;
}

function findAdminByOpenid(db, openid) {
  const store = ensureDbShape(db);
  const oid = String(openid || "").trim();
  if (!oid) return null;
  return (store.admin_users || []).find((u) => u && u.openid === oid) || null;
}

function listAdminUsers(db) {
  const store = ensureDbShape(db);
  return Array.isArray(store && store.admin_users) ? store.admin_users : [];
}

function safeGetOneById(db, collection, id) {
  const store = ensureDbShape(db);
  const name = String(collection || "").trim();
  const docId = String(id || "").trim();
  if (!name || !docId) return null;

  const rows = Array.isArray(store && store[name]) ? store[name] : [];
  return rows.find((x) => x && x._id === docId) || null;
}

function safeCountEventsBy(db, filter = {}) {
  const store = ensureDbShape(db);
  const rows = Array.isArray(store && store.events) ? store.events : [];
  const entries = Object.entries(filter || {});
  return rows.filter((row) => entries.every(([k, v]) => row && row[k] === v)).length;
}

// -------------------------
// user_profiles helpers (FAKE)
// -------------------------
function getProfileByOpenid(db, openid) {
  const store = ensureDbShape(db);
  const oid = String(openid || "").trim();
  if (!oid) return null;
  return (store.user_profiles || []).find((p) => p && p.openid === oid) || null;
}

function getProfileByWechatId(db, wechatId) {
  const store = ensureDbShape(db);
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  return (store.user_profiles || []).find((p) => String((p && p.wechatId) || "").trim() === w) || null;
}

function listProfiles(db) {
  const store = ensureDbShape(db);
  return Array.isArray(store && store.user_profiles) ? store.user_profiles : [];
}

function ensureProfile(db, { openid, wechatId }) {
  const store = ensureDbShape(db);
  store.user_profiles = store.user_profiles || [];

  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  let p = store.user_profiles.find((x) => x.openid === oid);
  const t = now();

  if (!p) {
    p = { openid: oid, wechatId: wid || `wx_${oid}`, created_at: t, updated_at: t };
    store.user_profiles.push(p);
  } else if (wid && wid !== String(p.wechatId || "").trim()) {
    p.wechatId = wid;
    p.updated_at = t;
  }

  return p;
}

// -------------------------
// events helpers (FAKE)
// -------------------------
function listEvents(db) {
  const store = ensureDbShape(db);
  return Array.isArray(store && store.events) ? store.events : [];
}

function listEventRecords(db) {
  const store = ensureDbShape(db);
  return Array.isArray(store && store.event_records) ? store.event_records : [];
}

// -------------------------
// upsertAdmin (FAKE)
// -------------------------
function upsertAdmin(db, record) {
  const store = ensureDbShape(db);
  store.admin_users = store.admin_users || [];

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

  const idx = store.admin_users.findIndex((u) => u.openid === openid);

  if (idx >= 0) {
    store.admin_users[idx] = {
      ...store.admin_users[idx],
      ...fixed,
      created_at: store.admin_users[idx].created_at || fixed.created_at,
      created_by: store.admin_users[idx].created_by || fixed.created_by
    };
  } else {
    store.admin_users.push(fixed);
  }
}

function inviterCanGrantAdminManage(db, inviterOpenid) {
  const store = ensureDbShape(db);
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;

  const inviter = (store.admin_users || []).find((u) => u && u.openid === oid && u.status === "active") || null;
  if (!inviter) return false;
  return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
}

module.exports = {
  ensureDbShape,
  dbGet,
  dbSet,
  genId,
  findMe,
  findAdminByOpenid,
  listAdminUsers,
  safeGetOneById,
  safeCountEventsBy,
  getProfileByOpenid,
  getProfileByWechatId,
  listProfiles,
  ensureProfile,
  listEvents,
  listEventRecords,
  upsertAdmin,
  inviterCanGrantAdminManage
};