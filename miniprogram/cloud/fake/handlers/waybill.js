// miniprogram/cloud/fake/handlers/waybill.js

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
// allow if requester is in admin_users and has scope for this event role, or "event_view_all"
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
    // mkdirSync(path, recursive)
    fsm.mkdirSync(dir, true);
  } catch (e) {
    // ignore
  }
}

function fileExists(path) {
  const fsm = wx.getFileSystemManager();
  try {
    fsm.accessSync(path);
    return true;
  } catch (e) {
    return false;
  }
}

async function buildWaybillPdfBytes({ eventId, ev, exitForm }) {
  // lazy-require to reduce any bundling weirdness
  const { PDFDocument, StandardFonts } = require("../vendor/pdf-lib");

  const form = (exitForm && exitForm.form) || {};
  const trackingNumber = safeStr(form.waybillNo || form.trackingNumber);
  const cargoOutInfo = safeStr(form.cargoOutInfo || form.cargoDesc);

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let y = 800;
  page.drawText("Waybill (FAKE Local Generated)", { x: 40, y, size: 18, font });

  y -= 22;
  page.drawText(`Event ID: ${eventId}`, { x: 40, y, size: 10, font });

  y -= 14;
  page.drawText(`Generated At: ${new Date().toISOString()}`, { x: 40, y, size: 10, font });

  y -= 22;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1 });

  y -= 18;

  const kv = [
    ["Role", safeStr(ev.role)],
    ["Person", safeStr(ev.personName)],
    ["Plate", safeStr(ev.plateNumber)],
    ["Tracking No", trackingNumber || "-"],
    ["Cargo Out", cargoOutInfo || "-"],
    ["Admin Exit Note", safeStr(ev.exitNote) || "-"]
  ];

  kv.forEach(([k, v]) => {
    page.drawText(`${k}:`, { x: 40, y, size: 12, font });
    page.drawText(String(v || "-").slice(0, 120), { x: 160, y, size: 12, font });
    y -= 18;
  });

  const bytes = await pdfDoc.save(); // Uint8Array
  return bytes;
}

export async function waybillTemplateGet(ctx) {
  // fake 模式先回模板占位（保留）
  return {
    ok: true,
    fileID: "FAKE_FILEID_WAYBILL_TEMPLATE_V1",
    tempFileURL: "",
    cloudPath: "templates/waybill_template_v1.pdf"
  };
}

// ✅ NEW: fake 生成（本地写入 USER_DATA_PATH，给 exit_info / admin_event_detail 打开用）
export async function waybillGenerate(ctx) {
  const { db, requesterOpenid, data } = ctx || {};
  const payload = data || {};

  const eventId = safeStr(payload.eventId || payload.id);
  assert(eventId, "Missing eventId");

  const ev = await getEventById(db, eventId);
  if (!ev) throw new Error("Event not found");

  // role: optional (avoid "role missing" issue)
  const roleFromPayload = safeStr(payload.role);
  if (roleFromPayload && roleFromPayload !== String(ev.role || "")) {
    throw new Error("Role mismatch");
  }

  // only for logistics
  if (String(ev.role || "") !== "logistics") {
    throw new Error("Waybill is only available for logistics");
  }

  // allow: owner OR admin with scope
  const isOwner = String(ev.openid || "") === String(requesterOpenid || "");
  const adminOk = isAdminAllowed(db, requesterOpenid, ev.role);
  if (!isOwner && !adminOk) throw new Error("Permission denied");

  // only after exit approved
  if (String(ev.status || "") !== "exit_approved") {
    return { ok: true, ready: false, reason: "NOT_APPROVED_YET" };
  }

  // if generated before and file exists, return it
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

  // build PDF bytes
  const exitForm = ev.exitFormId
    ? (db.exit_forms || []).find((x) => String(x._id) === String(ev.exitFormId))
    : null;

  const bytes = await buildWaybillPdfBytes({ eventId, ev, exitForm });

  // write to local file
  const dir = `${wx.env.USER_DATA_PATH}/waybills`;
  ensureDir(dir);

  const fileID = `FAKE_LOCAL_WAYBILL_${eventId}_${now()}`;
  const localFilePath = `${dir}/waybill_${eventId}_${now()}.pdf`;

  // Uint8Array -> ArrayBuffer slice
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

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
    tempFileURL: "",     // fake local: no url
    cloudPath: "",       // fake local: no cloud path
    localFilePath,
    generated_at: now()
  };

  await updateEvent(db, eventId, { waybill, updated_at: now() });
  ctx.setDb(db);

  return { ok: true, ready: true, ...waybill };
}
