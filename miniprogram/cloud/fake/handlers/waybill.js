// miniprogram/cloud/fake/handlers/waybill.js
//
// FAKE waybill generator (schema-driven, NO pdf-lib/template).
// - Generates a minimal PDF via raw PDF syntax (Helvetica).
// - Uses exit_form schema for fields + ordering.
// - FIX: Section title never overlaps previous boxes (use local cursor inside box).

function now() {
  return Date.now();
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

async function getEventById(db, eventId) {
  const ev = (db.events || []).find((x) => String(x._id) === String(eventId));
  return ev || null;
}

async function updateEvent(db, eventId, patch) {
  const idx = (db.events || []).findIndex((x) => String(x._id) === String(eventId));
  if (idx < 0) return false;
  db.events[idx] = { ...db.events[idx], ...patch };
  return true;
}

// --- admin permission (fake) ---
function isAdminAllowed(db, requesterOpenid, eventRole) {
  const oid = String(requesterOpenid || "");
  if (!oid) return false;

  const admins = db.admin_users || [];
  const me = admins.find((a) => String(a.openid || "") === oid);
  if (!me) return false;

  const scopes = Array.isArray(me.scopes) ? me.scopes : [];
  if (scopes.includes("event_view_all")) return true;
  if (eventRole && scopes.includes(String(eventRole))) return true;
  return false;
}

function ensureDir(dir) {
  const fsm = wx.getFileSystemManager();
  try {
    fsm.mkdirSync(dir, true);
  } catch (e) {}
}

function fileExists(p) {
  const fsm = wx.getFileSystemManager();
  try {
    fsm.accessSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

// -------------------------
// Minimal PDF helpers
// -------------------------
function pdfEscape(s) {
  const x = String(s == null ? "" : s);
  return x
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/\r/g, "")
    .replace(/\n/g, "\\n");
}

function estimateWidth(text, fontSize) {
  const s = String(text || "");
  return s.length * fontSize * 0.52; // ASCII-ish
}

function wrapText(text, maxWidth, fontSize) {
  const raw = String(text == null ? "" : text);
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
      for (const ch of p) {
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

// -------------------------
// Schema-driven field selection / grouping
// -------------------------
function getLogisticsExitSchema() {
  const { getExitSchema } = require("../../../pages/exit_form/schema");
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

  const groups = {
    tracking: [],
    shipping: [],
    sender: [],
    receiver: [],
    cargo: [],
    other: []
  };

  fields.forEach((f) => {
    if (!f || !f.key) return;
    const key = String(f.key);
    const g = groupKey(key);
    const raw = form[key];

    if (Array.isArray(raw)) return; // attachments handled separately

    groups[g].push({
      key,
      type: String(f.type || "text"),
      required: !!f.required,
      label: prettyLabelFromKey(key),
      value: raw == null ? "" : String(raw)
    });
  });

  const attDefs = Array.isArray(schema.attachments) ? schema.attachments : [];
  const attKey = attDefs[0] && attDefs[0].key ? String(attDefs[0].key) : "attachments";
  const attachments = Array.isArray(form[attKey]) ? form[attKey] : [];

  return { groups, attachments, attachmentKey: attKey };
}

// -------------------------
// PDF build (FIXED layout)
// -------------------------
function buildMinimalWaybillPdfBytes({ eventId, ev, exitForm }) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 40;
  const CONTENT_W = PAGE_W - M * 2;

  const FONT_TITLE = 18;
  const FONT_H2 = 12;
  const FONT_BODY = 10;
  const LINE_GAP = 4;

  // section spacing constants (tuned to avoid overlap)
  const TITLE_GAP_BELOW = 8;     // after section title
  const BOX_PAD_TOP = 12;
  const BOX_PAD_BOTTOM = 10;
  const BOX_PAD_LEFT = 10;
  const SECTION_GAP_AFTER = 14;  // after a boxed block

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

    drawText(M, y, FONT_BODY, `Waybill (FAKE DEV)    Event: ${eventId}    Generated: ${new Date().toISOString()}`);
    y -= (FONT_BODY + 8);
    drawLine(M, y, PAGE_W - M, y, 1);
    y -= 14;
  };

  const ensureSpace = (need) => {
    if (y - need < M + 30) newPage();
  };

  // Measure height needed for a two-col KV block INSIDE a box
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

  // Render KV into a box using LOCAL cursor (no global y drift)
  const renderKVInBox = (pairs, boxTopY, labelW, valueW, font, rowGap) => {
    let cy = boxTopY - BOX_PAD_TOP; // local cursor, move downward
    pairs.forEach(([label, value]) => {
      const v = safeStr(value) || "-";
      const lines = wrapText(v, valueW, font);
      // label (single line)
      drawText(M + BOX_PAD_LEFT, cy, font, String(label || ""));
      // value lines
      let vy = cy;
      lines.forEach((ln) => {
        drawText(M + BOX_PAD_LEFT + labelW, vy, font, ln);
        vy -= (font + LINE_GAP);
      });
      const rowH = lines.length * (font + LINE_GAP) + rowGap;
      cy -= rowH;
    });
  };

  // ✅ FIXED boxed section: title -> box -> content via local cursor -> y jumps to box bottom
  const drawBoxedBlock = (title, pairs) => {
    if (!pairs || pairs.length === 0) return;

    const labelW = 160;
    const valueW = CONTENT_W - (BOX_PAD_LEFT * 2) - labelW;
    const font = FONT_BODY;
    const rowGap = 6;

    // Title height + box height
    const boxH = measureKVHeight(pairs, labelW, valueW, font, rowGap);
    const need = FONT_H2 + TITLE_GAP_BELOW + boxH + SECTION_GAP_AFTER;

    ensureSpace(need);

    // Title (outside box)
    drawText(M, y, FONT_H2, title);
    y -= (FONT_H2 + TITLE_GAP_BELOW);

    // Box top is current y (so title never touches the box)
    const boxTopY = y;
    drawRect(M, boxTopY, CONTENT_W, boxH, 0.9);

    // Content inside
    renderKVInBox(pairs, boxTopY, labelW, valueW, font, rowGap);

    // Jump y to BELOW the box (no drift, no overlap)
    y = boxTopY - boxH - SECTION_GAP_AFTER;
  };

  // ---------- Build content ----------
  newPage();

  ensureSpace(60);
  drawText(M, y, FONT_TITLE, "WAYBILL");
  y -= (FONT_TITLE + 6);
  drawText(M, y, FONT_BODY, "Development-only document (FAKE). Generated from exit_form data.");
  y -= 16;

  // Keep minimal meta line (not boxed)
  ensureSpace(18);
  drawText(M, y, FONT_BODY, `Role: ${safeStr(ev.role)}    Plate: ${safeStr(ev.plateNumber) || "-"}    Status: ${safeStr(ev.status)}`);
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

  // Attachments (schema key)
  const attachmentNames = (attachments || [])
    .map((a) => safeStr(a && a.name))
    .filter(Boolean)
    .slice(0, 20);

  const attPairs = attachmentNames.length
    ? attachmentNames.map((n, i) => [`#${i + 1}`, n])
    : [["-", "-"]];

  drawBoxedBlock("Attachments", attPairs);

  // Footer signatures
  ensureSpace(70);
  drawLine(M, y, PAGE_W - M, y, 0.8);
  y -= 18;
  drawText(M, y, FONT_BODY, "Sender signature: ____________________________");
  y -= 18;
  drawText(M, y, FONT_BODY, "Receiver signature: __________________________");
  y -= 18;
  drawText(M, y, FONT_BODY, "Remark: FAKE dev document for functional testing only.");
  y -= 10;

  if (pageStream) streams.push(pageStream);

  // ---------- PDF objects ----------
  const objects = [];
  const offsets = [];
  const pushObj = (s) => objects.push(s);

  const N = streams.length;
  const firstPageId = 3;
  const fontId = firstPageId + N;
  const firstContentId = fontId + 1;

  pushObj(`1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n`);
  const kids = [];
  for (let i = 0; i < N; i++) kids.push(`${firstPageId + i} 0 R`);
  pushObj(`2 0 obj << /Type /Pages /Count ${N} /Kids [${kids.join(" ")}] >> endobj\n`);

  const PAGE_W_STR = PAGE_W.toFixed(2);
  const PAGE_H_STR = PAGE_H.toFixed(2);

  for (let i = 0; i < N; i++) {
    const pageId = firstPageId + i;
    const contentId = firstContentId + i;
    pushObj(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R ` +
        `/MediaBox [0 0 ${PAGE_W_STR} ${PAGE_H_STR}] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >> endobj\n`
    );
  }

  pushObj(`${fontId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n`);

  for (let i = 0; i < N; i++) {
    const content = streams[i] || "";
    const len = content.length;
    pushObj(
      `${firstContentId + i} 0 obj << /Length ${len} >> stream\n` +
        `${content}\nendstream endobj\n`
    );
  }

  let pdf = `%PDF-1.4\n`;
  offsets.push(0);

  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += objects[i];
  }

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${offsets.length} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefPos}\n%%EOF\n`;

  const utf8 = (str) => {
    const enc = unescape(encodeURIComponent(str));
    const buf = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) buf[i] = enc.charCodeAt(i);
    return buf;
  };

  return utf8(pdf);
}

// -------------------------
// APIs
// -------------------------
export async function waybillTemplateGet(ctx) {
  return {
    ok: true,
    fileID: "FAKE_FILEID_WAYBILL_TEMPLATE_V1",
    tempFileURL: "",
    cloudPath: "templates/waybill_template_v1.pdf"
  };
}

export async function waybillGenerate(ctx) {
  const { db, requesterOpenid, data } = ctx || {};
  const payload = data || {};

  const eventId = safeStr(payload.eventId || payload.id);
  assert(eventId, "Missing eventId");

  const ev = await getEventById(db, eventId);
  if (!ev) throw new Error("Event not found");

  const roleFromPayload = safeStr(payload.role);
  if (roleFromPayload && roleFromPayload !== String(ev.role || "")) {
    throw new Error("Role mismatch");
  }

  if (String(ev.role || "") !== "logistics") {
    throw new Error("Waybill is only available for logistics");
  }

  const isOwner = String(ev.openid || "") === String(requesterOpenid || "");
  const adminOk = isAdminAllowed(db, requesterOpenid, ev.role);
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
    ? (db.exit_forms || []).find((x) => String(x._id) === String(ev.exitFormId))
    : null;

  if (!exitForm) throw new Error("Exit form not found");

  const bytesU8 = buildMinimalWaybillPdfBytes({ eventId, ev, exitForm });

  const dir = `${wx.env.USER_DATA_PATH}/waybills`;
  ensureDir(dir);

  const stamp = now();
  const fileID = `FAKE_LOCAL_WAYBILL_${eventId}_${stamp}`;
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
    cloudPath: "",
    localFilePath,
    generated_at: stamp
  };

  await updateEvent(db, eventId, { waybill, updated_at: now() });
  ctx.setDb(db);

  return { ok: true, ready: true, ...waybill };
}
