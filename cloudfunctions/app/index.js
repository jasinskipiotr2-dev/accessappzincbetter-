// cloudfunctions/app/index.js
const cloud = require("wx-server-sdk");
const { PDFDocument, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const fs = require("fs");
const path = require("path");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

const ALLOWED_ROLES = ["logistics", "supplier", "visitor"];

const CJK_FONT_REL = "fonts/MicrosoftYaHei-Regular.ttf"; // 你實際放的路徑
const CJK_FONT_ABS = path.join(__dirname, CJK_FONT_REL);

let CJK_FONT_BYTES = null; // ✅ warm cache

function getCjkFontBytes() {
  if (CJK_FONT_BYTES) return CJK_FONT_BYTES;
  if (!fs.existsSync(CJK_FONT_ABS)) {
    throw new Error(`CJK font not found: ${CJK_FONT_REL}`);
  }
  CJK_FONT_BYTES = fs.readFileSync(CJK_FONT_ABS);
  return CJK_FONT_BYTES;
}

function now() {
  return Date.now();
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map((s) => String(s).trim()).filter(Boolean);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function requireRole(role) {
  assert(ALLOWED_ROLES.includes(role), "Invalid role");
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

  const name = String(f.name || "").trim();
  const plate = String(f.plateNumberFull || f.plateNumber || f.plate || "").trim();
  return { name, plate };
}

// -------------------------
// Admin auth helpers
// -------------------------
async function findMe(openid) {
  const res = await db
    .collection("admin_users")
    .where({ openid, status: "active" })
    .limit(1)
    .get();
  return (res.data && res.data[0]) || null;
}

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  if (requesterRole === ROLE.SENIOR) return targetRole === ROLE.ADMIN;
  return false;
}

function requireAdmin(me) {
  if (!me) throw new Error("Permission denied");
  return me;
}

function requireAdminManage(me) {
  const scopes = me.scopes || [];
  if (!scopes.includes("admin_manage")) throw new Error("Permission denied");
}

async function safeGetOneById(collection, id) {
  try {
    const r = await db.collection(collection).doc(id).get();
    return r.data || null;
  } catch (e) {
    // collection not exist / doc not exist -> null
    return null;
  }
}

async function safeCountEventsBy(filter) {
  try {
    const r = await db.collection("events").where(filter).count();
    return (r && r.total) || 0;
  } catch (e) {
    return 0;
  }
}

// -------------------------
// Waybill helpers
// -------------------------
async function getFreshTempFileURL(fileID) {
  const id = String(fileID || "").trim();
  if (!id) return "";

  try {
    // 有些环境支持 maxAge（秒）。如果你的环境不支持，删掉这一行也没问题。
    const tmp = await cloud.getTempFileURL({
      fileList: [id],
      // maxAge: 60 * 60 * 24, // 24h（可选）
    });

    const url =
      tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
        ? tmp.fileList[0].tempFileURL
        : "";

    return String(url || "").trim();
  } catch (e) {
    console.warn("[getFreshTempFileURL] failed:", id, e);
    return "";
  }
}

// -------------------------
// Waybill (REAL): schema-driven + raw PDF (NO AcroForm/template)
// -------------------------

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

// ✅ Real 端先內建 logistics schema（跟 miniprogram/pages/exit_form/schema.js 對齊）
// 之後你要「真正同步」也很簡單：把這段抽成 shared 檔，兩邊都 require 同一份。
function getLogisticsExitSchema() {
  return {
    fields: [
      { key: "trackingNumber", type: "text", required: true },

      { key: "senderName", type: "text", required: true },
      { key: "senderPhone", type: "text", required: true },
      { key: "senderAddress", type: "textarea", required: true },

      { key: "receiverName", type: "text", required: true },
      { key: "receiverPhone", type: "text", required: true },
      { key: "receiverAddress", type: "textarea", required: true },

      { key: "cargoDesc", type: "textarea", required: true },
      { key: "cargoQty", type: "text", required: false },
      { key: "cargoWeight", type: "text", required: false },
      { key: "cargoValue", type: "text", required: false },

      { key: "shippingMethod", type: "text", required: true },
      { key: "eta", type: "text", required: false },
      { key: "shippingFee", type: "text", required: false },

      { key: "hsCode", type: "text", required: false },
      { key: "specialMarks", type: "textarea", required: false }
    ],
    attachments: [{ key: "attachments", required: true }]
  };
}

function groupKey(key) {
  const k = String(key || "");
  if (k === "trackingNumber") return "tracking";
  if (k.startsWith("sender")) return "sender";
  if (k.startsWith("receiver")) return "receiver";
  if (k === "shippingMethod" || k === "eta" || k === "shippingFee" || k === "hsCode" || k === "specialMarks")
    return "shipping";
  if (k.startsWith("cargo")) return "cargo";
  return "other";
}

function prettyLabelFromKey(key) {
  const k = String(key || "");
  const s = k.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function buildSectionsFromSchema(schema, exitForm) {
  const form = (exitForm && exitForm.form) || {};
  const fields = Array.isArray(schema.fields) ? schema.fields : [];

  const groups = { tracking: [], shipping: [], sender: [], receiver: [], cargo: [], other: [] };

  fields.forEach((f) => {
    if (!f || !f.key) return;
    const key = String(f.key);
    const g = groupKey(key);
    const raw = form[key];

    if (Array.isArray(raw)) return; // attachments handled separately

    groups[g].push({
      key,
      label: prettyLabelFromKey(key),
      value: raw == null ? "" : String(raw)
    });
  });

  const attDefs = Array.isArray(schema.attachments) ? schema.attachments : [];
  const attKey = attDefs[0] && attDefs[0].key ? String(attDefs[0].key) : "attachments";
  const attachments = Array.isArray(form[attKey]) ? form[attKey] : [];

  return { groups, attachments };
}

function wrapTextByFont(text, maxWidth, font, fontSize) {
  const raw = String(text == null ? "" : normalizeText(text)).replace(/\r/g, "");
  const paras = raw.split("\n");

  const lines = [];
  for (const para of paras) {
    const p = String(para || "");
    if (!p.trim()) {
      lines.push("");
      continue;
    }

    // 以「字」為單位比較穩（中英混排也 OK）
    let cur = "";
    for (const ch of Array.from(p)) {
      const next = cur + ch;
      const w = font.widthOfTextAtSize(next, fontSize);
      if (w <= maxWidth) cur = next;
      else {
        if (cur) lines.push(cur);
        cur = ch;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

function normalizeText(s) {
  return String(s ?? "")
    .normalize("NFKC")                    // ✅ 全形英數 -> 半形
    .replace(/[\u200B-\u200F\uFEFF]/g, "")// 零寬字元
    .replace(/[\u0000-\u001F]/g, "")      // 控制字元
}

async function buildWaybillPdfBufferPdfLib({ eventId, ev, exitForm }) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 40;
  const CONTENT_W = PAGE_W - M * 2;

  const FONT_TITLE = 18;
  const FONT_H2 = 12;
  const FONT_BODY = 10;

  const LINE = 1;
  const LINE_GAP = 4;

  const TITLE_GAP_BELOW = 8;
  const BOX_PAD_TOP = 12;
  const BOX_PAD_BOTTOM = 10;
  const BOX_PAD_LEFT = 10;
  const SECTION_GAP_AFTER = 14;

  // schema（你前面那套）
  const schema = getLogisticsExitSchema();
  const { groups, attachments } = buildSectionsFromSchema(schema, exitForm);

  // create doc + embed font
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = getCjkFontBytes();
  const cjkFont = await pdfDoc.embedFont(fontBytes, { subset: true });

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const drawText = (x, yTop, size, text) => {
    page.drawText(String(text == null ? "" : normalizeText(text)), {
      x,
      y: yTop - size,
      size,
      font: cjkFont
    });
  };

  const drawLine = (x1, y1, x2, y2) => {
    page.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: LINE,
      color: rgb(0, 0, 0)
    });
  };

  const drawRect = (x, yTop, w, h) => {
    page.drawRectangle({
      x,
      y: yTop - h,
      width: w,
      height: h,
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.9
    });
  };

  const newPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - M;

    drawText(M, y, FONT_BODY, `Waybill (REAL)    Event: ${eventId}    Generated: ${new Date().toISOString()}`);
    y -= (FONT_BODY + 8);
    drawLine(M, y, PAGE_W - M, y);
    y -= 14;
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage();
  };

  const measureKVHeight = (pairs, labelW, valueW, fontSize, rowGap) => {
    let h = BOX_PAD_TOP;
    for (const [_, value] of pairs) {
      const v = safeStr(value) || "-";
      const lines = wrapTextByFont(v, valueW, cjkFont, fontSize);
      const rowH = lines.length * (fontSize + LINE_GAP) + rowGap;
      h += rowH;
    }
    h += BOX_PAD_BOTTOM;
    return h;
  };

  const renderKVInBox = (pairs, boxTopY, labelW, valueW, fontSize, rowGap) => {
    let cy = boxTopY - BOX_PAD_TOP;

    for (const [label, value] of pairs) {
      const v = safeStr(value) || "-";
      const lines = wrapTextByFont(v, valueW, cjkFont, fontSize);

      // label
      drawText(M + BOX_PAD_LEFT, cy, fontSize, String(label || ""));

      // value lines
      let vy = cy;
      for (const ln of lines) {
        drawText(M + BOX_PAD_LEFT + labelW, vy, fontSize, ln);
        vy -= (fontSize + LINE_GAP);
      }

      const rowH = lines.length * (fontSize + LINE_GAP) + rowGap;
      cy -= rowH;
    }
  };

  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 160;
    const valueW = CONTENT_W - (BOX_PAD_LEFT * 2) - labelW;
    const rowGap = 6;

    const boxH = measureKVHeight(pairs, labelW, valueW, FONT_BODY, rowGap);
    const need = FONT_H2 + TITLE_GAP_BELOW + boxH + SECTION_GAP_AFTER;
    ensureSpace(need);

    drawText(M, y, FONT_H2, title);
    y -= (FONT_H2 + TITLE_GAP_BELOW);

    const boxTopY = y;
    drawRect(M, boxTopY, CONTENT_W, boxH);

    renderKVInBox(pairs, boxTopY, labelW, valueW, FONT_BODY, rowGap);

    y = boxTopY - boxH - SECTION_GAP_AFTER;
  };

  // header
  ensureSpace(60);
  drawText(M, y, FONT_TITLE, "WAYBILL");
  y -= (FONT_TITLE + 6);
  drawText(M, y, FONT_BODY, "Document generated from exit_form data. (No template / no AcroForm)");
  y -= 16;

  ensureSpace(18);
  drawText(M, y, FONT_BODY, `Role: ${safeStr(ev.role)}    Plate: ${safeStr(ev.plateNumber) || "-"}    Status: ${safeStr(ev.status)}`);
  y -= 18;

  // sections
  const trackingPairs = (groups.tracking || []).map((x) => [x.label, x.value]);
  const shippingPairs = (groups.shipping || []).map((x) => [x.label, x.value]);
  const senderPairs = (groups.sender || []).map((x) => [x.label, x.value]);
  const receiverPairs = (groups.receiver || []).map((x) => [x.label, x.value]);
  const cargoPairs = (groups.cargo || []).map((x) => [x.label, x.value]);
  const otherPairs = (groups.other || []).map((x) => [x.label, x.value]);

  if (trackingPairs.length) drawBoxedBlock("Tracking", trackingPairs);
  if (shippingPairs.length) drawBoxedBlock("Shipping", shippingPairs);
  if (senderPairs.length) drawBoxedBlock("Sender", senderPairs);
  if (receiverPairs.length) drawBoxedBlock("Receiver", receiverPairs);
  if (cargoPairs.length) drawBoxedBlock("Cargo", cargoPairs);
  if (otherPairs.length) drawBoxedBlock("Other", otherPairs);

  const attachmentNames = (attachments || [])
    .map((a) => safeStr(a && a.name))
    .filter(Boolean)
    .slice(0, 20);

  const attPairs = attachmentNames.length
    ? attachmentNames.map((n, i) => [`#${i + 1}`, n])
    : [["-", "-"]];

  drawBoxedBlock("Attachments", attPairs);

  ensureSpace(70);
  drawLine(M, y, PAGE_W - M, y);
  y -= 18;
  drawText(M, y, FONT_BODY, "Sender signature: ____________________________");
  y -= 18;
  drawText(M, y, FONT_BODY, "Receiver signature: __________________________");

  const bytes = await pdfDoc.save({ useObjectStreams: true});
  return Buffer.from(bytes);
}

function normalizeManagedRoles(roles) {
  if (!Array.isArray(roles)) return [];
  const set = new Set();
  const out = [];
  roles.forEach((r) => {
    const v = String(r || "").trim();
    if (!v) return;
    if (!ALLOWED_ROLES.includes(v)) return;
    if (set.has(v)) return;
    set.add(v);
    out.push(v);
  });
  return out;
}

function managedRolesFromScopes(scopes) {
  const set = new Set(normalizeScopes(scopes));
  return ALLOWED_ROLES.filter((r) => set.has(r));
}

function uniq(list) {
  const set = new Set();
  const out = [];
  (list || []).forEach((x) => {
    const v = String(x || "").trim();
    if (!v) return;
    if (set.has(v)) return;
    set.add(v);
    out.push(v);
  });
  return out;
}

// -------------------------
// user_profiles helpers (REAL)
// -------------------------
function normalizeWechatId(v) {
  return String(v || "").trim();
}

async function getProfileByOpenid(openid) {
  const oid = String(openid || "").trim();
  if (!oid) return null;
  try {
    const r = await db.collection("user_profiles").where({ openid: oid }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (e) {
    return null;
  }
}

async function getProfileByWechatId(wechatId) {
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  try {
    const r = await db.collection("user_profiles").where({ wechatId: w }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (e) {
    return null;
  }
}

async function ensureProfile({ openid, wechatId }) {
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  const t = now();
  const defaultWechatId = wid || `wx_${oid}`;

  const existing = await getProfileByOpenid(oid);
  if (!existing) {
    try {
      await db.collection("user_profiles").add({
        data: {
          openid: oid,
          wechatId: defaultWechatId,
          created_at: t,
          updated_at: t
        }
      });
    } catch (e) {}
    return { openid: oid, wechatId: defaultWechatId };
  }

  if (wid && String(existing.wechatId || "").trim() !== wid) {
    try {
      await db.collection("user_profiles").doc(existing._id).update({
        data: { wechatId: wid, updated_at: t }
      });
    } catch (e) {}
    return { ...existing, wechatId: wid };
  }

  return existing;
}

// -------------------------
// upsertAdmin (REAL) - keep scopes + managed_roles consistent
// -------------------------
async function upsertAdmin(record) {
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
    created_by: record.created_by || "system",
    updated_at: now()
  };

  // find existing
  const q = await db.collection("admin_users").where({ openid }).limit(1).get();
  const exists = (q.data && q.data[0]) || null;

  if (exists) {
    await db.collection("admin_users").doc(exists._id).update({
      data: {
        ...fixed,
        created_at: exists.created_at || fixed.created_at,
        created_by: exists.created_by || fixed.created_by
      }
    });
  } else {
    await db.collection("admin_users").add({ data: fixed });
  }
}

// -------------------------
// Allowed roles for admin (REAL) - align FAKE
// -------------------------
function getAllowedRolesForAdmin(me) {
  // SUPER/SENIOR: full access
  if (me.role === ROLE.SUPER || me.role === ROLE.SENIOR) return ALLOWED_ROLES.slice();

  // ADMIN: prefer managed_roles
  const mr = normalizeManagedRoles(me.managed_roles);
  if (mr.length > 0) return mr;

  // fallback: derive from scopes
  const fromScopes = managedRolesFromScopes(me.scopes || []);
  if (fromScopes.length === 0) throw new Error("Permission denied");
  return fromScopes;
}

function genInviteCode() {
  const a = Math.random().toString(36).slice(2, 8);
  const b = Math.random().toString(36).slice(2, 8);
  return (a + b).toUpperCase();
}
function normalizeCode(code) {
  return String(code || "").trim().toUpperCase();
}

function isSubsetRoles(childRoles, parentScopes) {
  const parent = new Set(managedRolesFromScopes(parentScopes));
  for (const r of childRoles || []) {
    if (!parent.has(String(r))) return false;
  }
  return true;
}

function canManageRoleForInvite(me, target_role) {
  if (target_role === ROLE.SUPER) return false;
  return canManageRole(me.role, target_role);
}

// ✅ 只允許 inviter 具有 admin_manage 才能下放 admin_manage（與 fake 一致）
async function inviterCanGrantAdminManage(inviterOpenid) {
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;
  try {
    const r = await db.collection("admin_users").where({ openid: oid, status: "active" }).limit(1).get();
    const inviter = (r.data && r.data[0]) || null;
    if (!inviter) return false;
    return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
  } catch (e) {
    return false;
  }
}

function toSet(arr) {
  return new Set((arr || []).map((x) => String(x)));
}
function hasOverlap(a, b) {
  const A = toSet(a);
  for (const x of (b || [])) if (A.has(String(x))) return true;
  return false;
}

// roles = managed_roles 優先；若空才從 scopes 推回來（相容舊資料）
function readManagedRoles(adminUser) {
  const mr = normalizeManagedRoles(adminUser && adminUser.managed_roles);
  if (mr.length > 0) return mr;
  return managedRolesFromScopes((adminUser && adminUser.scopes) || []);
}

function splitScopes(scopes) {
  const norm = normalizeScopes(scopes);
  const roleScopes = norm.filter((s) => ALLOWED_ROLES.includes(String(s)));
  const funcScopes = norm.filter((s) => !ALLOWED_ROLES.includes(String(s)));
  return { funcScopes, roleScopes };
}

function rankRole(r) {
  return r === ROLE.SUPER ? 0 : r === ROLE.SENIOR ? 1 : 2;
}


exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  const action = String(event?.name || "").trim();
  const data = event?.data || {};

  try {
    switch (action) {
      // -------------------------
      // Auth
      // -------------------------
      case "authLogin": {
        try {
          // ensure profile exists (wechatId simulation)
          const defaultWechatId = `wx_${openid}`;
          await ensureProfile({ openid, wechatId: defaultWechatId });
          const profile = await getProfileByOpenid(openid);
          const wechatId = profile ? (profile.wechatId || defaultWechatId) : defaultWechatId;
      
          const me = await findMe(openid);
      
          if (me) {
            const scopes = Array.isArray(me.scopes) ? me.scopes : [];
            const managed_roles =
              normalizeManagedRoles(me.managed_roles).length > 0
                ? normalizeManagedRoles(me.managed_roles)
                : managedRolesFromScopes(scopes);
      
            // pendingInvite：fake 目前其實沒有有效 to_openid 綁定，所以這裡先固定 false
            return {
              openid,
              wechatId,
              isAdmin: true,
              role: me.role,
              scopes,
              managed_roles,
              pendingInvite: false
            };
          }
      
          return {
            openid,
            wechatId,
            isAdmin: false,
            role: ROLE.USER,
            scopes: [],
            managed_roles: [],
            pendingInvite: false
          };
        } catch (e) {
          const msg = String((e && (e.errMsg || e.message)) || "");
          console.error("[authLogin] error:", e);
      
          if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
            // collection missing -> treat as fresh env
            return { openid, isAdmin: false, role: ROLE.USER, scopes: [], managed_roles: [], pendingInvite: false };
          }
          throw e;
        }
      }

      // -------------------------
      // Basic Form
      // -------------------------
      case "basicSubmit": {
        const role = String(data.role || "").trim();
        requireRole(role);

        const form = data.form || {};
        assert(typeof form === "object", "Invalid form");

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          form
        };

        const r = await db.collection("basic_forms").add({ data: record });
        return { ok: true, id: r._id };
      }

      case "basicGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("basic_forms", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Basic form not found");
        return { ok: true, basicForm: doc };
      }

      // -------------------------
      // Safety Rules Content (configs)
      // -------------------------
      case "safetyGetContent": {
        const lang = String(data.lang || "").trim() || "eng";
        const cfg = await safeGetOneById("safety_rules", "default");
        const text = cfg ? String(cfg[lang] || "").trim() : "";
        return { ok: true, text };
      }

      // -------------------------
      // Safety Agreement
      // -------------------------
      case "safetySubmit": {
        const role = String(data.role || "").trim();
        requireRole(role);

        // ✅ 相容 fake 的 localTempPath，也支援未來的 cloud fileID
        const signatureLocalPath = String(data.signatureLocalPath || "").trim();
        const signatureFileId = String(data.signatureFileId || "").trim();

        assert(signatureLocalPath || signatureFileId, "Missing signature");

        const signature = signatureFileId
          ? { type: "cloudFileID", value: signatureFileId }
          : { type: "localTempPath", value: signatureLocalPath };

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          agree: true,
          rulesText: String(data.rulesText || ""),
          signature
        };

        const r = await db.collection("safety_agreements").add({ data: record });
        return { ok: true, id: r._id };
      }

      case "safetyGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("safety_agreements", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Safety agreement not found");
        return { ok: true, safetyAgreement: doc };
      }

      // -------------------------
      // Events (client history)
      // -------------------------
      case "eventCreate": {
        const role = String(data.role || "").trim();
        const basicFormId = String(data.basicFormId || "").trim();
        const safetyAgreementId = String(data.safetyAgreementId || "").trim();
        requireRole(role);
        assert(basicFormId && safetyAgreementId, "Missing basicFormId or safetyAgreementId");

        const bf = await safeGetOneById("basic_forms", basicFormId);
        if (!bf || bf.openid !== openid || bf.role !== role) throw new Error("Basic form not found");

        const sa = await safeGetOneById("safety_agreements", safetyAgreementId);
        if (!sa) throw new Error("Safety agreement id does not exist");
        if (sa.openid !== openid) throw new Error("Safety agreement openid mismatch");
        if (sa.role !== role) throw new Error(`Safety agreement role mismatch: expected ${role}, got ${sa.role}`);

        const np = deriveNamePlate(role, bf.form || {});
        const summary =
          bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
            ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
            : "";

        const ev = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          status: "entry_pending",
          basicFormId,
          safetyAgreementId,
          personName: np.name,
          plateNumber: np.plate,
          summary
        };

        const r = await db.collection("events").add({ data: ev });

        await db.collection("event_records").add({
          data: {
            event_id: r._id,
            ts: ev.created_at,
            created_at: ev.created_at,
            actor: openid,
            action: "create",
            msg: "Created / submitted"
          }
        });

        return { ok: true, id: r._id };
      }

      case "eventsList": {
        const role = String(data.role || "").trim();
        requireRole(role);

        const res = await db
          .collection("events")
          .where({ openid, role })
          .orderBy("created_at", "desc")
          .limit(200)
          .get();

        return { ok: true, events: res.data || [] };
      }

      case "eventGet": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");
      
        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
      
        // ✅ Compatibility patch (same spirit as fake):
        // If approved timestamps are missing, infer from updated_at / created_at.
        // This keeps UI meaningful for old events created before you added these fields.
        const st = String(ev.status || "");
        const hasEntry = !!(ev.entryApprovedAt || ev.entry_approved_at);
        const hasExit = !!(ev.exitApprovedAt || ev.exit_approved_at);
      
        let patch = null;
      
        // Entry-approved-ish states: entry_approved / exit_pending / exit_approved / exit_rejected
        if (
          (st === "entry_approved" || st === "exit_pending" || st === "exit_approved" || st === "exit_rejected") &&
          !hasEntry
        ) {
          patch = patch || {};
          patch.entryApprovedAt = Number(ev.updated_at || ev.created_at || now());
        }
      
        // Exit approved
        if (st === "exit_approved" && !hasExit) {
          patch = patch || {};
          patch.exitApprovedAt = Number(ev.updated_at || now());
        }
      
        // Optional: persist back so next time you don't need fallback.
        if (patch) {
          try {
            await db.collection("events").doc(eventId).update({
              data: { ...patch, updated_at: now() }
            });
            // keep returned object consistent with what we wrote
            Object.assign(ev, patch, { updated_at: now() });
          } catch (e) {
            // If update fails, still return patched fields in response (best effort)
            Object.assign(ev, patch);
          }
        }
      
        return { ok: true, event: ev };
      }

      case "eventCancel": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
          throw new Error("This event cannot be cancelled");
        }

        await db.collection("events").doc(eventId).update({
          data: { status: "cancelled", updated_at: now() }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "cancel",
            msg: `CANCEL: ${st} -> cancelled`
          }
        });

        return { ok: true };
      }

      // -------------------------
      // Exit form (logistics only)
      // -------------------------
      case "exitFormSubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const form = data.form || {};
        requireRole(role);
        assert(eventId, "Missing eventId");
        if (role !== "logistics") throw new Error("Exit form not required for this role");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "entry_approved" || st === "exit_rejected")) {
          throw new Error("Exit form cannot be edited in current status");
        }

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          eventId,
          form
        };

        const r = await db.collection("exit_forms").add({ data: record });

        await db.collection("events").doc(eventId).update({
          data: { exitFormId: r._id, updated_at: now() }
        });

        return { ok: true, id: r._id };
      }

      case "exitFormGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("exit_forms", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Exit form not found");
        return { ok: true, exitForm: doc };
      }

      case "eventExitSubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const exitFormId = String(data.exitFormId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        if (String(ev.status || "") !== "entry_approved") throw new Error("Exit submit not allowed");

        if (role === "logistics") {
          assert(exitFormId, "Missing exitFormId");
          const xf = await safeGetOneById("exit_forms", exitFormId);
          if (!xf || xf.openid !== openid || xf.role !== role) throw new Error("Exit form not found");
          await db.collection("events").doc(eventId).update({
            data: { exitFormId, status: "exit_pending", updated_at: now() }
          });
        } else {
          await db.collection("events").doc(eventId).update({
            data: { status: "exit_pending", updated_at: now() }
          });
        }

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_submit",
            msg: "EXIT_SUBMIT: entry_approved -> exit_pending"
          }
        });

        return { ok: true, status: "exit_pending" };
      }

      case "eventExitResubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const exitFormId = String(data.exitFormId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        if (String(ev.status || "") !== "exit_rejected") throw new Error("Exit resubmit not allowed");

        if (role === "logistics") {
          assert(exitFormId, "Missing exitFormId");
          const xf = await safeGetOneById("exit_forms", exitFormId);
          if (!xf || xf.openid !== openid || xf.role !== role) throw new Error("Exit form not found");
          await db.collection("events").doc(eventId).update({
            data: { exitFormId, status: "exit_pending", updated_at: now() }
          });
        } else {
          await db.collection("events").doc(eventId).update({
            data: { status: "exit_pending", updated_at: now() }
          });
        }

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_resubmit",
            msg: "EXIT_RESUBMIT: exit_rejected -> exit_pending"
          }
        });

        return { ok: true, status: "exit_pending" };
      }

      case "eventExitCancel": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "exit_pending" || st === "exit_rejected")) throw new Error("Exit cancel not allowed");

        await db.collection("events").doc(eventId).update({
          data: { status: "entry_approved", updated_at: now() }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_cancel",
            msg: `EXIT_CANCEL: ${st} -> entry_approved`
          }
        });

        return { ok: true, status: "entry_approved" };
      }

      // -------------------------
      // Admin: events list/detail/review  (✅ 對齊 fake)
      // -------------------------
      case "adminEventsList": {
        const me = requireAdmin(await findMe(openid));

        const payload = data || {};
        const tab = String(payload.tab || payload.statusGroup || "pending");
        const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
        const cursor = Math.max(0, Number(payload.cursor || 0));

        const startTime = payload.startTime ? Number(payload.startTime) : null;
        const endTime = payload.endTime ? Number(payload.endTime) : null;

        const allowedRoles = getAllowedRolesForAdmin(me);

        const TAB_STATUS = {
          pending: ["entry_pending", "exit_pending", "submitted"],
          approved: ["entry_approved", "exit_approved"],
          rejected: ["entry_rejected", "exit_rejected"],
          cancelled: ["cancelled"]
        };
        const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

        // ⚠️ 云数据库 where 不支持 in(list) 的通用写法，这里用取回后 filter（limit + 分页用 cursor 做）
        // 若你未来数据量大，再做“按 status 分多次查询再 merge”的优化。
        let res = await db
          .collection("events")
          .orderBy("created_at", "desc")
          .limit(500)
          .get();

        let list = (res.data || [])
          .filter((ev) => allowedRoles.includes(ev.role))
          .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

        if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
        if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

        // 已经 desc 了，但为安全再 sort
        list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

        const slice = list.slice(cursor, cursor + limit);

        const events = slice.map((ev) => ev);

        const nextCursor = cursor + events.length;
        return {
          ok: true,
          events,
          nextCursor,
          hasMore: nextCursor < list.length
        };
      }

      case "adminEventGetDetail": {
        const me = requireAdmin(await findMe(openid));
        const id = String((data && data.id) || "").trim();
        if (!id) throw new Error("Missing id");

        const allowedRoles = getAllowedRolesForAdmin(me);

        const ev = await safeGetOneById("events", id);
        if (!ev) return { ok: true, event: null };

        if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

        const basicForm = ev.basicFormId ? await safeGetOneById("basic_forms", ev.basicFormId) : null;
        const safetyAgreement = ev.safetyAgreementId ? await safeGetOneById("safety_agreements", ev.safetyAgreementId) : null;
        const exitForm = ev.exitFormId ? await safeGetOneById("exit_forms", ev.exitFormId) : null;

        const adminMeta = {
          reviewedBy: ev.reviewed_by || "",
          reviewNote: ev.review_note || "",
          violationCount: Number(ev.violation_count || 0),
          hasRecord: !!ev.has_record
        };

        const totalByUser = await safeCountEventsBy({ openid: ev.openid });
        const totalByPlate = ev.plateNumber
          ? await safeCountEventsBy({ plateNumber: ev.plateNumber })
          : 0;

        // rejectedCount（简化：取回近 500 笔同 user 再统计）
        let rejectedCount = 0;
        try {
          const r = await db
            .collection("events")
            .where({ openid: ev.openid })
            .limit(500)
            .get();
          const arr = r.data || [];
          rejectedCount = arr.filter((x) => String(x.status || "").includes("rejected")).length;
        } catch (e) {
          rejectedCount = 0;
        }

        // audit trail
        let auditTrail = [];
        try {
          const tr = await db.collection("event_records").where({ event_id: id }).limit(200).get();
          const raw = tr.data || [];
          if (raw.length > 0) {
            auditTrail = raw
              .map((r) => ({
                ts: r.ts || r.created_at || now(),
                msg: r.msg || r.action || "Updated"
              }))
              .sort((a, b) => (a.ts || 0) - (b.ts || 0));
          }
        } catch (e) {
          auditTrail = [];
        }

        if (auditTrail.length === 0) {
          auditTrail = [{
            ts: ev.created_at || now(),
            msg: "Created / submitted"
          }];
        }

        const history = {
          totalByUser,
          totalByPlate,
          rejectedCount,
          auditTrail
        };

        // ✅ NEW: admin exit note (for supplier/visitor mainly)
        const exitNote = String(ev.exitNote || "");

        return {
          ok: true,
          event: ev,
          basicForm,
          safetyAgreement,
          exitForm,
          exitNote,
          adminMeta,
          history
        };
      }

      case "adminEventReview": {
        const me = requireAdmin(await findMe(openid));
      
        const id = String((data && data.id) || "").trim();
        const act = String((data && data.action) || "").trim();
        const noteInput = String((data && data.note) || "").trim();
      
        if (!id) throw new Error("Missing id");
        if (!(act === "approve" || act === "reject")) throw new Error("Invalid action");
      
        const allowedRoles = getAllowedRolesForAdmin(me);
      
        const ev = await safeGetOneById("events", id);
        if (!ev) throw new Error("Event not found");
        if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");
      
        const st = String(ev.status || "entry_pending");
        if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
          throw new Error("This event cannot be reviewed");
        }
      
        const isExit = (st === "exit_pending");
        const role = String(ev.role || "");
        const isSupplierOrVisitor = (role === "supplier" || role === "visitor");
      
        // ✅ ONLY require note when approving EXIT for supplier/visitor
        if (isExit && act === "approve" && isSupplierOrVisitor) {
          if (!noteInput) throw new Error("Exit note is required before approving this exit request");
        }
      
        const nextStatus =
          act === "approve"
            ? (isExit ? "exit_approved" : "entry_approved")
            : (isExit ? "exit_rejected" : "entry_rejected");
      
        const tnow = now();
      
        // Build update payload
        const updateData = {
          status: nextStatus,
          updated_at: tnow,
          reviewed_by: openid
        };
      
        // ✅ save exit note only in exit flow AND when provided
        let writeNoteRecord = false;
        if (isExit && noteInput) {
          updateData.exitNote = noteInput;
          if (String(ev.exitNote || "") !== noteInput) writeNoteRecord = true;
        }
      
        // ✅ IMPORTANT: write approved timestamps on approve
        // - approve entry => entryApprovedAt
        // - approve exit  => exitApprovedAt
        // Also: if approving exit but entryApprovedAt missing (old data), fill it too.
        if (act === "approve") {
          if (!isExit) {
            if (!ev.entryApprovedAt && !ev.entry_approved_at) {
              updateData.entryApprovedAt = tnow;
            }
          } else {
            if (!ev.exitApprovedAt && !ev.exit_approved_at) {
              updateData.exitApprovedAt = tnow;
            }
            if (!ev.entryApprovedAt && !ev.entry_approved_at) {
              updateData.entryApprovedAt = Number(ev.updated_at || ev.created_at || tnow);
            }
          }
        }
      
        await db.collection("events").doc(id).update({ data: updateData });
      
        // ✅ optional record for note updates
        if (isExit && writeNoteRecord) {
          await db.collection("event_records").add({
            data: {
              event_id: id,
              ts: tnow,
              created_at: tnow,
              actor: openid,
              action: "admin_exit_note",
              msg: "ADMIN_EXIT_NOTE: updated"
            }
          });
        }
      
        // review record
        await db.collection("event_records").add({
          data: {
            event_id: id,
            ts: tnow,
            created_at: tnow,
            actor: openid,
            action: act,
            msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
          }
        });
      
        return { ok: true, status: nextStatus };
      }

      // -------------------------
      // Admin management (你原本)
      // -------------------------
      case "adminListUsers": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        let res = await db.collection("admin_users").limit(200).get();
        let users = res.data || [];

        if (me.role === ROLE.SENIOR) {
          users = users.filter((u) => u.role === ROLE.ADMIN || u.openid === me.openid);
        }
        return { users };
      }

      case "adminCreateUser": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const newUser = (data && data.newUser) || {};
        const targetOpenid = String(newUser.openid || "").trim();
        const targetRole = String(newUser.role || ROLE.ADMIN).trim();
        const targetScopes = normalizeScopes(newUser.scopes);

        assert(targetOpenid, "Missing newUser.openid");
        if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
        if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");

        const exists = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        if (exists.data && exists.data.length) throw new Error("Admin already exists");

        await db.collection("admin_users").add({
          data: {
            openid: targetOpenid,
            role: targetRole,
            scopes: targetScopes,
            status: "active",
            created_at: now(),
            created_by: me.openid
          }
        });

        return { ok: true };
      }

      case "adminDeleteUser": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        assert(targetOpenid, "Missing openid");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).remove();
        return { ok: true };
      }

      case "adminSetStatus": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        const targetStatus = String(data.status || "").trim();
        assert(targetOpenid, "Missing openid");
        if (!(targetStatus === "active" || targetStatus === "disabled")) throw new Error("Invalid status");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).update({
          data: { status: targetStatus }
        });
        return { ok: true };
      }

      case "adminUpdateScopes": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        assert(targetOpenid, "Missing openid");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).update({
          data: { scopes: normalizeScopes(data.scopes) }
        });
        return { ok: true };
      }
      
      // -------------------------
      // Waybill: generate PDF
      // -------------------------
      case "waybillGenerate": {
        const eventId = String((data && (data.eventId || data.id)) || "").trim();
        if (!eventId) throw new Error("Missing eventId");
      
        const ev = await safeGetOneById("events", eventId);
        if (!ev) throw new Error("Event not found");
      
        // allow: owner OR admin who can manage this role
        let isAllowed = false;
        if (String(ev.openid || "") === String(openid || "")) {
          isAllowed = true;
        } else {
          const me = await findMe(openid);
          if (me) {
            const allowedRoles = getAllowedRolesForAdmin(me);
            if (allowedRoles.includes(ev.role)) isAllowed = true;
          }
        }
        if (!isAllowed) throw new Error("Permission denied");
      
        // only generate when exit approved
        const st = String(ev.status || "");
        if (st !== "exit_approved") {
          return { ok: true, ready: false, reason: "NOT_APPROVED_YET" };
        }
      
        // only for logistics
        if (String(ev.role || "") !== "logistics") {
          throw new Error("Waybill is only available for logistics");
        }
      
        // ✅ FAST PATH: already generated -> reuse (avoid regen spam + timeout)
        // ✅ BUT: tempFileURL is short-lived, so ALWAYS refresh it (never directly return cachedUrl)
        {
          const wb = ev.waybill || {};
          const existingFileID = String(wb.fileID || "").trim();
      
          if (existingFileID) {
            const cloudPath = String(wb.cloudPath || "").trim();
            const generated_at = Number(wb.generated_at || wb.generatedAt || 0) || 0;
      
            // Always refresh temp url
            const tempFileURL = await getFreshTempFileURL(existingFileID);
      
            // Best effort: sync back (temp url may change / expire)
            try {
              await db.collection("events").doc(eventId).update({
                data: {
                  updated_at: now(),
                  waybill: {
                    ...wb,
                    fileID: existingFileID,
                    cloudPath,
                    tempFileURL: tempFileURL || "", // ✅ only store fresh one
                    generated_at: generated_at || now()
                  }
                }
              });
            } catch (e) {
              console.warn("[waybillGenerate] update cached waybill failed:", eventId, e);
            }
      
            return {
              ok: true,
              ready: true,
              fileID: existingFileID,
              tempFileURL: tempFileURL || "", // ✅ may be empty if refresh failed
              cloudPath,
              generated_at: generated_at || 0
            };
          }
        }
      
        // load exit form
        const exitForm = ev.exitFormId ? await safeGetOneById("exit_forms", ev.exitFormId) : null;
        if (!exitForm) throw new Error("Exit form not found");
      
        // ✅ build raw PDF (no template / no AcroForm)
        const buf = await buildWaybillPdfBufferPdfLib({ eventId, ev, exitForm });
      
        // upload generated PDF
        const dir = "generated/waybill";
        const cloudPath = `${dir}/waybill_${eventId}_${now()}.pdf`;
      
        const up = await cloud.uploadFile({ cloudPath, fileContent: buf });
        const fileID = up.fileID;
      
        // Always fetch fresh temp url
        const tempFileURL = await getFreshTempFileURL(fileID);
      
        // ✅ sync to events.waybill
        await db.collection("events").doc(eventId).update({
          data: {
            updated_at: now(),
            waybill: { fileID, cloudPath, tempFileURL: tempFileURL || "", generated_at: now() }
          }
        });
      
        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "waybill_generate",
            msg: "WAYBILL_GENERATE: raw PDF (no template / no AcroForm)"
          }
        });
      
        return { ok: true, ready: true, fileID, tempFileURL: tempFileURL || "", cloudPath };
      }

      case "eventResubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const basicFormId = String(data.basicFormId || "").trim();
        const safetyAgreementId = String(data.safetyAgreementId || "").trim();
      
        requireRole(role);
        assert(eventId, "Missing eventId");
        assert(basicFormId && safetyAgreementId, "Missing basicFormId or safetyAgreementId");
      
        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
      
        const st = String(ev.status || "");
        if (st !== "entry_rejected") {
          throw new Error("Resubmit is only allowed when entry is rejected");
        }
      
        const bf = await safeGetOneById("basic_forms", basicFormId);
        if (!bf || bf.openid !== openid || bf.role !== role) throw new Error("Basic form not found");
      
        const sa = await safeGetOneById("safety_agreements", safetyAgreementId);
        if (!sa || sa.openid !== openid || sa.role !== role) throw new Error("Safety agreement not found");
      
        const np = deriveNamePlate(role, bf.form || {});
        const summary =
          bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
            ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
            : (ev.summary || "");
      
        await db.collection("events").doc(eventId).update({
          data: {
            basicFormId,
            safetyAgreementId,
            personName: np.name,
            plateNumber: np.plate,
            summary,
            status: "entry_pending",
            updated_at: now()
          }
        });
      
        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "resubmit",
            msg: "RESUBMIT: entry_rejected -> entry_pending"
          }
        });
      
        return { ok: true };
      }

      case "adminInviteCreate": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);
      
        const payload = data || {};
        const target_role = String(payload.target_role || "").trim();
        const managed_roles_raw = Array.isArray(payload.managed_roles) ? payload.managed_roles.map(String) : [];
      
        if (!target_role) throw new Error("Missing target_role");
        if (!canManageRoleForInvite(me, target_role)) throw new Error("Permission denied");
      
        const managed_roles = normalizeManagedRoles(managed_roles_raw);
        if (managed_roles.length === 0) throw new Error("managed_roles is required");
      
        // 必須是我的 scopes 子集合（與 fake 一致）
        if (!isSubsetRoles(managed_roles, me.scopes || [])) {
          throw new Error("managed_roles must be a subset of your scopes");
        }
      
        // generate unique code (best effort)
        let invite_code = "";
        for (let i = 0; i < 5; i++) {
          const c = genInviteCode();
          const dup = await db
            .collection("admin_invites")
            .where({ invite_code: normalizeCode(c), status: "pending" })
            .limit(1)
            .get();
          if (!dup.data || dup.data.length === 0) {
            invite_code = normalizeCode(c);
            break;
          }
        }
        if (!invite_code) throw new Error("Failed to generate invite code");
      
        const t = now();
      
        await db.collection("admin_invites").add({
          data: {
            created_at: t,
            updated_at: t,
            from_openid: me.openid,
      
            invite_code,
            target_role,
            managed_roles,
      
            status: "pending",
            responded_at: 0,
      
            redeemed_by: "",
            redeemed_at: 0,
      
            expires_at: t + 24 * 60 * 60 * 1000
          }
        });
      
        const path = `/pages/admin_invite_accept/admin_invite_accept?ic=${invite_code}`;
        return { ok: true, invite_code, path };
      }
      
      case "inviteGetByCode": {
        const payload = data || {};
        const invite_code = normalizeCode(payload.invite_code);
        if (!invite_code) throw new Error("Missing invite_code");
      
        const q = await db.collection("admin_invites").where({ invite_code }).limit(1).get();
        const inv = (q.data && q.data[0]) || null;
        if (!inv) return { ok: true, found: false };
      
        const t = now();
        if (inv.expires_at && t > inv.expires_at) return { ok: true, found: false };
        if (inv.status !== "pending") return { ok: true, found: false };
      
        return {
          ok: true,
          found: true,
          invite: {
            from_openid: inv.from_openid,
            target_role: inv.target_role,
            managed_roles: Array.isArray(inv.managed_roles) ? inv.managed_roles : [],
            created_at: inv.created_at
          }
        };
      }
      
      case "inviteRedeemCode": {
        const payload = data || {};
        const invite_code = normalizeCode(payload.invite_code);
        const decision = String(payload.decision || "").trim(); // accept | reject
      
        if (!invite_code) throw new Error("Missing invite_code");
        if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");
      
        const q = await db.collection("admin_invites").where({ invite_code }).limit(1).get();
        const inv = (q.data && q.data[0]) || null;
        if (!inv) throw new Error("Invite not found");
        if (inv.status !== "pending") throw new Error("Invite already used");
        if (inv.expires_at && now() > inv.expires_at) throw new Error("Invite expired");
      
        const t = now();
      
        await db.collection("admin_invites").doc(inv._id).update({
          data: {
            updated_at: t,
            responded_at: t,
            redeemed_by: String(openid || ""),
            redeemed_at: t,
            status: decision === "accept" ? "accepted" : "rejected"
          }
        });
      
        if (decision === "accept") {
          const managed_roles = normalizeManagedRoles(inv.managed_roles || []);
          if (managed_roles.length === 0) throw new Error("Invite managed_roles invalid");
      
          const extraScopes = [];
          if (await inviterCanGrantAdminManage(inv.from_openid)) {
            extraScopes.push("admin_manage");
          }
      
          await upsertAdmin({
            openid,
            role: inv.target_role,
            managed_roles,                 // ✅ MUST
            scopes: ["event_audit", ...extraScopes],
            status: "active",
            created_by: inv.from_openid
          });
      
          await ensureProfile({ openid, wechatId: `wx_${openid}` });
        }
      
        return { ok: true, status: decision === "accept" ? "accepted" : "rejected" };
      }

      case "adminManageList": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);
      
        const myManaged = readManagedRoles(me);
      
        let res = await db.collection("admin_users").where({ status: "active" }).limit(200).get();
        let list = res.data || [];
      
        // Role-level visibility (same as fake)
        if (me.role === ROLE.SENIOR) {
          list = list.filter((u) => u.openid === me.openid || u.role === ROLE.ADMIN);
        } else if (me.role === ROLE.ADMIN) {
          // 你 fake 註解說可更嚴格；這裡保持「可見重疊 managed roles」的設計
        }
      
        // Managed-roles overlap visibility for non-super
        if (me.role !== ROLE.SUPER) {
          list = list.filter((u) => {
            if (u.openid === me.openid) return true;
            const targetManaged = readManagedRoles(u);
            return hasOverlap(targetManaged, myManaged);
          });
        }
      
        // attach wechatId + managed_roles
        const admins = [];
        for (const u of list) {
          const p = await getProfileByOpenid(u.openid);
          const wechatId = p ? (p.wechatId || "") : "";
          admins.push({ ...u, wechatId, managed_roles: readManagedRoles(u) });
        }
      
        admins.sort((a, b) => {
          const ra = rankRole(a.role), rb = rankRole(b.role);
          if (ra !== rb) return ra - rb;
          return String(a.wechatId || a.openid).localeCompare(String(b.wechatId || b.openid));
        });
      
        return { ok: true, admins, myManaged };
      }
      
      case "adminManageUpdate": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);
      
        const payload = data || {};
        const targetOpenid = String(payload.openid || "").trim();
        const nextRole = String(payload.role || "").trim();
        const requestedManagedRoles = Array.isArray(payload.managed_roles) ? payload.managed_roles.map(String) : [];
      
        if (!targetOpenid) throw new Error("Missing openid");
      
        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
      
        // role constraints
        let patchedRole = target.role;
        if (nextRole) {
          if (nextRole === ROLE.SUPER) throw new Error("Invalid role");
          if (!canManageRole(me.role, nextRole)) throw new Error("Permission denied");
          patchedRole = nextRole;
        } else {
          if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
        }
      
        const myManaged = readManagedRoles(me);
        const editableSet = me.role === ROLE.SUPER ? new Set(ALLOWED_ROLES) : new Set(myManaged);
      
        // normalize requested roles
        const requested = normalizeManagedRoles(requestedManagedRoles);
      
        for (const r of requested) {
          if (!editableSet.has(String(r))) throw new Error(`Cannot modify role: ${r}`);
        }
      
        const targetManagedCurrent = readManagedRoles(target);
        const locked = targetManagedCurrent.filter((r) => !editableSet.has(String(r)));
        const nextManaged = Array.from(new Set([...locked, ...requested]));
      
        if (nextManaged.length === 0) throw new Error("Admin must manage at least one role");
      
        const { funcScopes } = splitScopes(target.scopes);
      
        const nextScopes = normalizeScopes([...funcScopes, ...nextManaged]);
      
        await db.collection("admin_users").doc(target._id).update({
          data: {
            role: patchedRole,
            managed_roles: nextManaged,
            scopes: nextScopes,
            updated_at: now()
          }
        });
      
        return { ok: true };
      }
      
      case "adminManageDelete": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);
      
        const targetOpenid = String((data && data.openid) || "").trim();
        if (!targetOpenid) throw new Error("Missing openid");
      
        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
      
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
      
        if (me.role !== ROLE.SUPER) {
          const myManaged = readManagedRoles(me);
          const targetManaged = readManagedRoles(target);
          if (!hasOverlap(targetManaged, myManaged)) throw new Error("Permission denied");
        }
      
        await db.collection("admin_users").doc(target._id).remove();
        return { ok: true };
      }
      
      case "adminSearchWechatId": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);
      
        const qid = String((data && data.wechatId) || "").trim();
        if (!qid) return { ok: true, found: false };
      
        const p = await getProfileByWechatId(qid);
        if (!p) return { ok: true, found: false };
      
        return { ok: true, found: true, profile: { openid: p.openid, wechatId: p.wechatId } };
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "Unknown error");
    console.error(`[app] action=${action} openid=${openid} error=`, e);
    throw new Error(msg);
  }
};
