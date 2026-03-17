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

  const idx = db.admin_users.findIndex((u) => u && u.openid === openid);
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
  if (k === "senderPhone") return "15123456789"; // ✅ 11 digits
  if (k === "senderAddress") return "Sender Address Demo\nNo.1, Demo Rd.";

  if (k === "receiverName") return "Receiver Demo";
  if (k === "receiverPhone") return "16123456789"; // ✅ 11 digits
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

function genDemoEntryGuideBlocks(role) {
  if (role === "logistics") {
    return [
      {
        _id: genId("egb"),
        type: "text",
        titleByLang: {
          eng: "Entry Instruction",
          chs: "入场说明",
          cht: "入廠說明"
        },
        contentsByLang: {
          eng: [
            "Please enter through the logistics gate.",
            "Show this approval page to the guard.",
            "Prepare the waybill in advance if needed."
          ],
          chs: [
            "请由物流入口进场。",
            "请向警卫出示本核准页面。",
            "如有货单，请提前准备好以便查验。"
          ],
          cht: [
            "請由物流入口進場。",
            "請向警衛出示本核准頁面。",
            "如有貨單，請提前準備好以便查驗。"
          ]
        }
      },
      {
        _id: genId("egb"),
        type: "images",
        titleByLang: {
          eng: "Route Map",
          chs: "路线图",
          cht: "路線圖"
        },
        items: [
          {
            _id: genId("egi"),
            url: "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map",
            name: "logistics-map.jpg",
            descByLang: {
              eng: "Logistics entry route",
              chs: "物流入场路线",
              cht: "物流入場路線"
            }
          }
        ]
      },
      {
        _id: genId("egb"),
        type: "files",
        titleByLang: {
          eng: "Documents",
          chs: "随附文件",
          cht: "隨附文件"
        },
        items: [
          {
            _id: genId("egf"),
            url: "https://example.com/demo/logistics-entry-sop.pdf",
            name: "Logistics Entry SOP.pdf",
            descByLang: {
              eng: "Please review before arrival",
              chs: "进场前请先阅读",
              cht: "進場前請先閱讀"
            }
          }
        ]
      }
    ];
  }

  if (role === "supplier") {
    return [
      {
        _id: genId("egb"),
        type: "text",
        titleByLang: {
          eng: "Entry Instruction",
          chs: "入场说明",
          cht: "入廠說明"
        },
        contentsByLang: {
          eng: [
            "Please enter through the supplier gate.",
            "Inform the guard of your host and company."
          ],
          chs: [
            "请由供应商入口进场。",
            "请向警卫说明来访单位及受访人。"
          ],
          cht: [
            "請由供應商入口進場。",
            "請向警衛說明來訪單位及受訪人。"
          ]
        }
      },
      {
        _id: genId("egb"),
        type: "images",
        titleByLang: {
          eng: "Location Guide",
          chs: "位置示意",
          cht: "位置示意"
        },
        items: [
          {
            _id: genId("egi"),
            url: "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide",
            name: "supplier-map.jpg",
            descByLang: {
              eng: "Supplier entrance guide",
              chs: "供应商入口示意",
              cht: "供應商入口示意"
            }
          }
        ]
      }
    ];
  }

  return [
    {
      _id: genId("egb"),
      type: "text",
      titleByLang: {
        eng: "Entry Instruction",
        chs: "入场说明",
        cht: "入廠說明"
      },
      contentsByLang: {
        eng: [
          "Please enter through the visitor gate.",
          "Show this approval page and complete check-in."
        ],
        chs: [
          "请由访客入口进场。",
          "请出示本核准页面并完成报到。"
        ],
        cht: [
          "請由訪客入口進場。",
          "請出示本核准頁面並完成報到。"
        ]
      }
    },
    {
      _id: genId("egb"),
      type: "files",
      titleByLang: {
        eng: "Documents",
        chs: "随附文件",
        cht: "隨附文件"
      },
      items: [
        {
          _id: genId("egf"),
          url: "https://example.com/demo/visitor-guide.pdf",
          name: "Visitor Guide.pdf",
          descByLang: {
            eng: "Visitor entry guide",
            chs: "访客入场指引",
            cht: "訪客入場指引"
          }
        }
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
      defaultLang: "cht",
      blocks: genDemoEntryGuideBlocks(role)
    });
  });

  db.__seed.demo_entry_guides_v1 = true;
}

/**
 * ✅ demo entry blocks（給 entry_info 顯示用）
 * 未來 admin 編輯頁也可沿用同樣結構：
 * - text   : title + contents[]
 * - images : title + items[]
 * - files  : title + items[]
 */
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

/**
 * ✅ 一次性 demo seed：建立 demo events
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

  // v1: entry_pending
  if (!db.__seed.demo_events_v1) {
    // 1) logistics
    const logisticsForm = {
      name: "Demo User L",
      phone: "13123456789", // ✅ 11 digits
      logCompany: "Demo Logistics Co.",
      cargoInfo: "Demo cargo: cartons x 20",

      // ✅ schema now requires single plate field
      plate: "京A12345",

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
      phone: "13876543210", // ✅ 11 digits
      companyName: "Demo Supplier Inc.",
      visitPurpose: "Deliver components to warehouse",

      // ✅ schema requires plate (type=plate)
      plate: "沪B67890",

      // ✅ schema requires invitee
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

    const npSup = deriveNamePlate("supplier", supplierForm);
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
      phone: "13900111222", // ✅ 11 digits
      companyName: "Demo Visitor Co.", // ✅ schema requires companyName
      invitee: "HR / Alice",
      visitPurpose: "Interview / meeting",

      // ✅ schema requires plate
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

    const npVis = deriveNamePlate("visitor", visitorForm);
    const evVis = {
      _id: genId("ev"),
      created_at: baseTs - 1000 * 60 * 4,
      updated_at: baseTs - 1000 * 60 * 4,
      openid: DEMO_USERS.visitor,
      role: "visitor",
      status: "entry_pending",
      basicFormId: bfVis._id,
      safetyAgreementId: saVis._id,
      personName: npVis.name,
      plateNumber: npVis.plate,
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
              phone: "14123456789", // ✅ 11 digits
              logCompany: "Demo Logistics Co.",
              cargoInfo: "Approved cargo: pallets x 5",
              plate: "沪B67890",
              loadType: "load",
              vehicleWeight: "3.5T",
              cargoWeight: "1.2T",
              waybill: [{ name: "approved-waybill.jpg", type: "image", url: "demo://approved-waybill.jpg" }]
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
      const entryBlocks = genDemoEntryBlocks(role);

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
        reviewed_by: reviewer,

        // ✅ 給 entry_info 的可編輯進場說明範例
        entry_blocks: entryBlocks,

        // ✅ 保留舊欄位，讓舊頁面或 fallback 仍可運作
        entry_gate: role === "logistics" ? "Gate A / Logistics Lane" : role === "supplier" ? "Gate B / Supplier Entry" : "Gate C / Visitor Entry",
        entry_note: role === "logistics"
          ? "Show approval page to the guard and proceed to the assigned loading dock."
          : role === "supplier"
          ? "Check in at supplier reception and wait for your host."
          : "Check in at visitor reception and wait for the invited contact.",
        entry_map_url:
          role === "logistics"
            ? "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map"
            : role === "supplier"
            ? "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide"
            : "https://dummyimage.com/1200x720/fff3e0/e65100&text=Visitor+Route+Map"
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
        summary: "Exit submitted (demo)",

        // ✅ exit_pending 也沿用同一份進場資訊，方便頁面測試
        entry_blocks: entryBlocks,

        // ✅ 保留舊欄位，讓舊頁面或 fallback 仍可運作
        entry_gate: role === "logistics" ? "Gate A / Logistics Lane" : role === "supplier" ? "Gate B / Supplier Entry" : "Gate C / Visitor Entry",
        entry_note: role === "logistics"
          ? "Show approval page to the guard and proceed to the assigned loading dock."
          : role === "supplier"
          ? "Check in at supplier reception and wait for your host."
          : "Check in at visitor reception and wait for the invited contact.",
        entry_map_url:
          role === "logistics"
            ? "https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map"
            : role === "supplier"
            ? "https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide"
            : "https://dummyimage.com/1200x720/fff3e0/e65100&text=Visitor+Route+Map"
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
  db.entry_guides = db.entry_guides || [];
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

  ensureDemoEvents(db);
  ensureDemoEntryGuides(db);

  dbSet(db);

  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }
}
