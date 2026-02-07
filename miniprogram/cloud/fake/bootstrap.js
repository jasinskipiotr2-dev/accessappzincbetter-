// miniprogram/cloud/fake/bootstrap.js
import { dbGet, dbSet, genId } from "./db";
import { ROLE, DEMO_USERS, DEV_OPENID_KEY, DB_CAP } from "./constants";
import { now, upsertAdmin, deriveNamePlate, ensureProfile } from "./utils";
import { validateBySchema, validateExitForm } from "./validators";

// ✅ 讀 exit_form schema，用來產生 demo exit form
const { getExitSchema } = require("../../pages/exit_form/schema");

function ensureSeedAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const openid = String(record.openid || "").trim();
  if (!openid) return;

  const idx = db.admin_users.findIndex(u => u && u.openid === openid);
  if (idx >= 0) {
    // ✅ already exists → DO NOT overwrite anything (role/scopes/status all keep)
    return;
  }

  // ✅ not exists → create with defaults
  upsertAdmin(db, record);
}


function genDemoValueByKey(key) {
  const k = String(key || "");

  // ---- you can customize demo values here ----
  if (k === "trackingNumber") return "TRK-DEMO-0001";

  if (k === "senderName") return "Sender Demo";
  if (k === "senderPhone") return "0912-000-111";
  if (k === "senderAddress") return "Sender Address Demo\nNo.1, Demo Rd.";

  if (k === "receiverName") return "Receiver Demo";
  if (k === "receiverPhone") return "0912-222-333";
  if (k === "receiverAddress") return "Receiver Address Demo\nNo.2, Demo St.";

  if (k === "cargoDesc") return "Demo cargo: cartons x 20";
  if (k === "cargoQty") return "20";
  if (k === "cargoWeight") return "120kg";
  if (k === "cargoValue") return "USD 500";

  if (k === "shippingMethod") return "ground";
  if (k === "eta") return "2026-01-25";
  if (k === "shippingFee") return "USD 30";

  if (k === "hsCode") return "8471.30";
  if (k === "specialMarks") return "fragile";

  // fallback
  return "demo";
}

function genDemoExitFormBySchema(role) {
  const schema = getExitSchema(role);
  if (!schema) return null;

  const form = {};

  // fields: give demo values (required + optional)
  (schema.fields || []).forEach((f) => {
    if (!f || !f.key) return;
    form[f.key] = genDemoValueByKey(f.key);
  });

  // ✅ attachments: keep schema satisfied but REMOVE demo-attachment.jpg image
  // If validator requires at least one attachment, provide a harmless placeholder PDF link.
  (schema.attachments || []).forEach((a) => {
    if (!a || !a.key) return;

    // Option 1: placeholder pdf (recommended, avoids image preview logic)
    form[a.key] = [
      {
        name: "placeholder.pdf",
        type: "pdf",
        url: "demo://placeholder.pdf" // you won't preview it in exit_info anymore
      }
    ];

    // Option 2 (if your validator allows empty): uncomment this instead
    // form[a.key] = [];
  });

  return form;
}

/**
 * ✅ 一次性 demo seed：建立 demo events（原樣搬過來）
 */
function ensureDemoEvents(db) {
  db.__seed = db.__seed || {};

  db.basic_forms = db.basic_forms || [];
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];
  db.exit_forms = db.exit_forms || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.event_records = db.event_records || [];

  // demo openid 出現在 devListLoginOpenids
  Object.values(DEMO_USERS).forEach((oid) => {
    if (!db.dev_user_openids.includes(oid)) db.dev_user_openids.unshift(oid);
  });
  db.dev_user_openids = db.dev_user_openids.slice(0, DB_CAP.dev_user_openids);

  const baseTs = now();

  // v1: entry_pending (保留原邏輯)
  if (!db.__seed.demo_events_v1) {
    // 1) logistics
    const logisticsForm = {
      name: "Demo User L",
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

    // 2) supplier
    const supplierForm = {
      name: "Demo User S",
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

    // 3) visitor
    const visitorForm = {
      name: "Demo User V",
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

    db.__seed.demo_events_v1 = true;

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
    db.event_records = db.event_records.slice(0, DB_CAP.event_records);
  }

  // v2: entry_approved + exit_pending
  if (!db.__seed.demo_events_v2) {
    const reviewer = "fake-admin-logistics";

    function seedApprovedAndExitPending(role, openid) {
      const formApproved =
        role === "logistics"
          ? {
              name: "Demo User L",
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
              name: "Demo User S",
              phone: "0987654321",
              companyName: "Demo Supplier Inc.",
              visitPurpose: "Approved delivery",
              plate: "XYZ-5678"
            }
          : {
              name: "Demo User V",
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

      let exitFormId = "";
      if (role === "logistics") {
        // ✅ schema-driven demo exit form
        const exitForm = genDemoExitFormBySchema(role);
        validateExitForm(role, exitForm);

        const xf = {
          _id: genId("xf"),
          created_at: baseTs - 1000 * 60 * 1,
          updated_at: baseTs - 1000 * 60 * 1,
          openid,
          role,
          eventId: "",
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

      if (role === "logistics" && exitFormId) {
        const xf = db.exit_forms.find((x) => x._id === exitFormId);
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

    seedApprovedAndExitPending("logistics", DEMO_USERS.logistics);
    seedApprovedAndExitPending("supplier", DEMO_USERS.supplier);
    seedApprovedAndExitPending("visitor", DEMO_USERS.visitor);

    db.__seed.demo_events_v2 = true;
    db.event_records = db.event_records.slice(0, DB_CAP.event_records);
  }

  db.basic_forms = db.basic_forms.slice(0, DB_CAP.basic_forms);
  db.safety_agreements = db.safety_agreements.slice(0, DB_CAP.safety_agreements);
  db.exit_forms = db.exit_forms.slice(0, DB_CAP.exit_forms);
  db.events = db.events.slice(0, DB_CAP.events);
}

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
  db.__seed = db.__seed || {};
  db.__seed.seed_admins_once = db.__seed.seed_admins_once || false;

  // SUPER_ADMIN
  if (!db.__seed.seed_admins_once) {
    ensureSeedAdmin(db, {
      openid: "fake-super-admin",
      role: ROLE.SUPER,
      scopes: [
        "logistics",
        "supplier",
        "visitor",
        "admin_manage",
        "template_manage",
        "event_view_all",
        "event_audit"
      ],
      status: "active",
      created_by: "system"
    });

    // SENIOR_ADMIN
    ensureSeedAdmin(db, {
      openid: "fake-senior-admin",
      role: ROLE.SENIOR,
      scopes: ["logistics", "supplier", "visitor", "admin_manage", "template_manage", "event_audit"],
      status: "active",
      created_by: "fake-super-admin"
    });

    // sample ADMIN
    ensureSeedAdmin(db, {
      openid: "fake-admin-logistics",
      role: ROLE.ADMIN,
      scopes: ["logistics", "event_audit"],
      status: "active",
      created_by: "fake-super-admin"
    });

    db.__seed.seed_admins_once = true;
  }

  // ✅ create profiles for known accounts (wechatId simulation)
  const knownOpenids = [
    "fake-super-admin",
    "fake-senior-admin",
    "fake-admin-logistics",
    DEMO_USERS.logistics,
    DEMO_USERS.supplier,
    DEMO_USERS.visitor,
    "fake-user-example"
  ];

  knownOpenids.forEach((oid) => {
    ensureProfile(db, { openid: oid, wechatId: `wx_${oid}` });
  });

  // Also for dev_user_openids generated later, we’ll ensure on login in auth handler.

  ensureDemoEvents(db);

  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }
}
