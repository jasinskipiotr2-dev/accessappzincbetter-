// miniprogram/cloud/fake/handlers/waybill.js
const { getExitSchema } = require("../exit_form_schema");
const { getWaybillSchema } = require("../waybill_schema");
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

async function getFreshTempFileURL(_ctx, _fileID) {
  return "";
}

function buildGeneratedWaybillCloudPath(eventId) {
  const id = safeStr(eventId || "NO_EVENT");
  const stamp = now();

  return `fake/waybills/${id}_${stamp}.pdf`;
}

async function isAdminAllowed(db, requesterOpenid, eventRole) {
  const oid = safeStr(requesterOpenid);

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

function normalizePdfText(s) {
  return String(s == null ? "" : normalizeText(s)).replace(/\r/g, "");
}

function utf16beHex(s) {
  const str = normalizePdfText(s);
  let hex = "FEFF";

  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);

    hex += code.toString(16).padStart(4, "0").toUpperCase();
  }

  return `<${hex}>`;
}

function estimateWidth(text, fontSize) {
  const s = String(text || "");
  let units = 0;

  for (const ch of Array.from(s)) {
    const code = ch.charCodeAt(0);

    units += code > 127 ? 1.0 : 0.55;
  }

  return units * fontSize;
}

function wrapText(text, maxWidth, fontSize) {
  const raw = normalizePdfText(text);
  const parts = raw.split("\n");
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

            for (const ch of Array.from(w)) {
              const n2 = buf + ch;

              if (estimateWidth(n2, fontSize) <= maxWidth) {
                buf = n2;
              } else {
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
      return;
    }

    let buf = "";

    for (const ch of Array.from(p)) {
      const n2 = buf + ch;

      if (estimateWidth(n2, fontSize) <= maxWidth) {
        buf = n2;
      } else {
        if (buf) lines.push(buf);

        buf = ch;
      }
    }

    if (buf) lines.push(buf);
  });

  return lines;
}

function writeWaybillRecord(store, eventId, actor, stamp) {
  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: `er_${stamp}`,
    event_id: eventId,
    ts: stamp,
    created_at: stamp,
    actor,
    action: "waybill_generate",
    msg: "WAYBILL_GENERATE: generated PDF from exit form"
  });
}

function updateWaybillOnEvent(store, eventId, waybill) {
  const idx = (store.events || []).findIndex((x) => String(x._id) === String(eventId));

  if (idx < 0) return;

  store.events[idx] = {
    ...store.events[idx],
    waybill: {
      ...waybill,
      generated_at: Number(waybill.generated_at || waybill.generatedAt || 0) || now()
    },
    updated_at: now()
  };
}

function buildWaybillPdfBuffer({ eventId, ev, exitForm }) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 40;
  const CONTENT_W = PAGE_W - M * 2;

  const FONT_TITLE = 20;
  const FONT_SUBTITLE = 10;
  const FONT_H2 = 12;
  const FONT_BODY = 10;
  const FONT_SMALL = 8;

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

  const streams = [];
  let pageStream = "";
  let y = PAGE_H - M;

  const drawText = (x, yTop, size, text) => {
    pageStream += `BT /F1 ${Number(size).toFixed(2)} Tf ${x.toFixed(2)} ${(yTop - size).toFixed(2)} Td ${utf16beHex(text || "")} Tj ET\n`;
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

  const pushPage = () => {
    if (pageStream) streams.push(pageStream);

    pageStream = "";
  };

  const drawHeader = () => {
    const meta = waybillSchema.metaLabels || {};

    drawText(
      M,
      y,
      FONT_SMALL,
      `${waybillSchema.title || "出厂货物单"}    ${meta.eventId || "事件编号"}：${eventId}    ${meta.generatedAt || "生成时间"}：${fmtDateTime(Date.now())}`
    );

    y -= FONT_SMALL + 8;
    drawLine(M, y, PAGE_W - M, y, 1);
    y -= 14;
  };

  const newPage = (withHeader) => {
    pushPage();
    y = PAGE_H - M;

    if (withHeader) drawHeader();
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage(true);
  };

  const measureKVHeight = (pairs, labelW, valueW, font, rowGap) => {
    let h = BOX_PAD_TOP;

    pairs.forEach(([, value]) => {
      const v = safeStr(value) || "-";
      const lines = wrapText(v, valueW, font);
      const safeLines = lines.length ? lines : ["-"];
      const rowH = safeLines.length * (font + LINE_GAP) + rowGap;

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
      const safeLines = lines.length ? lines : ["-"];

      drawText(M + BOX_PAD_LEFT, cy, font, String(label || ""));

      let vy = cy;

      safeLines.forEach((ln) => {
        drawText(M + BOX_PAD_LEFT + labelW, vy, font, ln);
        vy -= font + LINE_GAP;
      });

      const rowH = safeLines.length * (font + LINE_GAP) + rowGap;

      cy -= rowH;
    });
  };

  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 120;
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

  newPage(false);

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
  drawLine(M, y, PAGE_W - M, y, 1);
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
  drawLine(M, y, PAGE_W - M, y, 0.8);
  y -= 18;

  drawText(M, y, FONT_BODY, waybillSchema.senderSignature || "发货方签名：____________________________");
  y -= 20;

  drawText(M, y, FONT_BODY, waybillSchema.receiverSignature || "收货方签名：____________________________");
  y -= 24;

  if (waybillSchema.footerNote) {
    drawText(M, y, FONT_SMALL, waybillSchema.footerNote);
  }

  pushPage();

  const objects = [];
  const pageObjs = [];
  const contentObjs = [];
  const startObj = 5;

  objects.push({
    id: 1,
    body:
      "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [4 0 R] >>"
  });

  objects.push({
    id: 2,
    body: "<< /Type /Pages /Kids [] /Count 0 >>"
  });

  objects.push({
    id: 3,
    body:
      "<< /Type /FontDescriptor /FontName /STSong-Light /Flags 4 /FontBBox [0 -120 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 80 >>"
  });

  objects.push({
    id: 4,
    body:
      "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 2 >> /FontDescriptor 3 0 R >>"
  });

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

  objects[1] = {
    id: 2,
    body: `<< /Type /Pages /Kids [${pageObjs.map((x) => `${x.id} 0 R`).join(" ")}] /Count ${pageObjs.length} >>`
  };

  contentObjs.forEach((x) => objects.push(x));
  pageObjs.forEach((x) => objects.push(x));

  const catalogId = startObj + streams.length * 2;

  objects.push({
    id: catalogId,
    body: "<< /Type /Catalog /Pages 2 0 R >>"
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  objects.forEach((obj) => {
    offsets[obj.id] = pdf.length;
    pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
  });

  const xrefPos = pdf.length;
  const maxId = catalogId;

  pdf += `xref\n0 ${maxId + 1}\n`;
  pdf += "0000000000 65535 f \n";

  for (let i = 1; i <= maxId; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");

    pdf += `${off} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${maxId + 1} /Root ${catalogId} 0 R >>\n`;
  pdf += `startxref\n${xrefPos}\n%%EOF\n`;

  return new Uint8Array(Array.from(pdf).map((ch) => ch.charCodeAt(0) & 0xff));
}

async function writeLocalFile(filePath, bytesU8) {
  const ab = bytesU8.buffer.slice(bytesU8.byteOffset, bytesU8.byteOffset + bytesU8.byteLength);
  const fsm = wx.getFileSystemManager();

  await new Promise((resolve, reject) => {
    fsm.writeFile({
      filePath,
      data: ab,
      encoding: "binary",
      success: resolve,
      fail: reject
    });
  });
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
    return {
      ok: true,
      ready: false,
      reason: "NOT_APPROVED_YET"
    };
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

  const bytesU8 = buildWaybillPdfBuffer({
    eventId,
    ev,
    exitForm
  });

  const dir = buildUserDataPath("waybills");

  ensureDir(dir);

  const stamp = now();
  const fileID = `FAKE_LOCAL_WAYBILL_${eventId}_${stamp}`;
  const cloudPath = buildGeneratedWaybillCloudPath(eventId);
  const localFilePath = `${dir}/waybill_${eventId}_${stamp}.pdf`;

  await writeLocalFile(localFilePath, bytesU8);

  const waybill = {
    fileID,
    tempFileURL: await getFreshTempFileURL(ctx, fileID),
    cloudPath,
    localFilePath,
    generated_at: stamp
  };

  updateWaybillOnEvent(store, eventId, waybill);
  writeWaybillRecord(store, eventId, requesterOpenid, stamp);

  setDb(store);

  return {
    ok: true,
    ready: true,
    ...waybill
  };
}

module.exports = {
  waybillGenerate
};