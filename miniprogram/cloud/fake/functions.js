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

function deriveNamePlate(role, form) {
  const f = form || {};
  if (role === "logistics") {
    const name = String(f.driverName || f.name || "").trim();
    const plate = String(
      f.plateNumberFull ||
      ((f.plateProvince || "") + (f.plateNumber || "")) ||
      f.plateNumber ||
      ""
    ).trim();
    return { name, plate };
  }

  // supplier / visitor
  const name = String(f.name || "").trim();
  const plate = String(f.plateNumberFull || f.plateNumber || f.plate || "").trim();
  return { name, plate };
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
    // ✅ Basic Get
    // -------------------------
    case "basicGet": {
      const role = String((data && data.role) || "").trim();
      const id = String((data && data.id) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!id) throw new Error("Missing id");

      const record = (db.basic_forms || []).find(x => x._id === id && x.openid === requesterOpenid && x.role === role);
      if (!record) throw new Error("Basic form not found");
      return { ok: true, basicForm: record };
    }

    // -------------------------
    // ✅ Safety Get
    // -------------------------
    case "safetyGet": {
      const role = String((data && data.role) || "").trim();
      const id = String((data && data.id) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!id) throw new Error("Missing id");

      const record = (db.safety_agreements || []).find(x => x._id === id && x.openid === requesterOpenid && x.role === role);
      if (!record) throw new Error("Safety agreement not found");
      return { ok: true, safetyAgreement: record };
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
        .filter(ev => ev.openid === requesterOpenid && ev.role === role)
        .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

      return { ok: true, events: list };
    }

    // -------------------------
    // ✅ Event Get
    // -------------------------
    case "eventGet": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");

      const ev = (db.events || []).find(x =>
        x._id === eventId && x.openid === requesterOpenid && x.role === role
      );
      if (!ev) throw new Error("Event not found");

      return { ok: true, event: ev };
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

      // 確保 basic form 存在且屬於同 openid + role
      const bf = (db.basic_forms || []).find(
        x => x._id === basicFormId && x.openid === requesterOpenid && x.role === role
      );
      if (!bf) throw new Error("Basic form not found");

      // ✅ 更可診斷：先查 id 是否存在
      const saById = (db.safety_agreements || []).find(x => x._id === safetyAgreementId);
      if (!saById) throw new Error("Safety agreement id does not exist");

      if (saById.openid !== requesterOpenid) {
        throw new Error("Safety agreement openid mismatch");
      }
      if (saById.role !== role) {
        throw new Error(`Safety agreement role mismatch: expected ${role}, got ${saById.role}`);
      }

      const np = deriveNamePlate(role, bf.form || {});

      const ev = {
        _id: genId("ev"),
        created_at: now(),
        updated_at: now(),

        // ✅ 修正：不要用 openid 變數，使用 requesterOpenid
        openid: requesterOpenid,
        role,

        status: "entry_pending",
        basicFormId,
        safetyAgreementId,

        // ✅ denormalize for admin card summary
        personName: np.name,
        plateNumber: np.plate,

        summary:
          bf.form && (bf.form.purpose || bf.form.cargoInfo || "")
            ? String(bf.form.purpose || bf.form.cargoInfo || "").slice(0, 40)
            : ""
      };

      db.events.unshift(ev);
      db.events = db.events.slice(0, 500);

      dbSet(db);
      return { ok: true, id: ev._id };
    }

    // -------------------------
    // ✅ Event Resubmit (update docs + back to entry_pending)
    // -------------------------
    case "eventResubmit": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();
      const basicFormId = String((data && data.basicFormId) || "").trim();
      const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");
      if (!basicFormId || !safetyAgreementId) throw new Error("Missing basicFormId or safetyAgreementId");

      const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        throw new Error("This event cannot be edited");
      }

      const bf = (db.basic_forms || []).find(x => x._id === basicFormId && x.openid === requesterOpenid && x.role === role);
      if (!bf) throw new Error("Basic form not found");

      const sa = (db.safety_agreements || []).find(x => x._id === safetyAgreementId && x.openid === requesterOpenid && x.role === role);
      if (!sa) throw new Error("Safety agreement not found");

      const np = deriveNamePlate(role, bf.form || {});
      ev.personName = np.name;
      ev.plateNumber = np.plate;

      ev.basicFormId = basicFormId;
      ev.safetyAgreementId = safetyAgreementId;
      ev.updated_at = now();
      ev.status = "entry_pending"; // 重新回到審核中
      ev.summary = bf.form && (bf.form.purpose || bf.form.cargoInfo || "")
        ? String(bf.form.purpose || bf.form.cargoInfo || "").slice(0, 40)
        : (ev.summary || "");

      dbSet(db);
      return { ok: true };
    }

    // -------------------------
    // ✅ Event Cancel (only entry_pending / entry_rejected)
    // -------------------------
    case "eventCancel": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");

      const ev = (db.events || []).find(x =>
        x._id === eventId && x.openid === requesterOpenid && x.role === role
      );
      if (!ev) throw new Error("Event not found");

      // 舊資料 submitted 也允許取消（視為 entry_pending）
      const st = String(ev.status || "");
      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        throw new Error("This event cannot be cancelled");
      }

      ev.status = "cancelled";
      ev.updated_at = now();

      dbSet(db);
      return { ok: true };
    }

    // -------------------------
    // ✅ Admin Events List
    // -------------------------
    case "adminEventsList": {
      const me = requireAdmin(db, requesterOpenid);
    
      const payload = data || {};
      const tab = String(payload.tab || payload.statusGroup || "pending");      // pending | approved | rejected | cancelled
      const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
      const cursor = Math.max(0, Number(payload.cursor || 0)); // offset-based cursor for fake mode
    
      // time filter (reserved)
      const startTime = payload.startTime ? Number(payload.startTime) : null;
      const endTime = payload.endTime ? Number(payload.endTime) : null;
    
      // ✅ allowed roles by admin level
      let allowedRoles = ["logistics", "supplier", "visitor"];
      if (me.role === ROLE.ADMIN) {
        // ADMIN: only roles included in scopes
        allowedRoles = allowedRoles.filter(r => (me.scopes || []).includes(r));
        if (allowedRoles.length === 0) throw new Error("Permission denied");
      }
      // SUPER / SENIOR: can see all (regardless of scopes)
    
      const TAB_STATUS = {
        pending:   ["entry_pending", "exit_pending", "submitted"],
        approved:  ["entry_approved", "exit_approved"],
        rejected:  ["entry_rejected", "exit_rejected"],
        cancelled: ["cancelled"]
      };
      const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;
    
      let list = (db.events || [])
        .filter(ev => allowedRoles.includes(ev.role))
        .filter(ev => statusSet.includes(String(ev.status || "entry_pending")));
    
      if (startTime !== null) list = list.filter(ev => Number(ev.created_at || 0) >= startTime);
      if (endTime !== null) list = list.filter(ev => Number(ev.created_at || 0) <= endTime);
    
      // newest first
      list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    
      const slice = list.slice(cursor, cursor + limit);
    
      // ✅ ensure summary fields exist (backward compatible with old data)
      const events = slice.map(ev => {
        if (ev.personName || ev.plateNumber) return ev;
    
        const bf = (db.basic_forms || []).find(x => x._id === ev.basicFormId);
        const np = deriveNamePlate(ev.role, (bf && bf.form) || {});
        return {
          ...ev,
          personName: ev.personName || np.name,
          plateNumber: ev.plateNumber || np.plate
        };
      });
    
      const nextCursor = cursor + events.length;
      return {
        ok: true,
        events,
        nextCursor,
        hasMore: nextCursor < list.length
      };
    }    

    default:
      throw new Error(`Unknown function: ${name}`);
  }
}
