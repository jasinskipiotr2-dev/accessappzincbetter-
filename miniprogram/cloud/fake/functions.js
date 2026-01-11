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

// ✅ demo users（3 個不同 openid，對應 3 種 role）
const DEMO_USERS = {
  logistics: "fake-user-demo-logistics",
  supplier: "fake-user-demo-supplier",
  visitor: "fake-user-demo-visitor"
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

function validateExitForm(role, form) {
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const f = form || {};
  if (!String(f.waybillNo || "").trim()) throw new Error("Missing field: waybillNo");
  if (!String(f.cargoOutInfo || "").trim()) throw new Error("Missing field: cargoOutInfo");
  const arr = f.attachments || [];
  if (!Array.isArray(arr) || arr.length === 0) throw new Error("Missing attachment: attachments");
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

/**
 * ✅ 一次性 demo seed：建立 3 筆「使用者送出入廠審核」事件
 * - 每個 role 一筆
 * - 寫入：basic_forms / safety_agreements / events
 * - 並把 demo openid 放進 dev_user_openids，讓你可以在 dev login 切換身份測試
 */
function ensureDemoEvents(db) {
  db.__seed = db.__seed || {};

  db.basic_forms = db.basic_forms || [];
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];
  db.exit_forms = db.exit_forms || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.event_records = db.event_records || [];

  // ✅ 讓 demo openid 出現在 devListLoginOpenids
  Object.values(DEMO_USERS).forEach(oid => {
    if (!db.dev_user_openids.includes(oid)) db.dev_user_openids.unshift(oid);
  });
  db.dev_user_openids = db.dev_user_openids.slice(0, 30);

  const baseTs = now();

  // ------------------------------------------------------------------
  // ✅ v1: 入廠審核中 entry_pending（你原本的邏輯，完全保留）
  // ------------------------------------------------------------------
  if (!db.__seed.demo_events_v1) {
    // ---- 1) Logistics demo (entry_pending) ----
    const logisticsForm = {
      name: "Demo User (Logistics)",
      phone: "0912345678",
      logCompany: "Demo Logistics Co.",
      cargoInfo: "Demo cargo: cartons x 20",
      driverName: "Chen Driver",
      plateProvince: "ABC-",
      plateNumber: "1234",
      loadType: "load",
      vehicleWeight: "3.5T",
      cargoWeight: "1.2T",
      waybill: [{ name: "demo-waybill.jpg", type: "image", url: "demo://waybill.jpg" }]
    };
    validateBySchema("logistics", logisticsForm);

    const bfLog = {
      _id: genId("bf"),
      created_at: baseTs - 1000 * 60 * 12,
      updated_at: baseTs - 1000 * 60 * 12,
      openid: DEMO_USERS.logistics,
      role: "logistics",
      form: logisticsForm
    };
    db.basic_forms.unshift(bfLog);

    const saLog = {
      _id: genId("sa"),
      created_at: baseTs - 1000 * 60 * 11,
      updated_at: baseTs - 1000 * 60 * 11,
      openid: DEMO_USERS.logistics,
      role: "logistics",
      agree: true,
      rulesText: "Demo safety rules (logistics).",
      signature: { type: "localTempPath", value: "demo://signature-logistics.png" }
    };
    db.safety_agreements.unshift(saLog);

    const npLog = deriveNamePlate("logistics", logisticsForm);
    const evLog = {
      _id: genId("ev"),
      created_at: baseTs - 1000 * 60 * 10,
      updated_at: baseTs - 1000 * 60 * 10,
      openid: DEMO_USERS.logistics,
      role: "logistics",
      status: "entry_pending",
      basicFormId: bfLog._id,
      safetyAgreementId: saLog._id,
      personName: npLog.name,
      plateNumber: npLog.plate,
      summary: String(logisticsForm.cargoInfo || "").slice(0, 40)
    };
    db.events.unshift(evLog);

    // ---- 2) Supplier demo (entry_pending) ----
    const supplierForm = {
      name: "Demo User (Supplier)",
      phone: "0987654321",
      companyName: "Demo Supplier Inc.",
      visitPurpose: "Deliver components to warehouse",
      plate: "XYZ-5678"
    };
    validateBySchema("supplier", supplierForm);

    const bfSup = {
      _id: genId("bf"),
      created_at: baseTs - 1000 * 60 * 9,
      updated_at: baseTs - 1000 * 60 * 9,
      openid: DEMO_USERS.supplier,
      role: "supplier",
      form: supplierForm
    };
    db.basic_forms.unshift(bfSup);

    const saSup = {
      _id: genId("sa"),
      created_at: baseTs - 1000 * 60 * 8,
      updated_at: baseTs - 1000 * 60 * 8,
      openid: DEMO_USERS.supplier,
      role: "supplier",
      agree: true,
      rulesText: "Demo safety rules (supplier).",
      signature: { type: "localTempPath", value: "demo://signature-supplier.png" }
    };
    db.safety_agreements.unshift(saSup);

    const npSup = { name: supplierForm.name, plate: supplierForm.plate };
    const evSup = {
      _id: genId("ev"),
      created_at: baseTs - 1000 * 60 * 7,
      updated_at: baseTs - 1000 * 60 * 7,
      openid: DEMO_USERS.supplier,
      role: "supplier",
      status: "entry_pending",
      basicFormId: bfSup._id,
      safetyAgreementId: saSup._id,
      personName: npSup.name,
      plateNumber: npSup.plate,
      summary: String(supplierForm.visitPurpose || "").slice(0, 40)
    };
    db.events.unshift(evSup);

    // ---- 3) Visitor demo (entry_pending) ----
    const visitorForm = {
      name: "Demo User (Visitor)",
      phone: "0900111222",
      invitee: "HR / Alice",
      visitPurpose: "Interview / meeting"
    };
    validateBySchema("visitor", visitorForm);

    const bfVis = {
      _id: genId("bf"),
      created_at: baseTs - 1000 * 60 * 6,
      updated_at: baseTs - 1000 * 60 * 6,
      openid: DEMO_USERS.visitor,
      role: "visitor",
      form: visitorForm
    };
    db.basic_forms.unshift(bfVis);

    const saVis = {
      _id: genId("sa"),
      created_at: baseTs - 1000 * 60 * 5,
      updated_at: baseTs - 1000 * 60 * 5,
      openid: DEMO_USERS.visitor,
      role: "visitor",
      agree: true,
      rulesText: "Demo safety rules (visitor).",
      signature: { type: "localTempPath", value: "demo://signature-visitor.png" }
    };
    db.safety_agreements.unshift(saVis);

    const evVis = {
      _id: genId("ev"),
      created_at: baseTs - 1000 * 60 * 4,
      updated_at: baseTs - 1000 * 60 * 4,
      openid: DEMO_USERS.visitor,
      role: "visitor",
      status: "entry_pending",
      basicFormId: bfVis._id,
      safetyAgreementId: saVis._id,
      personName: String(visitorForm.name || "").trim(),
      plateNumber: "",
      summary: String(visitorForm.visitPurpose || "").slice(0, 40)
    };
    db.events.unshift(evVis);

    // seed flag
    db.__seed.demo_events_v1 = true;

    // 可選：audit trail
    [evLog, evSup, evVis].forEach((ev) => {
      db.event_records.unshift({
        _id: genId("er"),
        event_id: ev._id,
        ts: ev.created_at,
        created_at: ev.created_at,
        actor: ev.openid,
        action: "create",
        msg: "Created / submitted"
      });
    });
    db.event_records = db.event_records.slice(0, 2000);
  }

  // ------------------------------------------------------------------
  // ✅ v2: 同一個 demo user 再補兩筆：
  // - entry_approved（入廠核准）
  // - exit_pending（出廠申請中）
  // ------------------------------------------------------------------
  if (!db.__seed.demo_events_v2) {
    const reviewer = "fake-admin-logistics"; // 隨便給個 admin openid 當作審核者（純 demo）

    function seedApprovedAndExitPending(role, openid) {
      // --- 1) entry_approved ---
      const formApproved = role === "logistics"
        ? {
            name: "Demo User (Logistics)",
            phone: "0912345678",
            logCompany: "Demo Logistics Co.",
            cargoInfo: "Approved cargo: pallets x 5",
            driverName: "Chen Driver",
            plateProvince: "ABC-",
            plateNumber: "1234",
            loadType: "load",
            vehicleWeight: "3.5T",
            cargoWeight: "1.2T",
            waybill: [{ name: "approved-waybill.jpg", type: "image", url: "demo://approved-waybill.jpg" }]
          }
        : role === "supplier"
        ? {
            name: "Demo User (Supplier)",
            phone: "0987654321",
            companyName: "Demo Supplier Inc.",
            visitPurpose: "Approved delivery",
            plate: "XYZ-5678"
          }
        : {
            name: "Demo User (Visitor)",
            phone: "0900111222",
            invitee: "HR / Alice",
            visitPurpose: "Approved visit"
          };

      validateBySchema(role, formApproved);

      const bfA = {
        _id: genId("bf"),
        created_at: baseTs - 1000 * 60 * 3,
        updated_at: baseTs - 1000 * 60 * 3,
        openid,
        role,
        form: formApproved
      };
      db.basic_forms.unshift(bfA);

      const saA = {
        _id: genId("sa"),
        created_at: baseTs - 1000 * 60 * 3 + 1000,
        updated_at: baseTs - 1000 * 60 * 3 + 1000,
        openid,
        role,
        agree: true,
        rulesText: `Demo safety rules (${role}) - approved.`,
        signature: { type: "localTempPath", value: `demo://signature-${role}-approved.png` }
      };
      db.safety_agreements.unshift(saA);

      const npA = deriveNamePlate(role, formApproved);
      const evApproved = {
        _id: genId("ev"),
        created_at: baseTs - 1000 * 60 * 2,
        updated_at: baseTs - 1000 * 60 * 2,
        openid,
        role,
        status: "entry_approved",
        basicFormId: bfA._id,
        safetyAgreementId: saA._id,
        personName: npA.name,
        plateNumber: npA.plate,
        summary: String(formApproved.visitPurpose || formApproved.cargoInfo || "").slice(0, 40),
        reviewed_by: reviewer
      };
      db.events.unshift(evApproved);

      db.event_records.unshift({
        _id: genId("er"),
        event_id: evApproved._id,
        ts: evApproved.created_at,
        created_at: evApproved.created_at,
        actor: reviewer,
        action: "approve",
        msg: "APPROVE: entry_pending -> entry_approved (seed)"
      });

      // --- 2) exit_pending ---
      // logistics 需要 exit_form，其他 role 不需要
      let exitFormId = "";
      if (role === "logistics") {
        const exitForm = {
          waybillNo: "WB-DEMO-0001",
          cargoOutInfo: "Exit cargo info (demo): 5 pallets, gate A, 10:30",
          attachments: [{ name: "exit-proof.jpg", type: "image", url: "demo://exit-proof.jpg" }]
        };
        validateExitForm(role, exitForm);

        const xf = {
          _id: genId("xf"),
          created_at: baseTs - 1000 * 60 * 1,
          updated_at: baseTs - 1000 * 60 * 1,
          openid,
          role,
          eventId: "", // demo 不強依賴，但你也可以塞後面 evExitPending._id 再回寫
          form: exitForm
        };
        db.exit_forms.unshift(xf);
        exitFormId = xf._id;
      }

      const evExitPending = {
        _id: genId("ev"),
        created_at: baseTs - 1000 * 60 * 1,
        updated_at: baseTs - 1000 * 60 * 1,
        openid,
        role,
        status: "exit_pending",
        basicFormId: bfA._id,
        safetyAgreementId: saA._id,
        exitFormId: exitFormId || undefined,
        personName: npA.name,
        plateNumber: npA.plate,
        summary: "Exit submitted (demo)"
      };
      db.events.unshift(evExitPending);

      // 若是 logistics，把 exit_form.eventId 補回去（可選，但一致性更好）
      if (role === "logistics" && exitFormId) {
        const xf = db.exit_forms.find(x => x._id === exitFormId);
        if (xf) xf.eventId = evExitPending._id;
      }

      db.event_records.unshift({
        _id: genId("er"),
        event_id: evExitPending._id,
        ts: evExitPending.created_at,
        created_at: evExitPending.created_at,
        actor: openid,
        action: "exit_submit",
        msg: "EXIT_SUBMIT: entry_approved -> exit_pending (seed)"
      });
    }

    // ✅ 同一個 openid：補 entry_approved + exit_pending
    seedApprovedAndExitPending("logistics", DEMO_USERS.logistics);
    seedApprovedAndExitPending("supplier", DEMO_USERS.supplier);
    seedApprovedAndExitPending("visitor", DEMO_USERS.visitor);

    db.__seed.demo_events_v2 = true;
    db.event_records = db.event_records.slice(0, 2000);
  }

  // 控制資料量（可選）
  db.basic_forms = db.basic_forms.slice(0, 500);
  db.safety_agreements = db.safety_agreements.slice(0, 500);
  db.exit_forms = db.exit_forms.slice(0, 800);
  db.events = db.events.slice(0, 500);
}

function ensureBootstrap() {
  const db = dbGet();
  db.admin_users = db.admin_users || [];
  db.event_records = db.event_records || [];
  db.templates = db.templates || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.basic_forms = db.basic_forms || [];
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];
  db.exit_forms = db.exit_forms || [];
  db.__seed = db.__seed || {};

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

  // ✅ 自動建立 3 筆 demo events（只會做一次）
  ensureDemoEvents(db);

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

      if (!["logistics", "supplier", "visitor"].includes(role)) {
        throw new Error("Invalid role");
      }

      validateBySchema(role, form);

      db.basic_forms = db.basic_forms || [];

      const record = {
        _id: genId("bf"),
        created_at: now(),
        updated_at: now(),
        openid: requesterOpenid,
        role,
        form
      };

      db.basic_forms.unshift(record);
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
    // DEV: Login OpenID options
    // -------------------------
    case "devListLoginOpenids": {
      const presets = [
        "fake-super-admin",
        "fake-senior-admin",
        "fake-admin-logistics",

        // ✅ demo users
        DEMO_USERS.logistics,
        DEMO_USERS.supplier,
        DEMO_USERS.visitor,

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

      const bf = (db.basic_forms || []).find(
        x => x._id === basicFormId && x.openid === requesterOpenid && x.role === role
      );
      if (!bf) throw new Error("Basic form not found");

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
        openid: requesterOpenid,
        role,
        status: "entry_pending",
        basicFormId,
        safetyAgreementId,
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
      if (st !== "entry_rejected") {
        throw new Error("Resubmit is only allowed when entry is rejected");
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
      ev.status = "entry_pending";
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
      const tab = String(payload.tab || payload.statusGroup || "pending");
      const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
      const cursor = Math.max(0, Number(payload.cursor || 0));

      const startTime = payload.startTime ? Number(payload.startTime) : null;
      const endTime = payload.endTime ? Number(payload.endTime) : null;

      let allowedRoles = ["logistics", "supplier", "visitor"];
      if (me.role === ROLE.ADMIN) {
        allowedRoles = allowedRoles.filter(r => (me.scopes || []).includes(r));
        if (allowedRoles.length === 0) throw new Error("Permission denied");
      }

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

      list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

      const slice = list.slice(cursor, cursor + limit);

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

    // -------------------------
    // ✅ Admin Event Detail
    // -------------------------
    case "adminEventGetDetail": {
      const me = requireAdmin(db, requesterOpenid);

      const id = String((data && data.id) || "").trim();
      if (!id) throw new Error("Missing id");

      let allowedRoles = ["logistics", "supplier", "visitor"];
      if (me.role === ROLE.ADMIN) {
        allowedRoles = allowedRoles.filter(r => (me.scopes || []).includes(r));
        if (allowedRoles.length === 0) throw new Error("Permission denied");
      }

      const ev = (db.events || []).find(x => x._id === id);
      if (!ev) return { ok: true, event: null };

      if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

      const basicForm = (db.basic_forms || []).find(x => x._id === ev.basicFormId) || null;
      const safetyAgreement = (db.safety_agreements || []).find(x => x._id === ev.safetyAgreementId) || null;

      const adminMeta = {
        reviewedBy: ev.reviewed_by || "",
        reviewNote: ev.review_note || "",
        violationCount: Number(ev.violation_count || 0),
        hasRecord: !!ev.has_record
      };

      const sameUser = (db.events || []).filter(x => x.openid === ev.openid);
      const samePlate = (db.events || []).filter(x => String(x.plateNumber || "") === String(ev.plateNumber || "") && String(ev.plateNumber || "").trim() !== "");
      const rejectedCount = sameUser.filter(x => String(x.status || "").includes("rejected")).length;

      const rawTrail = (db.event_records || []).filter(r => r && r.event_id === id);
      const auditTrail = (rawTrail.length > 0)
        ? rawTrail.map(r => ({
            ts: r.ts || r.created_at || now(),
            msg: r.msg || r.action || "Updated"
          }))
        : [{
            ts: ev.created_at || now(),
            msg: "Created / submitted"
          }];

      const history = {
        totalByUser: sameUser.length,
        totalByPlate: samePlate.length,
        rejectedCount,
        auditTrail
      };

      const exitForm = ev.exitFormId
        ? ((db.exit_forms || []).find(x => x._id === ev.exitFormId) || null)
        : null;

      return {
        ok: true,
        event: ev,
        basicForm,
        safetyAgreement,
        exitForm,
        adminMeta,
        history
      };
    }

    // -------------------------
    // ✅ Admin Event Review (approve / reject)
    // -------------------------
    case "adminEventReview": {
      const me = requireAdmin(db, requesterOpenid);

      const id = String((data && data.id) || "").trim();
      const action = String((data && data.action) || "").trim();
      if (!id) throw new Error("Missing id");
      if (!(action === "approve" || action === "reject")) throw new Error("Invalid action");

      let allowedRoles = ["logistics", "supplier", "visitor"];
      if (me.role === ROLE.ADMIN) {
        allowedRoles = allowedRoles.filter(r => (me.scopes || []).includes(r));
        if (allowedRoles.length === 0) throw new Error("Permission denied");
      }

      const ev = (db.events || []).find(x => x._id === id);
      if (!ev) throw new Error("Event not found");
      if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

      const st = String(ev.status || "entry_pending");

      if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
        throw new Error("This event cannot be reviewed");
      }

      const isExit = (st === "exit_pending");
      let nextStatus = st;

      if (action === "approve") {
        nextStatus = isExit ? "exit_approved" : "entry_approved";
      } else {
        nextStatus = isExit ? "exit_rejected" : "entry_rejected";
      }

      ev.status = nextStatus;
      ev.updated_at = now();
      ev.reviewed_by = requesterOpenid;

      db.event_records = db.event_records || [];
      db.event_records.unshift({
        _id: genId("er"),
        event_id: id,
        ts: now(),
        created_at: now(),
        actor: requesterOpenid,
        action: action,
        msg: `${action.toUpperCase()}: ${st} -> ${nextStatus}`
      });
      db.event_records = db.event_records.slice(0, 2000);

      dbSet(db);
      return { ok: true, status: nextStatus };
    }

    // -------------------------
    // ✅ Exit Form Submit
    // -------------------------
    case "exitFormSubmit": {
      const payload = data || {};
      const role = String(payload.role || "").trim();
      const eventId = String(payload.eventId || "").trim();
      const form = payload.form || {};

      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");
      if (role !== "logistics") throw new Error("Exit form not required for this role");

      // must own the event
      const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      // allow editing only in entry_approved OR exit_rejected (not in exit_pending!)
      if (!(st === "entry_approved" || st === "exit_rejected")) {
        throw new Error("Exit form cannot be edited in current status");
      }

      validateExitForm(role, form);

      db.exit_forms = db.exit_forms || [];
      const record = {
        _id: genId("xf"),
        created_at: now(),
        updated_at: now(),
        openid: requesterOpenid,
        role,
        eventId,
        form
      };
      db.exit_forms.unshift(record);
      db.exit_forms = db.exit_forms.slice(0, 800);

      // attach latest exit form id to event (draft-like)
      ev.exitFormId = record._id;
      ev.updated_at = now();

      dbSet(db);
      return { ok: true, id: record._id };
    }

    // -------------------------
    // ✅ Exit Form Get
    // -------------------------
    case "exitFormGet": {
      const role = String((data && data.role) || "").trim();
      const id = String((data && data.id) || "").trim();
      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!id) throw new Error("Missing id");

      const rec = (db.exit_forms || []).find(x => x._id === id && x.openid === requesterOpenid && x.role === role);
      if (!rec) throw new Error("Exit form not found");
      return { ok: true, exitForm: rec };
    }

    // -------------------------
    // ✅ Event Exit Submit (entry_approved -> exit_pending)
    // -------------------------
    case "eventExitSubmit": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();
      const exitFormId = String((data && data.exitFormId) || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");

      const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (st !== "entry_approved") throw new Error("Exit submit not allowed");

      if (role === "logistics") {
        if (!exitFormId) throw new Error("Missing exitFormId");
        const xf = (db.exit_forms || []).find(x => x._id === exitFormId && x.openid === requesterOpenid && x.role === role);
        if (!xf) throw new Error("Exit form not found");
        ev.exitFormId = exitFormId;
      }

      ev.status = "exit_pending";
      ev.updated_at = now();

      db.event_records = db.event_records || [];
      db.event_records.unshift({
        _id: genId("er"),
        event_id: eventId,
        ts: now(),
        created_at: now(),
        actor: requesterOpenid,
        action: "exit_submit",
        msg: `EXIT_SUBMIT: entry_approved -> exit_pending`
      });
      db.event_records = db.event_records.slice(0, 2000);

      dbSet(db);
      return { ok: true, status: ev.status };
    }

    // -------------------------
    // ✅ Event Exit Resubmit (exit_rejected -> exit_pending)
    // -------------------------
    case "eventExitResubmit": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();
      const exitFormId = String((data && data.exitFormId) || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");

      const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (st !== "exit_rejected") throw new Error("Exit resubmit not allowed");

      if (role === "logistics") {
        if (!exitFormId) throw new Error("Missing exitFormId");
        const xf = (db.exit_forms || []).find(x => x._id === exitFormId && x.openid === requesterOpenid && x.role === role);
        if (!xf) throw new Error("Exit form not found");
        ev.exitFormId = exitFormId;
      }

      ev.status = "exit_pending";
      ev.updated_at = now();

      db.event_records = db.event_records || [];
      db.event_records.unshift({
        _id: genId("er"),
        event_id: eventId,
        ts: now(),
        created_at: now(),
        actor: requesterOpenid,
        action: "exit_resubmit",
        msg: `EXIT_RESUBMIT: exit_rejected -> exit_pending`
      });
      db.event_records = db.event_records.slice(0, 2000);

      dbSet(db);
      return { ok: true, status: ev.status };
    }

    // -------------------------
    // ✅ Event Exit Cancel (exit_pending/exit_rejected -> entry_approved)
    // -------------------------
    case "eventExitCancel": {
      const role = String((data && data.role) || "").trim();
      const eventId = String((data && data.eventId) || "").trim();

      if (!["logistics", "supplier", "visitor"].includes(role)) throw new Error("Invalid role");
      if (!eventId) throw new Error("Missing eventId");

      const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (!(st === "exit_pending" || st === "exit_rejected")) throw new Error("Exit cancel not allowed");

      ev.status = "entry_approved";
      ev.updated_at = now();

      db.event_records = db.event_records || [];
      db.event_records.unshift({
        _id: genId("er"),
        event_id: eventId,
        ts: now(),
        created_at: now(),
        actor: requesterOpenid,
        action: "exit_cancel",
        msg: `EXIT_CANCEL: ${st} -> entry_approved`
      });
      db.event_records = db.event_records.slice(0, 2000);

      dbSet(db);
      return { ok: true, status: ev.status };
    }

    default:
      throw new Error(`Unknown function: ${name}`);
  }
}
