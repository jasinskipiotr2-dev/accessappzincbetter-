// cloudfunctions/app/handlers/waybill.js
const { cloud } = require("../bootstrap");
const { db: cloudDb, findMe, safeGetOneById } = require("../db");
const { now, safeStr, normalizeText } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const { getExitSchema } = require("../exit_form_schema");
const { getWaybillSchema } = require("../waybill_schema");

const { PDFDocument, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const fs = require("fs");
const path = require("path");

const FUNC_ROOT = process.cwd();
const CJK_FONT_REL = "fonts/MicrosoftYaHei-Regular.ttf";
const CJK_FONT_ABS = path.join(FUNC_ROOT, CJK_FONT_REL);

let CJK_FONT_BYTES = null;

function getStore(db) {
  return db || cloudDb;
}

function getCjkFontBytes() {
  if (CJK_FONT_BYTES) return CJK_FONT_BYTES;

  if (!fs.existsSync(CJK_FONT_ABS)) {
    throw new Error(`CJK font not found: ${CJK_FONT_REL}`);
  }

  CJK_FONT_BYTES = fs.readFileSync(CJK_FONT_ABS);

  return CJK_FONT_BYTES;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtDateTime(ts) {
  const d = new Date(Number(ts || Date.now()));

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

async function getFreshTempFileURL(_ctx, fileID) {
  const id = safeStr(fileID);

  if (!id) return "";

  try {
    const tmp = await cloud.getTempFileURL({
      fileList: [id]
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

    return Array.isArray(allowedRoles) && allowedRoles.includes(String(eventRole || ""));
  } catch (_) {
    return false;
  }
}

function pickFormValue(form, key) {
  const k = safeStr(key);

  if (!k) return "";

  const v = form ? form[k] : "";

  if (Array.isArray(v)) return "";

  return v == null ? "" : String(v);
}

function buildSectionsFromWaybillSchema(exitSchema, waybillSchema, exitForm) {
  const form = (exitForm && exitForm.form) || {};
  const exitFields = Array.isArray(exitSchema && exitSchema.fields) ? exitSchema.fields : [];
  const fieldSet = new Set(exitFields.map((f) => safeStr(f && f.key)).filter(Boolean));

  const labels = (waybillSchema && waybillSchema.labels) || {};
  const sections = Array.isArray(waybillSchema && waybillSchema.sections) ? waybillSchema.sections : [];

  const groups = {};

  sections.forEach((sec) => {
    const secKey = safeStr(sec && sec.key);

    if (!secKey) return;

    const fields = Array.isArray(sec.fields) ? sec.fields : [];

    groups[secKey] = fields
      .filter((key) => fieldSet.has(String(key)))
      .map((key) => ({
        key: String(key),
        label: labels[key] || String(key),
        value: pickFormValue(form, key)
      }));
  });

  const attDefs = Array.isArray(exitSchema && exitSchema.attachments) ? exitSchema.attachments : [];
  const attKey = attDefs[0] && attDefs[0].key ? String(attDefs[0].key) : "attachments";
  const attachments = Array.isArray(form[attKey]) ? form[attKey] : [];

  return {
    groups,
    attachments
  };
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

      if (w <= maxWidth) {
        cur = next;
      } else {
        if (cur) lines.push(cur);

        cur = ch;
      }
    }

    if (cur) lines.push(cur);
  }

  return lines;
}

async function writeWaybillRecord(store, eventId, actor) {
  const t = now();

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts: t,
      created_at: t,
      actor,
      action: "waybill_generate",
      msg: "WAYBILL_GENERATE: generated PDF from exit form"
    }
  });
}

async function updateWaybillOnEvent(store, eventId, waybill) {
  const t = now();

  await store.collection("events").doc(eventId).update({
    data: {
      updated_at: t,
      waybill: {
        ...waybill,
        generated_at: Number(waybill.generated_at || waybill.generatedAt || 0) || t
      }
    }
  });
}

async function buildWaybillPdfBuffer({ eventId, ev, exitForm }) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 40;
  const CONTENT_W = PAGE_W - M * 2;

  const FONT_TITLE = 20;
  const FONT_SUBTITLE = 10;
  const FONT_H2 = 12;
  const FONT_BODY = 10;
  const FONT_SMALL = 8;

  const LINE = 1;
  const LINE_GAP = 4;

  const TITLE_GAP_BELOW = 8;
  const BOX_PAD_TOP = 12;
  const BOX_PAD_BOTTOM = 10;
  const BOX_PAD_LEFT = 10;
  const SECTION_GAP_AFTER = 14;

  const exitSchema = getExitSchema("logistics");

  if (!exitSchema) throw new Error("Exit schema not found");

  const waybillSchema = getWaybillSchema();
  const { groups, attachments } = buildSectionsFromWaybillSchema(exitSchema, waybillSchema, exitForm);

  const pdfDoc = await PDFDocument.create();

  pdfDoc.registerFontkit(fontkit);

  const fontBytes = getCjkFontBytes();
  const cjkFont = await pdfDoc.embedFont(fontBytes, { subset: true });

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const drawText = (x, yTop, size, text, options) => {
    const opt = options || {};

    page.drawText(String(text == null ? "" : normalizeText(text)), {
      x,
      y: yTop - size,
      size,
      font: cjkFont,
      color: opt.color || rgb(0, 0, 0)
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

  const drawHeader = (isFirstPage) => {
    if (isFirstPage) return;

    const meta = waybillSchema.metaLabels || {};

    drawText(
      M,
      y,
      FONT_SMALL,
      `${waybillSchema.title || "出厂货物单"}    ${meta.eventId || "事件编号"}：${eventId}    ${meta.generatedAt || "生成时间"}：${fmtDateTime(Date.now())}`
    );

    y -= FONT_SMALL + 8;
    drawLine(M, y, PAGE_W - M, y);
    y -= 14;
  };

  const newPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - M;
    drawHeader(false);
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage();
  };

  const measureKVHeight = (pairs, labelW, valueW, fontSize, rowGap) => {
    let h = BOX_PAD_TOP;

    for (const [, value] of pairs) {
      const v = safeStr(value) || "-";
      const lines = wrapTextByFont(v, valueW, cjkFont, fontSize);
      const rowH = Math.max(1, lines.length) * (fontSize + LINE_GAP) + rowGap;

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
      const safeLines = lines.length ? lines : ["-"];

      drawText(M + BOX_PAD_LEFT, cy, fontSize, String(label || ""));

      let vy = cy;

      for (const ln of safeLines) {
        drawText(M + BOX_PAD_LEFT + labelW, vy, fontSize, ln);
        vy -= fontSize + LINE_GAP;
      }

      const rowH = safeLines.length * (fontSize + LINE_GAP) + rowGap;

      cy -= rowH;
    }
  };

  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 120;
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

  ensureSpace(80);
  drawText(M, y, FONT_TITLE, waybillSchema.title || "出厂货物单");
  y -= FONT_TITLE + 6;

  if (waybillSchema.subtitle) {
    drawText(M, y, FONT_SUBTITLE, waybillSchema.subtitle);
    y -= FONT_SUBTITLE + 8;
  }

  const meta = waybillSchema.metaLabels || {};
  const metaLines = [
    `${meta.eventId || "事件编号"}：${eventId}`,
    `${meta.role || "身份"}：${safeStr(ev.role) || "-"}`,
    `${meta.plate || "车牌"}：${safeStr(ev.plateNumber) || "-"}`,
    `${meta.status || "状态"}：${safeStr(ev.status) || "-"}`,
    `${meta.generatedAt || "生成时间"}：${fmtDateTime(Date.now())}`
  ];

  metaLines.forEach((ln) => {
    drawText(M, y, FONT_BODY, ln);
    y -= FONT_BODY + 5;
  });

  y -= 4;
  drawLine(M, y, PAGE_W - M, y);
  y -= 16;

  (waybillSchema.sections || []).forEach((sec) => {
    const key = safeStr(sec && sec.key);

    if (!key) return;

    const pairs = (groups[key] || []).map((x) => [x.label, x.value]);

    if (pairs.length) drawBoxedBlock(sec.title || key, pairs);
  });

  const attachmentNames = (attachments || [])
    .map((a) => safeStr(a && (a.name || a.fileName || a.title)))
    .filter(Boolean)
    .slice(0, 20);

  const attPairs = attachmentNames.length
    ? attachmentNames.map((n, i) => [`#${i + 1}`, n])
    : [["-", waybillSchema.attachmentFallback || "无"]];

  drawBoxedBlock(waybillSchema.attachmentsTitle || "附件清单", attPairs);

  ensureSpace(86);
  drawLine(M, y, PAGE_W - M, y);
  y -= 18;

  drawText(M, y, FONT_BODY, waybillSchema.senderSignature || "发货方签名：____________________________");
  y -= 20;

  drawText(M, y, FONT_BODY, waybillSchema.receiverSignature || "收货方签名：____________________________");
  y -= 24;

  if (waybillSchema.footerNote) {
    drawText(M, y, FONT_SMALL, waybillSchema.footerNote, {
      color: rgb(0.35, 0.35, 0.35)
    });
  }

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
    return {
      ok: true,
      ready: false,
      reason: "NOT_APPROVED_YET"
    };
  }

  const wb = ev.waybill || {};
  const existingFileID = safeStr(wb.fileID);

  if (existingFileID) {
    const cloudPath = safeStr(wb.cloudPath);
    const generated_at = Number(wb.generated_at || wb.generatedAt || 0) || 0;
    const tempFileURL = await getFreshTempFileURL(ctx, existingFileID);

    try {
      await updateWaybillOnEvent(store, eventId, {
        ...wb,
        fileID: existingFileID,
        cloudPath,
        tempFileURL: tempFileURL || "",
        generated_at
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
      generated_at
    };
  }

  const exitForm = ev.exitFormId ? await safeGetOneById(db, "exit_forms", ev.exitFormId) : null;

  if (!exitForm) throw new Error("Exit form not found");

  const buf = await buildWaybillPdfBuffer({
    eventId,
    ev,
    exitForm
  });

  const cloudPath = buildGeneratedWaybillCloudPath(eventId);
  const up = await cloud.uploadFile({
    cloudPath,
    fileContent: buf
  });
  const fileID = up.fileID;
  const tempFileURL = await getFreshTempFileURL(ctx, fileID);
  const generatedAt = now();

  await updateWaybillOnEvent(store, eventId, {
    fileID,
    cloudPath,
    tempFileURL: tempFileURL || "",
    generated_at: generatedAt
  });

  await writeWaybillRecord(store, eventId, requesterOpenid);

  return {
    ok: true,
    ready: true,
    fileID,
    tempFileURL: tempFileURL || "",
    cloudPath,
    generated_at: generatedAt
  };
}

module.exports = {
  waybillGenerate
};