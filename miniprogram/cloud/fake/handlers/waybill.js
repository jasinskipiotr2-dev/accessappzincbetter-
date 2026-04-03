// miniprogram/cloud/fake/handlers/waybill.js
//
// FAKE waybill generator (schema-driven, NO pdf-lib/template).
// - Generates a minimal PDF via raw PDF syntax (Helvetica).
// - Uses exit_form schema for fields + ordering.
// - Layout: fixed (no overlap).
// - Align REAL output fields as much as possible.

const { getExitSchema } = require("../exit_form_schema");
const { findMe } = require("../db");
const { now, safeStr, normalizeText } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const {
  ensureDir,
  fileExists,
  buildUserDataPath
} = require("./_filekit");

function getStore(db) {
  return db;
}

// -------------------------
// Waybill helpers
// -------------------------
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function getFreshTempFileURL(_ctx, _fileID) {
  return "";
}

function buildGeneratedWaybillCloudPath(eventId) {
  const id = safeStr(eventId);
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `fake/waybills/${yyyy}-${mm}-${dd}/waybill_${id}.pdf`;
}

async function isAdminAllowed(db, requesterOpenid, eventRole) {
  const oid = String(requesterOpenid || "");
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
// Waybill (schema-driven + raw PDF)
// -------------------------

function getLogisticsExitSchema() {
  const schema = getExitSchema("logistics");
  if (!schema) throw new Error("Exit schema not found for logistics");
  return schema;
}

function groupKey(key) {
  const k = String(key || "");
  if (k === "trackingNumber") return "tracking";
  if (k.startsWith("sender")) return "sender";
  if (k.startsWith("receiver")) return "receiver";
  if (
    k === "shippingMethod" ||
    k === "eta" ||
    k === "shippingFee" ||
    k === "hsCode" ||
    k === "specialMarks"
  ) return "shipping";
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

    if (Array.isArray(raw)) return;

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

function pdfEscape(s) {
  const x = normalizeText(String(s == null ? "" : s));
  return x
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n");
}

function estimateWidth(text, fontSize) {
  const s = String(text || "");
  return s.length * fontSize * 0.52;
}

function wrapText(text, maxWidth, fontSize) {
  const raw = normalizeText(String(text == null ? "" : text));
  const parts = raw.replace(/\r/g, "").split("\n");

  const lines = [];
  parts.forEach((para) => {
    const p = String(para || "");
    if (!p.trim()) {
      lines.push("");
      return;
    }

    const hasSpaces = p.includes(" ");
    if (hasSpaces) {
      const words = p.split(/\s+/).filter(Boolean);
      let cur = "";
      for (const w of words) {
        const next = cur ? `${cur} ${w}` : w;
        if (estimateWidth(next, fontSize) <= maxWidth) {
          cur = next;
        } else {
          if (cur) lines.push(cur);
          if (estimateWidth(w, fontSize) > maxWidth) {
            let buf = "";
            for (const ch of w) {
              const n2 = buf + ch;
              if (estimateWidth(n2, fontSize) <= maxWidth) buf = n2;
              else {
                if (buf) lines.push(buf);
                buf = ch;
              }
            }
            cur = buf;
          } else {
            cur = w;
          }
        }
      }
      if (cur) lines.push(cur);
    } else {
      let buf = "";
      for (const ch of Array.from(p)) {
        const n2 = buf + ch;
        if (estimateWidth(n2, fontSize) <= maxWidth) buf = n2;
        else {
          if (buf) lines.push(buf);
          buf = ch;
        }
      }
      if (buf) lines.push(buf);
    }
  });

  return lines;
}

function buildWaybillPdfBuffer({ eventId, ev, exitForm }) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 40;
  const CONTENT_W = PAGE_W - M * 2;

  const FONT_TITLE = 18;
  const FONT_H2 = 12;
  const FONT_BODY = 10;
  const LINE_GAP = 4;

  const TITLE_GAP_BELOW = 8;
  const BOX_PAD_TOP = 12;
  const BOX_PAD_BOTTOM = 10;
  const BOX_PAD_LEFT = 10;
  const SECTION_GAP_AFTER = 14;

  const schema = getLogisticsExitSchema();
  const { groups, attachments } = buildSectionsFromSchema(schema, exitForm);

  const streams = [];
  let pageStream = "";
  let y = PAGE_H - M;

  const drawText = (x, yTop, size, text) => {
    const t = pdfEscape(text || "");
    pageStream += `BT /F1 ${Number(size).toFixed(2)} Tf ${x.toFixed(2)} ${yTop.toFixed(2)} Td (${t}) Tj ET\n`;
  };

  const setLineWidth = (w) => {
    pageStream += `${Number(w || 1).toFixed(2)} w\n`;
  };

  const drawLine = (x1, y1, x2, y2, width) => {
    setLineWidth(width || 1);
    pageStream += `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S\n`;
  };

  const drawRect = (x, yTop, w, h, width) => {
    const yBottom = yTop - h;
    setLineWidth(width || 1);
    pageStream += `${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S\n`;
  };

  const newPage = () => {
    if (pageStream) streams.push(pageStream);
    pageStream = "";
    y = PAGE_H - M;

    drawText(M, y, FONT_BODY, `Waybill (FAKE)    Event: ${eventId}    Generated: ${new Date().toISOString()}`);
    y -= FONT_BODY + 8;
    drawLine(M, y, PAGE_W - M, y, 1);
    y -= 14;
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage();
  };

  const measureKVHeight = (pairs, labelW, valueW, font, rowGap) => {
    let h = BOX_PAD_TOP;
    pairs.forEach(([_, value]) => {
      const v = safeStr(value) || "-";
      const lines = wrapText(v, valueW, font);
      const rowH = lines.length * (font + LINE_GAP) + rowGap;
      h += rowH;
    });
    h += BOX_PAD_BOTTOM;
    return h;
  };

  const renderKVInBox = (pairs, boxTopY, labelW, valueW, font, rowGap) => {
    let cy = boxTopY - BOX_PAD_TOP;
    pairs.forEach(([label, value]) => {
      const v = safeStr(value) || "-";
      const lines = wrapText(v, valueW, font);

      drawText(M + BOX_PAD_LEFT, cy, font, String(label || ""));
      let vy = cy;
      lines.forEach((ln) => {
        drawText(M + BOX_PAD_LEFT + labelW, vy, font, ln);
        vy -= font + LINE_GAP;
      });

      const rowH = lines.length * (font + LINE_GAP) + rowGap;
      cy -= rowH;
    });
  };

  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 160;
    const valueW = CONTENT_W - BOX_PAD_LEFT * 2 - labelW;
    const font = FONT_BODY;
    const rowGap = 6;

    const boxH = measureKVHeight(pairs, labelW, valueW, font, rowGap);
    const need = FONT_H2 + TITLE_GAP_BELOW + boxH + SECTION_GAP_AFTER;
    ensureSpace(need);

    drawText(M, y, FONT_H2, title);
    y -= FONT_H2 + TITLE_GAP_BELOW;

    const boxTopY = y;
    drawRect(M, boxTopY, CONTENT_W, boxH, 0.9);
    renderKVInBox(pairs, boxTopY, labelW, valueW, font, rowGap);

    y = boxTopY - boxH - SECTION_GAP_AFTER;
  };

  newPage();

  ensureSpace(60);
  drawText(M, y, FONT_TITLE, "WAYBILL");
  y -= FONT_TITLE + 6;
  drawText(M, y, FONT_BODY, "Development-only document (FAKE). Generated from exit_form data.");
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
  drawLine(M, y, PAGE_W - M, y, 0.8);
  y -= 18;
  drawText(M, y, FONT_BODY, "Sender signature: ____________________________");
  y -= 18;
  drawText(M, y, FONT_BODY, "Receiver signature: __________________________");

  if (pageStream) streams.push(pageStream);

  const pageObjs = [];
  const contentObjs = [];
  const startObj = 3;

  streams.forEach((stream, idx) => {
    const contentObj = startObj + idx * 2;
    const pageObj = startObj + idx * 2 + 1;
    contentObjs.push({
      id: contentObj,
      body: `<< /Length ${stream.length} >>\nstream\n${stream}endstream`
    });
    pageObjs.push({
      id: pageObj,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 1 0 R >> >> /Contents ${contentObj} 0 R >>`
    });
  });

  const objects = [];
  objects.push({
    id: 1,
    body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  });
  objects.push({
    id: 2,
    body: `<< /Type /Pages /Kids [${pageObjs.map((x) => `${x.id} 0 R`).join(" ")}] /Count ${pageObjs.length} >>`
  });
  contentObjs.forEach((x) => objects.push(x));
  pageObjs.forEach((x) => objects.push(x));
  objects.push({
    id: startObj + streams.length * 2,
    body: "<< /Type /Catalog /Pages 2 0 R >>"
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj) => {
    offsets[obj.id] = pdf.length;
    pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
  });

  const xrefPos = pdf.length;
  const maxId = objects[objects.length - 1].id;

  pdf += `xref\n0 ${maxId + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= maxId; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");
    pdf += `${off} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxId + 1} /Root ${maxId} 0 R >>\n`;
  pdf += `startxref\n${xrefPos}\n%%EOF\n`;

  return new Uint8Array(Array.from(pdf).map((ch) => ch.charCodeAt(0) & 0xff));
}

async function waybillGenerate(ctx) {
  const { db, requesterOpenid, data, setDb } = ctx || {};
  const store = getStore(db);
  const payload = data || {};

  const eventId = safeStr(payload.eventId || payload.id);
  assert(eventId, "Missing eventId");

  const ev = (store.events || []).find((x) => String(x._id) === String(eventId)) || null;
  if (!ev) throw new Error("Event not found");

  const roleFromPayload = safeStr(payload.role);
  if (roleFromPayload && roleFromPayload !== String(ev.role || "")) {
    throw new Error("Role mismatch");
  }

  if (String(ev.role || "") !== "logistics") {
    throw new Error("Waybill is only available for logistics");
  }

  const isOwner = String(ev.openid || "") === String(requesterOpenid || "");
  const adminOk = await isAdminAllowed(store, requesterOpenid, ev.role);
  if (!isOwner && !adminOk) throw new Error("Permission denied");

  if (String(ev.status || "") !== "exit_approved") {
    return { ok: true, ready: false, reason: "NOT_APPROVED_YET" };
  }

  const existing = ev.waybill || {};
  const existingLocal = safeStr(existing.localFilePath);
  if (existingLocal && fileExists(existingLocal)) {
    return {
      ok: true,
      ready: true,
      fileID: existing.fileID || "",
      tempFileURL: existing.tempFileURL || "",
      cloudPath: existing.cloudPath || "",
      localFilePath: existingLocal,
      generated_at: existing.generated_at || existing.generatedAt || 0
    };
  }

  const exitForm = ev.exitFormId
    ? (store.exit_forms || []).find((x) => String(x._id) === String(ev.exitFormId))
    : null;
  if (!exitForm) throw new Error("Exit form not found");

  const bytesU8 = buildWaybillPdfBuffer({ eventId, ev, exitForm });

  const dir = buildUserDataPath("waybills");
  ensureDir(dir);

  const stamp = now();
  const fileID = `FAKE_LOCAL_WAYBILL_${eventId}_${stamp}`;
  const cloudPath = buildGeneratedWaybillCloudPath(eventId);
  const localFilePath = `${dir}/waybill_${eventId}_${stamp}.pdf`;

  const ab = bytesU8.buffer.slice(bytesU8.byteOffset, bytesU8.byteOffset + bytesU8.byteLength);

  const fsm = wx.getFileSystemManager();
  await new Promise((resolve, reject) => {
    fsm.writeFile({
      filePath: localFilePath,
      data: ab,
      encoding: "binary",
      success: resolve,
      fail: reject
    });
  });

  const waybill = {
    fileID,
    tempFileURL: "",
    cloudPath,
    localFilePath,
    generated_at: stamp
  };

  const idx = (store.events || []).findIndex((x) => String(x._id) === String(eventId));
  if (idx >= 0) {
    store.events[idx] = {
      ...store.events[idx],
      waybill,
      updated_at: now()
    };
  }

  setDb(store);

  return { ok: true, ready: true, ...waybill };
}

module.exports = {
  waybillGenerate
};