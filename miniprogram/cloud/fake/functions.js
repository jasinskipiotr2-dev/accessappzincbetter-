// miniprogram/cloud/fake/functions.js
import { dbGet, dbSet, genId } from "./db";
const { getSchema } = require("../../pages/basic_form/schema");

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";

const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

function now() {
  return Date.now();
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map(s => String(s).trim()).filter(Boolean);
}

function upsertAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const idx = db.admin_users.findIndex(u => u.openid === record.openid);

  const fixed = {
    openid: String(record.openid || "").trim(),
    role: String(record.role || ROLE.ADMIN).trim(),
    scopes: normalizeScopes(record.scopes),
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system"
  };

  if (!fixed.openid) return;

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

function ensureBootstrap() {
  const db = dbGet();
  db.admin_users = db.admin_users || [];
  db.event_records = db.event_records || [];
  db.templates = db.templates || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.basic_forms = db.basic_forms || []; // ✅ 新增
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];

  // ✅ 固定唯一 SUPER_ADMIN
  upsertAdmin(db, {
    openid: "fake-super-admin",
    role: ROLE.SUPER,
    scopes: [
      "logistics", "supplier", "visitor",
      "admin_manage", "template_manage",
      "event_view_all", "event_audit"
    ],
    status: "active",
    created_by: "system"
  });

  // ✅ SENIOR_ADMIN
  upsertAdmin(db, {
    openid: "fake-senior-admin",
    role: ROLE.SENIOR,
    scopes: [
      "logistics", "supplier", "visitor",
      "admin_manage",
      "template_manage",
      "event_audit"
    ],
    status: "active",
    created_by: "fake-super-admin"
  });

  // ✅ 一個範例 ADMIN
  upsertAdmin(db, {
    openid: "fake-admin-logistics",
    role: ROLE.ADMIN,
    scopes: ["logistics", "event_audit"],
    status: "active",
    created_by: "fake-super-admin"
  });

  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }
}

function getCurrentOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || ("fake-user-" + now());
}

function findMe(db, openid) {
  return (db.admin_users || []).find(u => u.openid === openid && u.status === "active") || null;
}

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) {
    return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  }
  if (requesterRole === ROLE.SENIOR) {
    return targetRole === ROLE.ADMIN;
  }
  return false;
}

function requireAdmin(db, openid) {
  const me = findMe(db, openid);
  if (!me) throw new Error("Permission denied");
  return me;
}

function requireAdminManage(me) {
  if (!me.scopes || !me.scopes.includes("admin_manage")) {
    throw new Error("Permission denied");
  }
}

// ✅ basic_form：用 schema 驗證必填欄位
function validateBySchema(role, form) {
  const schema = getSchema(role);
  if (!schema) throw new Error("Invalid role");

  const f = form || {};
  for (const field of (schema.fields || [])) {
    if (!field.required) continue;
    const v = f[field.key];

    // radio/number/text/textarea/phone：都用空字串判斷
    if (v === null || v === undefined || String(v).trim() === "") {
      throw new Error(`Missing field: ${field.key}`);
    }
  }

  // attachments：例如 logistics 的 waybill（waybill）
  if (Array.isArray(schema.attachments) && schema.attachments.includes("waybill")) {
    const arr = f.waybill || [];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error("Missing attachment: waybill");
    }
  }
}

export async function fakeCallFunction({ name, data }) {
  ensureBootstrap();

  // ⚠️ 每次都重新讀 db，避免 stale object
  const db = dbGet();
  const requesterOpenid = getCurrentOpenid();

  switch (name) {
    // -------------------------
    // Auth
    // -------------------------
    case "authLogin": {
      const openid = requesterOpenid;
      const me = findMe(db, openid);

      if (me) {
        return { openid, isAdmin: true, role: me.role, scopes: me.scopes || [] };
      }
      return { openid, isAdmin: false, role: ROLE.USER, scopes: [] };
    }

    // -------------------------
    // ✅ Basic Form Submit (Client -> DB)
    // -------------------------
    case "basicSubmit": {
      const payload = data || {};
      const role = String(payload.role || "").trim();
      const form = payload.form || {};

      // 只允許三種客戶端角色
      if (!["logistics", "supplier", "visitor"].includes(role)) {
        throw new Error("Invalid role");
      }

      // 用 schema 驗證必填欄位（避免 client 端漏驗證）
      validateBySchema(role, form);

      db.basic_forms = db.basic_forms || [];

      const record = {
        _id: genId("bf"),
        created_at: now(),
        updated_at: now(),

        // ✅ 送出者（fake: 取 DEV_CURRENT_OPENID）
        openid: requesterOpenid,

        // ✅ 使用者選的角色
        role,

        // ✅ 表單內容（原樣存起來）
        form
      };

      db.basic_forms.unshift(record); // 最新在前
      // 可選：最多保留 500 筆，避免 local storage 爆掉
      db.basic_forms = db.basic_forms.slice(0, 500);

      dbSet(db);
      return { ok: true, id: record._id };
    }

    // -------------------------
    // Admin Management (保留你原本)
    // -------------------------
    case "adminListUsers": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      let users = db.admin_users || [];
      if (me.role === ROLE.SENIOR) {
        users = users.filter(u => u.role === ROLE.ADMIN || u.openid === me.openid);
      }
      return { users };
    }

    case "adminCreateUser": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const newUser = (data && data.newUser) || {};
      const targetOpenid = String(newUser.openid || "").trim();
      const targetRole = String(newUser.role || ROLE.ADMIN).trim();
      const targetScopes = normalizeScopes(newUser.scopes);

      if (!targetOpenid) throw new Error("Missing newUser.openid");
      if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
      if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");
      if ((db.admin_users || []).some(u => u.openid === targetOpenid)) throw new Error("Admin already exists");

      db.admin_users.push({
        openid: targetOpenid,
        role: targetRole,
        scopes: targetScopes,
        status: "active",
        created_at: now(),
        created_by: me.openid
      });
      dbSet(db);
      return { ok: true };
    }

    case "adminDeleteUser": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const { openid } = (data || {});
      const targetOpenid = String(openid || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");

      const idx = (db.admin_users || []).findIndex(u => u.openid === targetOpenid);
      if (idx < 0) throw new Error("User not found");

      const target = db.admin_users[idx];
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

      db.admin_users.splice(idx, 1);
      dbSet(db);
      return { ok: true };
    }

    case "adminSetStatus": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const { openid, status } = (data || {});
      const targetOpenid = String(openid || "").trim();
      const targetStatus = String(status || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");
      if (targetStatus !== "active" && targetStatus !== "disabled") throw new Error("Invalid status");

      const target = (db.admin_users || []).find(u => u.openid === targetOpenid);
      if (!target) throw new Error("User not found");
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

      target.status = targetStatus;
      dbSet(db);
      return { ok: true };
    }

    case "adminUpdateScopes": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const { openid, scopes } = (data || {});
      const targetOpenid = String(openid || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");

      const target = (db.admin_users || []).find(u => u.openid === targetOpenid);
      if (!target) throw new Error("User not found");
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

      target.scopes = normalizeScopes(scopes);
      dbSet(db);
      return { ok: true };
    }

    // -------------------------
    // DEV: Login OpenID options (保留你原本)
    // -------------------------
    case "devListLoginOpenids": {
      const presets = [
        "fake-super-admin",
        "fake-senior-admin",
        "fake-admin-logistics",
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

    case "devGenerateUserOpenid": {
      const openid = "fake-user-" + now();
      db.dev_user_openids = db.dev_user_openids || [];
      db.dev_user_openids.unshift(openid);
      db.dev_user_openids = db.dev_user_openids.slice(0, 30);

      dbSet(db);
      wx.setStorageSync(DEV_OPENID_KEY, openid);
      return { ok: true, openid };
    }

    case "devDeleteUserOpenid": {
      const { openid } = (data || {});
      const target = String(openid || "").trim();
      if (!target) throw new Error("Missing openid");

      if (!target.startsWith("fake-user-")) {
        throw new Error("Only fake-user-* can be deleted");
      }

      db.dev_user_openids = db.dev_user_openids || [];
      db.dev_user_openids = db.dev_user_openids.filter(id => String(id) !== target);
      dbSet(db);

      const current = wx.getStorageSync(DEV_OPENID_KEY);
      if (String(current) === target) {
        wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
      }

      return { ok: true };
    }

    // -------------------------
    // ✅ Safety Content
    // -------------------------
    case "safetyGetContent": {
      db.safety_rules = db.safety_rules || { eng: "", chs: "", cht: "" };

      const lang = wx.getStorageSync("lang") || "eng";
      const text = (db.safety_rules[lang] || "").trim();

      return { ok: true, text };
    }

    // -------------------------
    // ✅ Safety Submit
    // -------------------------
    case "safetySubmit": {
      const payload = data || {};
      const role = String(payload.role || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) {
        throw new Error("Invalid role");
      }

      const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
      if (!signatureLocalPath) throw new Error("Missing signature");

      db.safety_agreements = db.safety_agreements || [];

      const record = {
        _id: genId("sa"),
        created_at: now(),
        updated_at: now(),
        openid: requesterOpenid,
        role,

        agree: true,
        rulesText: String(payload.rulesText || ""),
        signature: {
          type: "localTempPath",
          value: signatureLocalPath
        }
      };

      db.safety_agreements.unshift(record);
      db.safety_agreements = db.safety_agreements.slice(0, 500);

      dbSet(db);
      return { ok: true, id: record._id };
    }

    // -------------------------
    // ✅ Events List (Client history)
    // -------------------------
    case "eventsList": {
      const role = String((data && data.role) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) {
        throw new Error("Invalid role");
      }

      const list = (db.events || [])
        .filter(ev => ev.openid === openid && ev.role === role)
        .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

      return { ok: true, events: list };
    }

    // -------------------------
    // ✅ Event Create (ONLY when onboarding final submit)
    // -------------------------
    case "eventCreate": {
      const role = String((data && data.role) || "").trim();
      const basicFormId = String((data && data.basicFormId) || "").trim();
      const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) {
        throw new Error("Invalid role");
      }
      if (!basicFormId || !safetyAgreementId) {
        throw new Error("Missing basicFormId or safetyAgreementId");
      }

      // 簡單驗證：確保 id 存在且屬於同 openid+role
      const bf = (db.basic_forms || []).find(x => x._id === basicFormId && x.openid === openid && x.role === role);
      if (!bf) throw new Error("Basic form not found");

      const sa = (db.safety_agreements || []).find(x => x._id === safetyAgreementId && x.openid === openid && x.role === role);
      if (!sa) throw new Error("Safety agreement not found");

      const ev = {
        _id: genId("ev"),
        created_at: now(),
        updated_at: now(),
        openid,
        role,
        status: "submitted",

        basicFormId,
        safetyAgreementId,

        // 先放簡易摘要（你之後可改更精準）
        summary: bf.form && (bf.form.purpose || bf.form.cargoInfo || "") ? String(bf.form.purpose || bf.form.cargoInfo || "").slice(0, 40) : ""
      };

      db.events.unshift(ev);
      db.events = db.events.slice(0, 500);

      dbSet(db);
      return { ok: true, id: ev._id };
    }

    default:
      throw new Error(`Unknown function: ${name}`);
  }
}
