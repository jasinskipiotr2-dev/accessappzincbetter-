// miniprogram/cloud/fake/seed.js
const { genId, upsertAdmin, ensureProfile } = require("./db");
const { ROLE, DEMO_USERS, DB_CAP } = require("./constants");
const { now, deriveNamePlate } = require("./utils");
const { validateBySchema, validateExitForm } = require("./validators");
const { getExitSchema } = require("./exit_form_schema");

function ensureSeedAdmin(db, record) {
  db.admin_users = db.admin_users || [];

  const openid = String(record.openid || "").trim();

  if (!openid) return;

  const idx = db.admin_users.findIndex((u) => u && u.openid === openid);

  if (idx >= 0) return;

  upsertAdmin(db, record);
}

function genDemoValueByKey(key) {
  const k = String(key || "");

  if (k === "trackingNumber") return "TRK-DEMO-0001";

  if (k === "senderName") return "Sender Demo";
  if (k === "senderPhone") return "15123456789";
  if (k === "senderAddress") return "Sender Address Demo\nNo.1, Demo Rd.";

  if (k === "receiverName") return "Receiver Demo";
  if (k === "receiverPhone") return "16123456789";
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

  return "demo";
}

function genDemoExitFormBySchema(role) {
  const schema = getExitSchema(role);

  if (!schema) return null;

  const form = {};

  (schema.fields || []).forEach((f) => {
    if (!f || !f.key) return;

    form[f.key] = genDemoValueByKey(f.key);
  });

  (schema.attachments || []).forEach((a) => {
    if (!a || !a.key) return;

    form[a.key] = [
      {
        name: "placeholder.pdf",
        type: "pdf",
        url: "demo://placeholder.pdf"
      }
    ];
  });

  return form;
}

function textMap(eng, chs, cht) {
  return {
    eng: eng || "",
    chs: chs || "",
    cht: cht || ""
  };
}

function textItem(eng, chs, cht) {
  return {
    _id: genId("egi"),
    type: "text",
    textByLang: textMap(eng, chs, cht)
  };
}

function imageItem(url, name, engDesc, chsDesc, chtDesc) {
  return {
    _id: genId("egi"),
    type: "image",
    url,
    name: name || "",
    descByLang: textMap(engDesc, chsDesc, chtDesc)
  };
}

function fileItem(url, name, engDesc, chsDesc, chtDesc) {
  return {
    _id: genId("egf"),
    type: "file",
    url,
    name: name || "",
    descByLang: textMap(engDesc, chsDesc, chtDesc)
  };
}

function genDemoEntryGuideBlocks(role) {
  if (role === "logistics") {
    return [
      {
        _id: genId("egb"),
        titleByLang: textMap("", "", ""),
        items: [
          textItem(
            ":::center\n# Entry Instruction\n:::\nPlease enter through the logistics gate.",
            ":::center\n# 入场说明\n:::\n请由物流入口进场。",
            ":::center\n# 入廠說明\n:::\n請由物流入口進場。"
          ),
          textItem(
            "Show this approval page to the guard.",
            "请向警卫出示本核准页面。",
            "請向警衛出示本核准頁面。"
          ),
          textItem(
            "Prepare the waybill in advance if needed.",
            "如有货单，请提前准备好以便查验。",
            "如有貨單，請提前準備好以便查驗。"
          )
        ]
      },
      {
        _id: genId("egb"),
        titleByLang: textMap("Route Map", "路线图", "路線圖"),
        items: [
          imageItem(
            "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map",
            "logistics-map.jpg",
            "Logistics entry route",
            "物流入场路线",
            "物流入場路線"
          )
        ]
      },
      {
        _id: genId("egb"),
        titleByLang: textMap("Documents", "随附文件", "隨附文件"),
        items: [
          fileItem(
            "https://example.com/demo/logistics-entry-sop.pdf",
            "Logistics Entry SOP.pdf",
            "Please review before arrival",
            "进场前请先阅读",
            "進場前請先閱讀"
          )
        ]
      }
    ];
  }

  if (role === "supplier") {
    return [
      {
        _id: genId("egb"),
        titleByLang: textMap("", "", ""),
        items: [
          textItem(
            ":::center\n# Entry Instruction\n:::\nPlease enter through the supplier gate.",
            ":::center\n# 入场说明\n:::\n请由供应商入口进场。",
            ":::center\n# 入廠說明\n:::\n請由供應商入口進場。"
          ),
          textItem(
            "Inform the guard of your host and company.",
            "请向警卫说明来访单位及受访人。",
            "請向警衛說明來訪單位及受訪人。"
          )
        ]
      },
      {
        _id: genId("egb"),
        titleByLang: textMap("Location Guide", "位置示意", "位置示意"),
        items: [
          imageItem(
            "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide",
            "supplier-map.jpg",
            "Supplier entrance guide",
            "供应商入口示意",
            "供應商入口示意"
          )
        ]
      }
    ];
  }

  return [
    {
      _id: genId("egb"),
      titleByLang: textMap("", "", ""),
      items: [
        textItem(
          ":::center\n# Entry Instruction\n:::\nPlease enter through the visitor gate.",
          ":::center\n# 入场说明\n:::\n请由访客入口进场。",
          ":::center\n# 入廠說明\n:::\n請由訪客入口進場。"
        ),
        textItem(
          "Show this approval page and complete check-in.",
          "请出示本核准页面并完成报到。",
          "請出示本核准頁面並完成報到。"
        )
      ]
    },
    {
      _id: genId("egb"),
      titleByLang: textMap("Documents", "随附文件", "隨附文件"),
      items: [
        fileItem(
          "https://example.com/demo/visitor-guide.pdf",
          "Visitor Guide.pdf",
          "Visitor entry guide",
          "访客入场指引",
          "訪客入場指引"
        )
      ]
    }
  ];
}

function ensureDemoEntryGuides(db) {
  db.entry_guides = db.entry_guides || [];
  db.__seed = db.__seed || {};

  if (db.__seed.demo_entry_guides_v1) return;

  const t = now();

  ["logistics", "supplier", "visitor"].forEach((role) => {
    db.entry_guides.push({
      _id: genId("eg"),
      role,
      created_at: t,
      updated_at: t,
      created_by: "seed",
      defaultLang: "chs",
      blocks: genDemoEntryGuideBlocks(role)
    });
  });

  db.__seed.demo_entry_guides_v1 = true;
}

function genDemoEntryBlocks(role) {
  if (role === "logistics") {
    return [
      {
        type: "text",
        title: "入場說明 / Entry Instruction",
        contents: [
          "請由物流車道入口進場，向警衛出示本頁核准畫面。",
          "Please enter through the logistics gate and show this approval page to the guard.",
          "如有貨單，請先備妥以利查驗。"
        ]
      },
      {
        type: "text",
        title: "裝卸提醒 / Loading Reminder",
        contents: [
          "請依現場人員指示停靠指定月台。",
          "裝貨或卸貨期間請勿離開車輛太久，並保持通訊順暢。"
        ]
      },
      {
        type: "images",
        title: "路線圖 / Route Map",
        items: [
          {
            url: "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map",
            name: "Logistics Entry Map",
            desc: "示意用路線圖"
          },
          {
            url: "https://dummyimage.com/1200x720/f1f8e9/33691e&text=Loading+Dock+Guide",
            name: "Loading Dock Guide",
            desc: "示意用月台圖"
          }
        ]
      },
      {
        type: "files",
        title: "隨附文件 / Documents",
        items: [
          {
            url: "https://example.com/demo/logistics-entry-sop.pdf",
            name: "Logistics Entry SOP.pdf",
            desc: "進場前可先閱讀作業說明"
          },
          {
            url: "https://example.com/demo/loading-safety-notice.pdf",
            name: "Loading Safety Notice.pdf",
            desc: "裝卸貨安全提醒"
          }
        ]
      }
    ];
  }

  if (role === "supplier") {
    return [
      {
        type: "text",
        title: "入場說明 / Entry Instruction",
        contents: [
          "請由供應商入口進場，並向警衛說明來訪單位與受訪人。",
          "Please use the supplier entrance and inform the guard of your host.",
          "如攜帶樣品或零件，請於櫃台完成登記。"
        ]
      },
      {
        type: "text",
        title: "報到提醒 / Check-in Reminder",
        contents: [
          "完成入場後，請前往倉庫接待點或依邀請人指示移動。",
          "若需等候，請勿阻塞車道或裝卸區域。"
        ]
      },
      {
        type: "images",
        title: "位置示意 / Location Guide",
        items: [
          {
            url: "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide",
            name: "Supplier Entrance Guide",
            desc: "供應商入口示意"
          }
        ]
      },
      {
        type: "files",
        title: "隨附文件 / Documents",
        items: [
          {
            url: "https://example.com/demo/supplier-arrival-guide.pdf",
            name: "Supplier Arrival Guide.pdf",
            desc: "供應商進場說明"
          }
        ]
      }
    ];
  }

  return [
    {
      type: "text",
      title: "入場說明 / Entry Instruction",
      contents: [
        "請由訪客入口進場，出示本頁核准畫面並完成報到。",
        "Please enter through the visitor gate and show this approval page at check-in.",
        "若攜帶筆電或設備，請依現場規定登記。"
      ]
    },
    {
      type: "text",
      title: "來訪提醒 / Visitor Reminder",
      contents: [
        "請等候受訪人或由接待人員帶領進入。",
        "未經允許請勿進入管制區域。"
      ]
    },
    {
      type: "images",
      title: "訪客動線 / Visitor Route",
      items: [
        {
          url: "https://dummyimage.com/1200x720/fff3e0/e65100&text=Visitor+Route+Map",
          name: "Visitor Route Map",
          desc: "訪客路線示意"
        }
      ]
    },
    {
      type: "files",
      title: "隨附文件 / Documents",
      items: [
        {
          url: "https://example.com/demo/visitor-guide.pdf",
          name: "Visitor Guide.pdf",
          desc: "訪客入場指引"
        }
      ]
    }
  ];
}

function buildDemoSafetyAgreement(openid, role, ts, suffix) {
  return {
    _id: genId("sa"),
    created_at: ts,
    updated_at: ts,
    openid,
    role,
    agree: true,
    rulesText: `Demo safety rules (${role})${suffix ? ` - ${suffix}` : ""}.`,
    signature: {
      type: "localTempPath",
      value: `demo://signature-${role}${suffix ? `-${suffix}` : ""}.png`
    }
  };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function dateKeyFromTs(ts) {
  const d = new Date(Number(ts || now()));

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateKeyDaysOffset(days) {
  const d = new Date();

  d.setDate(d.getDate() + Number(days || 0));

  return dateKeyFromTs(d.getTime());
}

function buildDemoEvent({
  openid,
  role,
  status,
  basicFormId,
  safetyAgreementId,
  form,
  ts,
  reviewer,
  summary,
  entryBlocks,
  plannedEntryDate
}) {
  const np = deriveNamePlate(role, form);

  const base = {
    _id: genId("ev"),
    created_at: ts,
    updated_at: ts,
    openid,
    role,
    plannedEntryDate: plannedEntryDate || dateKeyFromTs(ts),
    status,
    basicFormId,
    safetyAgreementId,
    personName: np.name,
    plateNumber: np.plate,
    summary: String(summary || form.visitPurpose || form.cargoInfo || "").slice(0, 40)
  };

  if (reviewer) {
    base.reviewed_by = reviewer;
  }

  if (entryBlocks) {
    base.entry_blocks = entryBlocks;
    base.entry_gate = role === "logistics"
      ? "Gate A / Logistics Lane"
      : role === "supplier"
      ? "Gate B / Supplier Entry"
      : "Gate C / Visitor Entry";
    base.entry_note = role === "logistics"
      ? "Show approval page to the guard and proceed to the assigned loading dock."
      : role === "supplier"
      ? "Check in at supplier reception and wait for your host."
      : "Check in at visitor reception and wait for the invited contact.";
    base.entry_map_url = role === "logistics"
      ? "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map"
      : role === "supplier"
      ? "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide"
      : "https://dummyimage.com/1200x720/fff3e0/e65100&text=Visitor+Route+Map";
  }

  return base;
}

function pushEventRecord(db, eventId, ts, actor, action, msg) {
  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts,
    created_at: ts,
    actor,
    action,
    msg
  });
}

function seedPendingDemoEvents(db, baseTs) {
  const logisticsForm = {
    name: "Demo User L",
    phone: "13123456789",
    logCompany: "Demo Logistics Co.",
    cargoInfo: "Demo cargo: cartons x 20",
    plate: "京A12345",
    loadType: "load",
    vehicleWeight: "3.5T",
    cargoWeight: "1.2T",
    waybill: [
      {
        name: "demo-waybill.jpg",
        type: "image",
        url: "demo://waybill.jpg"
      }
    ]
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

  const saLog = buildDemoSafetyAgreement(
    DEMO_USERS.logistics,
    "logistics",
    baseTs - 1000 * 60 * 11,
    ""
  );

  db.safety_agreements.unshift(saLog);

  const evLog = buildDemoEvent({
    openid: DEMO_USERS.logistics,
    role: "logistics",
    status: "entry_pending",
    basicFormId: bfLog._id,
    safetyAgreementId: saLog._id,
    form: logisticsForm,
    ts: baseTs - 1000 * 60 * 10,
    summary: logisticsForm.cargoInfo
  });

  db.events.unshift(evLog);

  const supplierForm = {
    name: "Demo User S",
    phone: "13876543210",
    companyName: "Demo Supplier Inc.",
    visitPurpose: "Deliver components to warehouse",
    plate: "沪B67890",
    invitee: "Warehouse / Bob"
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

  const saSup = buildDemoSafetyAgreement(
    DEMO_USERS.supplier,
    "supplier",
    baseTs - 1000 * 60 * 8,
    ""
  );

  db.safety_agreements.unshift(saSup);

  const evSup = buildDemoEvent({
    openid: DEMO_USERS.supplier,
    role: "supplier",
    status: "entry_pending",
    basicFormId: bfSup._id,
    safetyAgreementId: saSup._id,
    form: supplierForm,
    ts: baseTs - 1000 * 60 * 7,
    summary: supplierForm.visitPurpose
  });

  db.events.unshift(evSup);

  const visitorForm = {
    name: "Demo User V",
    phone: "13900111222",
    companyName: "Demo Visitor Co.",
    invitee: "HR / Alice",
    visitPurpose: "Interview / meeting",
    plate: "粤C13579"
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

  const saVis = buildDemoSafetyAgreement(
    DEMO_USERS.visitor,
    "visitor",
    baseTs - 1000 * 60 * 5,
    ""
  );

  db.safety_agreements.unshift(saVis);

  const evVis = buildDemoEvent({
    openid: DEMO_USERS.visitor,
    role: "visitor",
    status: "entry_pending",
    basicFormId: bfVis._id,
    safetyAgreementId: saVis._id,
    form: visitorForm,
    ts: baseTs - 1000 * 60 * 4,
    summary: visitorForm.visitPurpose
  });

  db.events.unshift(evVis);

  [evLog, evSup, evVis].forEach((ev) => {
    pushEventRecord(
      db,
      ev._id,
      ev.created_at,
      ev.openid,
      "create",
      "Created / submitted"
    );
  });
}

function seedExpiredPendingDemoEvent(db, baseTs) {
  const expiredTs = baseTs - 1000 * 60 * 60 * 24;
  const expiredDate = dateKeyDaysOffset(-1);

  const expiredForm = {
    name: "Demo Expired Pending",
    phone: "13000000001",
    companyName: "Expired Pending Demo Co.",
    visitPurpose: "Expired entry pending test",
    plate: "测E00001",
    invitee: "Admin / Test"
  };

  validateBySchema("visitor", expiredForm);

  const bf = {
    _id: genId("bf"),
    created_at: expiredTs - 1000 * 60 * 3,
    updated_at: expiredTs - 1000 * 60 * 3,
    openid: DEMO_USERS.visitor,
    role: "visitor",
    form: expiredForm
  };

  db.basic_forms.unshift(bf);

  const sa = buildDemoSafetyAgreement(
    DEMO_USERS.visitor,
    "visitor",
    expiredTs - 1000 * 60 * 2,
    "expired-pending"
  );

  db.safety_agreements.unshift(sa);

  const ev = buildDemoEvent({
    openid: DEMO_USERS.visitor,
    role: "visitor",
    status: "entry_pending",
    basicFormId: bf._id,
    safetyAgreementId: sa._id,
    form: expiredForm,
    ts: expiredTs - 1000 * 60,
    plannedEntryDate: expiredDate,
    summary: expiredForm.visitPurpose
  });

  db.events.unshift(ev);

  pushEventRecord(
    db,
    ev._id,
    ev.created_at,
    ev.openid,
    "create",
    "Created / submitted expired pending demo"
  );
}

function seedApprovedAndExitPending(db, role, openid, baseTs) {
  const reviewer = "fake-admin-logistics";
  const formApproved = role === "logistics"
    ? {
        name: "Demo User L",
        phone: "14123456789",
        logCompany: "Demo Logistics Co.",
        cargoInfo: "Approved cargo: pallets x 5",
        plate: "沪B67890",
        loadType: "load",
        vehicleWeight: "3.5T",
        cargoWeight: "1.2T",
        waybill: [
          {
            name: "approved-waybill.jpg",
            type: "image",
            url: "demo://approved-waybill.jpg"
          }
        ]
      }
    : role === "supplier"
    ? {
        name: "Demo User S",
        phone: "13876543210",
        companyName: "Demo Supplier Inc.",
        visitPurpose: "Approved delivery",
        plate: "京A12345",
        invitee: "Warehouse / Bob"
      }
    : {
        name: "Demo User V",
        phone: "13900111222",
        companyName: "Demo Visitor Co.",
        visitPurpose: "Approved visit",
        plate: "粤C13579",
        invitee: "HR / Alice"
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

  const saA = buildDemoSafetyAgreement(
    openid,
    role,
    baseTs - 1000 * 60 * 3 + 1000,
    "approved"
  );

  db.safety_agreements.unshift(saA);

  const entryBlocks = genDemoEntryBlocks(role);
  const evApproved = buildDemoEvent({
    openid,
    role,
    status: "entry_approved",
    basicFormId: bfA._id,
    safetyAgreementId: saA._id,
    form: formApproved,
    ts: baseTs - 1000 * 60 * 2,
    reviewer,
    summary: formApproved.visitPurpose || formApproved.cargoInfo,
    entryBlocks
  });

  db.events.unshift(evApproved);

  pushEventRecord(
    db,
    evApproved._id,
    evApproved.created_at,
    reviewer,
    "approve",
    "APPROVE: entry_pending -> entry_approved (seed)"
  );

  let exitFormId = "";

  if (role === "logistics") {
    const exitForm = genDemoExitFormBySchema(role);

    validateExitForm(role, exitForm);

    const xf = {
      _id: genId("xf"),
      created_at: baseTs - 1000 * 60,
      updated_at: baseTs - 1000 * 60,
      openid,
      role,
      eventId: "",
      form: exitForm
    };

    db.exit_forms.unshift(xf);
    exitFormId = xf._id;
  }

  const evExitPending = buildDemoEvent({
    openid,
    role,
    status: "exit_pending",
    basicFormId: bfA._id,
    safetyAgreementId: saA._id,
    form: formApproved,
    ts: baseTs - 1000 * 60,
    summary: "Exit submitted (demo)",
    entryBlocks
  });

  if (exitFormId) {
    evExitPending.exitFormId = exitFormId;

    const xf = db.exit_forms.find((x) => x._id === exitFormId);

    if (xf) xf.eventId = evExitPending._id;
  }

  db.events.unshift(evExitPending);

  pushEventRecord(
    db,
    evExitPending._id,
    evExitPending.created_at,
    openid,
    "exit_submit",
    "EXIT_SUBMIT: entry_approved -> exit_pending (seed)"
  );
}

function ensureDemoEvents(db) {
  db.__seed = db.__seed || {};

  db.basic_forms = db.basic_forms || [];
  db.safety_agreements = db.safety_agreements || [];
  db.events = db.events || [];
  db.exit_forms = db.exit_forms || [];
  db.dev_user_openids = db.dev_user_openids || [];
  db.event_records = db.event_records || [];

  Object.values(DEMO_USERS).forEach((oid) => {
    if (!db.dev_user_openids.includes(oid)) {
      db.dev_user_openids.unshift(oid);
    }
  });

  db.dev_user_openids = db.dev_user_openids.slice(0, DB_CAP.dev_user_openids);

  const baseTs = now();

  if (!db.__seed.demo_events_v1) {
    seedPendingDemoEvents(db, baseTs);
    db.__seed.demo_events_v1 = true;
    db.event_records = db.event_records.slice(0, DB_CAP.event_records);
  }

  if (!db.__seed.demo_events_v2) {
    seedApprovedAndExitPending(db, "logistics", DEMO_USERS.logistics, baseTs);
    seedApprovedAndExitPending(db, "supplier", DEMO_USERS.supplier, baseTs);
    seedApprovedAndExitPending(db, "visitor", DEMO_USERS.visitor, baseTs);

    db.__seed.demo_events_v2 = true;
    db.event_records = db.event_records.slice(0, DB_CAP.event_records);
  }

  if (!db.__seed.demo_events_v3) {
    seedExpiredPendingDemoEvent(db, baseTs);

    db.__seed.demo_events_v3 = true;
    db.event_records = db.event_records.slice(0, DB_CAP.event_records);
  }

  db.basic_forms = db.basic_forms.slice(0, DB_CAP.basic_forms);
  db.safety_agreements = db.safety_agreements.slice(0, DB_CAP.safety_agreements);
  db.exit_forms = db.exit_forms.slice(0, DB_CAP.exit_forms);
  db.events = db.events.slice(0, DB_CAP.events);
}

function runSeed(db) {
  db.__seed = db.__seed || {};
  db.__seed.seed_admins_once = db.__seed.seed_admins_once || false;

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

    ensureSeedAdmin(db, {
      openid: "fake-senior-admin",
      role: ROLE.SENIOR,
      scopes: [
        "logistics",
        "supplier",
        "visitor",
        "admin_manage",
        "template_manage",
        "event_audit"
      ],
      status: "active",
      created_by: "fake-super-admin"
    });

    ensureSeedAdmin(db, {
      openid: "fake-admin-logistics",
      role: ROLE.ADMIN,
      scopes: [
        "logistics",
        "event_audit"
      ],
      status: "active",
      created_by: "fake-super-admin"
    });

    db.__seed.seed_admins_once = true;
  }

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
    ensureProfile(db, {
      openid: oid,
      wechatId: `wx_${oid}`
    });
  });

  ensureDemoEvents(db);
  ensureDemoEntryGuides(db);
}

module.exports = {
  runSeed
};