// cloudfunctions/app/handlers/waybill.js
const { cloud } = require("../bootstrap");
const { db: cloudDb, findMe, safeGetOneById } = require("../db");
const { now } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const { safeStr, normalizeText } = require("./_filekit");

const { PDFDocument, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const fs = require("fs");
const path = require("path");

function getStore(db) {
  return db || cloudDb;
}

const FUNC_ROOT = process.cwd();
const CJK_FONT_REL = "fonts/MicrosoftYaHei-Regular.ttf"; // 你實際放的路徑
const CJK_FONT_ABS = path.join(FUNC_ROOT, CJK_FONT_REL);

let CJK_FONT_BYTES = null; // ✅ warm cache

function getCjkFontBytes() {
  if (CJK_FONT_BYTES) return CJK_FONT_BYTES;
  if (!fs.existsSync(CJK_FONT_ABS)) {
    throw new Error(`CJK font not found: ${CJK_FONT_REL}`);
  }
  CJK_FONT_BYTES = fs.readFileSync(CJK_FONT_ABS);
  return CJK_FONT_BYTES;
}

// -------------------------
// Waybill helpers
// -------------------------
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function getFreshTempFileURL(_ctx, fileID) {
  const id = safeStr(fileID);
  if (!id) return "";

  try {
    const tmp = await cloud.getTempFileURL({
      fileList: [id]
      // maxAge: 60 * 60 * 24,
    });

    const url =
      tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
        ? tmp.fileList[0].tempFileURL
        : "";

    return safeStr(url);
  } catch (e) {
    console.warn("[getFreshTempFileURL] failed:", id, e);
    return "";
  }
}

function buildGeneratedWaybillCloudPath(eventId) {
  const eid = safeStr(eventId || "NO_EVENT");
  const ts = now();
  return `generated/waybills/${eid}_${ts}.pdf`;
}

async function isAdminAllowed(db, openid, eventRole) {
  const oid = safeStr(openid);
  if (!oid) return false;

  try {
    const me = await findMe(db, oid);
    if (!me) return false;

    const allowedRoles = getAllowedRolesForAdmin(requireAdmin(me));
    if (Array.isArray(allowedRoles) && allowedRoles.includes(String(eventRole || ""))) {
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

// -------------------------
// Waybill (REAL): schema-driven + pdf-lib
// -------------------------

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
  if (k === "shippingMethod" || k === "eta" || k === "shippingFee" || k === "hsCode" || k === "specialMarks") {
    return "shipping";
  }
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

async function buildWaybillPdfBuffer({ eventId, ev, exitForm }) {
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

  const schema = getLogisticsExitSchema();
  const { groups, attachments } = buildSectionsFromSchema(schema, exitForm);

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
    y -= FONT_BODY + 8;
    drawLine(M, y, PAGE_W - M, y);
    y -= 14;
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage();
  };

  const measureKVHeight = (pairs, labelW, valueW, fontSize, rowGap) => {
    let h = BOX_PAD_TOP;
    for (const [, value] of pairs) {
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

      drawText(M + BOX_PAD_LEFT, cy, fontSize, String(label || ""));

      let vy = cy;
      for (const ln of lines) {
        drawText(M + BOX_PAD_LEFT + labelW, vy, fontSize, ln);
        vy -= fontSize + LINE_GAP;
      }

      const rowH = lines.length * (fontSize + LINE_GAP) + rowGap;
      cy -= rowH;
    }
  };

  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 160;
    const valueW = CONTENT_W - BOX_PAD_LEFT * 2 - labelW;
    const rowGap = 6;

    const boxH = measureKVHeight(pairs, labelW, valueW, FONT_BODY, rowGap);
    const need = FONT_H2 + TITLE_GAP_BELOW + boxH + SECTION_GAP_AFTER;
    ensureSpace(need);

    drawText(M, y, FONT_H2, title);
    y -= FONT_H2 + TITLE_GAP_BELOW;

    const boxTopY = y;
    drawRect(M, boxTopY, CONTENT_W, boxH);

    renderKVInBox(pairs, boxTopY, labelW, valueW, FONT_BODY, rowGap);

    y = boxTopY - boxH - SECTION_GAP_AFTER;
  };

  ensureSpace(60);
  drawText(M, y, FONT_TITLE, "WAYBILL");
  y -= FONT_TITLE + 6;
  drawText(M, y, FONT_BODY, "Document generated from exit_form data. (No template / no AcroForm)");
  y -= 16;

  ensureSpace(18);
  drawText(
    M,
    y,
    FONT_BODY,
    `Role: ${safeStr(ev.role)}    Plate: ${safeStr(ev.plateNumber) || "-"}    Status: ${safeStr(ev.status)}`
  );
  y -= 18;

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

  const attPairs = attachmentNames.length ? attachmentNames.map((n, i) => [`#${i + 1}`, n]) : [["-", "-"]];
  drawBoxedBlock("Attachments", attPairs);

  ensureSpace(70);
  drawLine(M, y, PAGE_W - M, y);
  y -= 18;
  drawText(M, y, FONT_BODY, "Sender signature: ____________________________");
  y -= 18;
  drawText(M, y, FONT_BODY, "Receiver signature: __________________________");

  const bytes = await pdfDoc.save({ useObjectStreams: true });
  return Buffer.from(bytes);
}

async function waybillGenerate(ctx) {
  const { db, requesterOpenid, data } = ctx || {};
  const store = getStore(db);
  const payload = data || {};

  const eventId = safeStr(payload.eventId || payload.id);
  assert(eventId, "Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);
  if (!ev) throw new Error("Event not found");

  const roleFromPayload = safeStr(payload.role);
  if (roleFromPayload && roleFromPayload !== String(ev.role || "")) {
    throw new Error("Role mismatch");
  }

  if (String(ev.role || "") !== "logistics") {
    throw new Error("Waybill is only available for logistics");
  }

  const isOwner = String(ev.openid || "") === String(requesterOpenid || "");
  const adminOk = await isAdminAllowed(db, requesterOpenid, ev.role);
  if (!isOwner && !adminOk) throw new Error("Permission denied");

  const st = String(ev.status || "");
  if (st !== "exit_approved") {
    return { ok: true, ready: false, reason: "NOT_APPROVED_YET" };
  }

  {
    const wb = ev.waybill || {};
    const existingFileID = String(wb.fileID || "").trim();

    if (existingFileID) {
      const cloudPath = String(wb.cloudPath || "").trim();
      const generated_at = Number(wb.generated_at || wb.generatedAt || 0) || 0;

      const tempFileURL = await getFreshTempFileURL(ctx, existingFileID);

      try {
        await store.collection("events").doc(eventId).update({
          data: {
            updated_at: now(),
            waybill: {
              ...wb,
              fileID: existingFileID,
              cloudPath,
              tempFileURL: tempFileURL || "",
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
        tempFileURL: tempFileURL || "",
        cloudPath,
        generated_at: generated_at || 0
      };
    }
  }

  const exitForm = ev.exitFormId ? await safeGetOneById(db, "exit_forms", ev.exitFormId) : null;
  if (!exitForm) throw new Error("Exit form not found");

  const buf = await buildWaybillPdfBuffer({ eventId, ev, exitForm });

  const cloudPath = buildGeneratedWaybillCloudPath(eventId);

  const up = await cloud.uploadFile({ cloudPath, fileContent: buf });
  const fileID = up.fileID;

  const tempFileURL = await getFreshTempFileURL(ctx, fileID);

  await store.collection("events").doc(eventId).update({
    data: {
      updated_at: now(),
      waybill: { fileID, cloudPath, tempFileURL: tempFileURL || "", generated_at: now() }
    }
  });

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts: now(),
      created_at: now(),
      actor: requesterOpenid,
      action: "waybill_generate",
      msg: "WAYBILL_GENERATE: raw PDF (no template / no AcroForm)"
    }
  });

  return { ok: true, ready: true, fileID, tempFileURL: tempFileURL || "", cloudPath };
}

module.exports = {
  waybillGenerate
};