// miniprogram/cloud/fake/handlers/admin_events.js
const { TAB_STATUS, DB_CAP } = require("../constants");
const {
  genId,
  safeGetOneById,
  safeCountEventsBy,
  findMe
} = require("../db");
const { now, safeStr, safeTrim } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const { pickCloudRef, pickFileSmart } = require("./_filekit");

function getStore(db) {
  return db;
}

function normLower(v) {
  return safeTrim(v).toLowerCase();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayDateKey() {
  const d = new Date();

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateKeyFromTs(ts) {
  const n = Number(ts);

  if (!n) return "";

  const d = new Date(n);

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function readPlannedEntryDate(ev) {
  const direct = safeTrim(
    ev && (
      ev.plannedEntryDate ||
      ev.planned_entry_date ||
      ev.entryDate ||
      ev.entry_date ||
      ""
    )
  );

  if (direct) return direct;

  return dateKeyFromTs((ev && (ev.created_at || ev.updated_at)) || 0);
}

function ensurePlannedEntryDate(ev) {
  if (!ev) return false;
  if (ev.plannedEntryDate) return false;

  const plannedEntryDate = readPlannedEntryDate(ev);

  if (!plannedEntryDate) return false;

  ev.plannedEntryDate = plannedEntryDate;
  return true;
}

function isExpiredEntryPending(ev) {
  const st = safeTrim(ev && ev.status);
  const plannedEntryDate = readPlannedEntryDate(ev);
  const today = todayDateKey();

  return !!plannedEntryDate &&
    plannedEntryDate < today &&
    (st === "entry_pending" || st === "submitted");
}

function autoCancelExpiredEntryPending(store, ev, actor) {
  if (!ev || !isExpiredEntryPending(ev)) return false;

  const oldStatus = safeTrim(ev.status || "entry_pending");
  const t = now();

  ev.status = "cancelled";
  ev.cancelReason = "expired_entry_pending";
  ev.updated_at = t;

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: ev._id,
    ts: t,
    created_at: t,
    actor: actor || "system",
    action: "auto_cancel",
    msg: `AUTO_CANCEL: ${oldStatus} expired`
  });
  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  return true;
}

function pickPlateFromBasicForm(form) {
  const f = form || {};

  const p = safeTrim(f.plate);
  if (p) return p;

  const p1 = safeTrim(f.plateProvince);
  const p2 = safeTrim(f.plateNumber);
  const joined = safeTrim(`${p1}${p2}`);
  if (joined) return joined;

  const p3 = safeTrim(f.plateNumberFull);
  if (p3) return p3;

  return "";
}

function matchByQ({ ev, basicForm, q }) {
  const qq = normLower(q);
  if (!qq) return true;

  const bfForm = (basicForm && basicForm.form) || {};
  const bfName = safeTrim(bfForm.name);
  const bfPhone = safeTrim(bfForm.phone);
  const bfPlate = pickPlateFromBasicForm(bfForm);

  const evId = safeTrim(ev && ev._id);
  const evName = safeTrim(ev && (ev.personName || ev.denorm_name));
  const evPlate = safeTrim(ev && (ev.plateNumber || ev.denorm_plate || ev.plate));

  const hay = normLower(
    [evId, bfName, bfPhone, bfPlate, evName, evPlate].filter(Boolean).join(" | ")
  );

  return hay.includes(qq);
}

async function getLatestBasicFormByOpenid(db) {
  const store = getStore(db);
  const map = {};

  (store.basic_forms || []).forEach((bf) => {
    if (!bf) return;

    const oid = safeTrim(bf.openid);
    if (!oid) return;

    const ts = Number(bf.updated_at || bf.created_at || 0);
    const prev = map[oid];
    const prevTs = prev ? Number(prev.updated_at || prev.created_at || 0) : 0;

    if (!prev || ts >= prevTs) {
      map[oid] = bf;
    }
  });

  return map;
}

async function getVisitorListMap(db) {
  const store = getStore(db);
  const map = {};

  (store.visitor_lists || []).forEach((r) => {
    const pk = safeTrim(r && r.personKey);

    if (!pk) return;

    map[pk] = r;
  });

  return map;
}

function resolvePersonKey(ev, basicForm) {
  return safeTrim(ev && ev.openid) || safeTrim(ev && ev._openid) || "unknown";
}

function attachVisitorListStatusToEvent(db, ev, basicByOpenid, listMap) {
  if (!ev) return ev;

  const oid = safeTrim(ev.openid);
  const basicForm = basicByOpenid[oid] || null;
  const personKey = resolvePersonKey(ev, basicForm);
  const lr = listMap[personKey] || null;

  return {
    ...ev,
    personKey,
    listStatus: lr ? safeTrim(lr.listType) : "",
    listReason: lr ? safeTrim(lr.reason) : ""
  };
}

function pickSafetyTitle(doc, ver, requestedLang, langUsed) {
  const t = (ver && ver.titleByLang) || {};
  const want = safeTrim(requestedLang);
  const used = safeTrim(langUsed);

  const a = safeTrim(want && t[want]);
  if (a) return a;

  const b = safeTrim(used && t[used]);
  if (b) return b;

  const c = safeTrim(t.eng);
  if (c) return c;

  return safeTrim(doc && doc.adminTitle);
}

async function resolveSafetyDocsSnapshot(db, snapshot, requestedLang) {
  const store = getStore(db);
  const list = Array.isArray(snapshot) ? snapshot : [];

  if (!list.length) return [];

  const verMap = new Map();
  const docMap = new Map();

  (store.safety_doc_versions || store.safetyDocVersions || []).forEach((v) => {
    if (v && v._id) {
      verMap.set(String(v._id), v);
    }
  });

  (store.safety_docs || store.safetyDocs || []).forEach((d) => {
    if (d && d._id) {
      docMap.set(String(d._id), d);
    }
  });

  const wantLang = safeTrim(requestedLang);

  return list.map((item) => {
    const docId = safeTrim(item && item.docId);
    const versionId = safeTrim(item && item.versionId);

    const doc = docMap.get(docId) || null;
    const ver = verMap.get(versionId) || null;

    const picked = pickFileSmart(ver, wantLang);
    const file = picked.file || {};
    const langUsed = picked.langUsed || wantLang || safeTrim(ver && ver.defaultLang) || "eng";
    const title = pickSafetyTitle(doc, ver, wantLang, langUsed);

    const currentFileId = safeTrim(file.fileId || file.fileID);
    const currentCloudRef = pickCloudRef(file.cloudPath, file.localKey);

    const snapshotFileId = safeTrim(item && (item.fileId || item.fileID));
    const snapshotCloudRef = pickCloudRef(
      item && item.cloudPath,
      item && item.localKey
    );

    const snapshotTempUrl = safeTrim(
      item && (item.tempFileURL || item.tempFileUrl || item.url)
    );

    const snapshotLocalPath = safeTrim(
      item && (item.localPath || item.localFilePath)
    );

    const finalFileId =
      currentFileId ||
      currentCloudRef ||
      snapshotFileId ||
      snapshotCloudRef;

    const finalCloudPath =
      currentCloudRef ||
      snapshotCloudRef;

    const finalFileName =
      safeTrim(file.fileName) ||
      safeTrim(item && item.fileName);

    const finalFileHash =
      safeTrim(file.fileHash) ||
      safeTrim(item && item.fileHash);

    const finalLocalPath =
      resolveFakeSeedLocalPath({
        ...file,
        localPath: snapshotLocalPath || file.localPath || file.localFilePath,
        localKey: finalCloudPath || file.localKey || file.cloudPath
      }) ||
      snapshotLocalPath ||
      resolveFakeSeedLocalPath(file);

    return {
      docId,
      versionId,
      lang: langUsed,
      langUsed,
      title: title || safeTrim(item && item.title) || "",
      fileId: finalFileId,
      fileName: finalFileName,
      fileHash: finalFileHash,
      localKey: finalCloudPath,
      cloudPath: finalCloudPath,
      tempFileURL: snapshotTempUrl,
      localPath: finalLocalPath
    };
  }).filter((x) => x.docId && x.versionId);
}

function attachEmptyTempFieldsDeep(value) {
  if (!value) return value;

  if (Array.isArray(value)) {
    return value.map((x) => attachEmptyTempFieldsDeep(x));
  }

  if (typeof value !== "object") return value;

  const out = { ...value };

  const hasFileRef = safeTrim(
    out.fileId ||
    out.fileID ||
    out.cloudPath ||
    out.localKey ||
    out.localPath ||
    out.localFilePath
  );

  if (hasFileRef) {
    out.tempFileURL = safeTrim(out.tempFileURL || out.tempFileUrl || out.url);
    out.tempFileUrl = out.tempFileURL;
    out.tempUrlStatus = 0;
    out.tempUrlError = "";
  }

  Object.keys(out).forEach((k) => {
    out[k] = attachEmptyTempFieldsDeep(out[k]);
  });

  return out;
}

function attachEmptySignatureTempUrl(agreement) {
  if (!agreement || !agreement.signature) return agreement;

  const sig = attachEmptyTempFieldsDeep(agreement.signature);

  return {
    ...agreement,
    signature: sig,
    signatureTempFileURL: safeTrim(
      agreement.signatureTempFileURL ||
      sig.tempFileURL ||
      sig.tempFileUrl
    )
  };
}

async function adminEventsList(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  const payload = data || {};
  const tab = String(payload.tab || payload.statusGroup || "pending");
  const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
  const cursor = Math.max(0, Number(payload.cursor || 0));

  const startTime = payload.startTime ? Number(payload.startTime) : null;
  const endTime = payload.endTime ? Number(payload.endTime) : null;
  const q = safeTrim(payload.q || "");

  const allowedRoles = getAllowedRolesForAdmin(me);
  const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

  let changed = false;

  const allEvents = (store.events || [])
    .filter((ev) => ev && allowedRoles.includes(ev.role))
    .map((ev) => {
      if (ensurePlannedEntryDate(ev)) changed = true;
      if (autoCancelExpiredEntryPending(store, ev, requesterOpenid)) changed = true;
      return ev;
    });

  if (changed && setDb) {
    setDb(store);
  }

  let list = allEvents
    .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) {
    list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
  }

  if (endTime !== null) {
    list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);
  }

  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  if (q) {
    const bfById = new Map();

    (store.basic_forms || []).forEach((bf) => {
      if (bf && bf._id) {
        bfById.set(String(bf._id), bf);
      }
    });

    list = list.filter((ev) => {
      const bf = bfById.get(String(ev.basicFormId || "")) || null;

      return matchByQ({ ev, basicForm: bf, q });
    });
  }

  const basicByOpenid = await getLatestBasicFormByOpenid(db);
  const listMap = await getVisitorListMap(db);

  list = list.map((ev) => attachVisitorListStatusToEvent(db, ev, basicByOpenid, listMap));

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

async function adminEventGetDetail(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  const id = String((data && data.id) || "").trim();
  const requestedLang = safeTrim(data && data.lang) || "eng";

  if (!id) throw new Error("Missing id");

  const allowedRoles = getAllowedRolesForAdmin(me);

  const ev = await safeGetOneById(db, "events", id);

  if (!ev) return { ok: true, event: null };
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  let changed = false;

  if (ensurePlannedEntryDate(ev)) changed = true;
  if (autoCancelExpiredEntryPending(store, ev, requesterOpenid)) changed = true;

  if (changed && setDb) {
    setDb(store);
  }

  let basicForm = ev.basicFormId ? await safeGetOneById(db, "basic_forms", ev.basicFormId) : null;

  let safetyAgreement = ev.safetyAgreementId
    ? await safeGetOneById(db, "safety_agreements", ev.safetyAgreementId)
    : null;

  if (safetyAgreement) {
    safetyAgreement = {
      ...safetyAgreement,
      resolvedDocs: await resolveSafetyDocsSnapshot(
        db,
        safetyAgreement.docsSnapshot || [],
        requestedLang
      )
    };
  }

  let exitForm = ev.exitFormId ? await safeGetOneById(db, "exit_forms", ev.exitFormId) : null;

  basicForm = attachEmptyTempFieldsDeep(basicForm);
  safetyAgreement = attachEmptyTempFieldsDeep(safetyAgreement);
  safetyAgreement = attachEmptySignatureTempUrl(safetyAgreement);
  exitForm = attachEmptyTempFieldsDeep(exitForm);

  const adminMeta = {
    reviewedBy: ev.reviewed_by || "",
    reviewNote: ev.review_note || "",
    violationCount: Number(ev.violation_count || 0),
    hasRecord: !!ev.has_record
  };

  const totalByUser = await safeCountEventsBy(db, { openid: ev.openid });
  const totalByPlate = ev.plateNumber ? await safeCountEventsBy(db, { plateNumber: ev.plateNumber }) : 0;

  let rejectedCount = 0;

  try {
    const arr = (db.events || []).filter((x) => x && x.openid === ev.openid);

    rejectedCount = arr.filter((x) => String(x.status || "").includes("rejected")).length;
  } catch (_) {
    rejectedCount = 0;
  }

  let auditTrail = [];

  try {
    const raw = (db.event_records || []).filter((r) => r && r.event_id === id);

    if (raw.length > 0) {
      auditTrail = raw
        .map((r) => ({
          ts: r.ts || r.created_at || now(),
          msg: r.msg || r.action || "Updated"
        }))
        .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    }
  } catch (_) {
    auditTrail = [];
  }

  if (auditTrail.length === 0) {
    auditTrail = [
      {
        ts: ev.created_at || now(),
        msg: "Created / submitted"
      }
    ];
  }

  const history = {
    totalByUser,
    totalByPlate,
    rejectedCount,
    auditTrail
  };

  const exitNote = String(ev.exitNote || "");

  const basicByOpenid = await getLatestBasicFormByOpenid(db);
  const listMap = await getVisitorListMap(db);
  const event = attachVisitorListStatusToEvent(db, ev, basicByOpenid, listMap);

  return {
    ok: true,
    event,
    basicForm,
    safetyAgreement,
    exitForm,
    exitNote,
    adminMeta,
    history
  };
}

async function adminEventReview(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  const id = String((data && data.id) || "").trim();
  const act = String((data && data.action) || "").trim();
  const noteInput = String((data && data.note) || "").trim();

  if (!id) throw new Error("Missing id");
  if (!(act === "approve" || act === "reject")) throw new Error("Invalid action");

  const allowedRoles = getAllowedRolesForAdmin(me);

  const ev = await safeGetOneById(db, "events", id);

  if (!ev) throw new Error("Event not found");
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  let changed = false;

  if (ensurePlannedEntryDate(ev)) changed = true;
  if (autoCancelExpiredEntryPending(store, ev, requesterOpenid)) changed = true;

  if (changed && setDb) {
    setDb(store);
  }

  const st = String(ev.status || "entry_pending");

  if (st === "cancelled" && ev.cancelReason === "expired_entry_pending") {
    throw new Error("Entry request expired and has been cancelled");
  }

  if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
    throw new Error("This event cannot be reviewed");
  }

  const isExit = st === "exit_pending";
  const role = String(ev.role || "");
  const isSupplierOrVisitor = role === "supplier" || role === "visitor";

  if (isExit && act === "approve" && isSupplierOrVisitor && !noteInput) {
    throw new Error("Exit note is required before approving this exit request");
  }

  const nextStatus =
    act === "approve"
      ? isExit
        ? "exit_approved"
        : "entry_approved"
      : isExit
        ? "exit_rejected"
        : "entry_rejected";

  const tnow = now();

  const updateData = {
    status: nextStatus,
    updated_at: tnow,
    reviewed_by: requesterOpenid
  };

  let writeNoteRecord = false;

  if (isExit && noteInput) {
    updateData.exitNote = noteInput;

    if (String(ev.exitNote || "") !== noteInput) {
      writeNoteRecord = true;
    }
  }

  if (act === "approve" && !isExit && !ev.entryApprovedAt && !ev.entry_approved_at) {
    updateData.entryApprovedAt = tnow;
  }

  if (act === "approve" && isExit) {
    if (!ev.exitApprovedAt && !ev.exit_approved_at) {
      updateData.exitApprovedAt = tnow;
    }

    if (!ev.entryApprovedAt && !ev.entry_approved_at) {
      updateData.entryApprovedAt = Number(ev.updated_at || ev.created_at || tnow);
    }
  }

  const idx = (store.events || []).findIndex((x) => x && x._id === id);

  if (idx < 0) throw new Error("Event not found");

  store.events[idx] = {
    ...store.events[idx],
    ...updateData
  };

  store.event_records = store.event_records || [];

  if (isExit && writeNoteRecord) {
    store.event_records.unshift({
      _id: genId("er"),
      event_id: id,
      ts: tnow,
      created_at: tnow,
      actor: requesterOpenid,
      action: "admin_exit_note",
      msg: "ADMIN_EXIT_NOTE: updated"
    });
  }

  store.event_records.unshift({
    _id: genId("er"),
    event_id: id,
    ts: tnow,
    created_at: tnow,
    actor: requesterOpenid,
    action: act,
    msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
  });

  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  setDb(store);

  return { ok: true, status: nextStatus };
}

// Fake-only helpers keep demo safety PDFs readable when seed local paths are missing.
function hasWxFs() {
  try {
    return typeof wx !== "undefined" && !!wx.getFileSystemManager;
  } catch (_) {
    return false;
  }
}

function escapeFakeSeedPdfText(s) {
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildFakeSeedPdfBytes(lines) {
  const textLines = (Array.isArray(lines) ? lines : [String(lines || "")]).filter(Boolean);
  const y0 = 760;
  const ops = [];

  ops.push("BT");
  ops.push("/F1 16 Tf");

  let y = y0;

  textLines.forEach((ln) => {
    ops.push(`1 0 0 1 72 ${y} Tm`);
    ops.push(`(${escapeFakeSeedPdfText(ln)}) Tj`);
    y -= 22;
  });

  ops.push("ET");

  const contentStream = `${ops.join("\n")}\n`;
  const contentLen = contentStream.length;

  const objs = [];

  objs.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objs.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  objs.push(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n"
  );
  objs.push(`4 0 obj\n<< /Length ${contentLen} >>\nstream\n${contentStream}endstream\nendobj\n`);
  objs.push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (let i = 0; i < objs.length; i++) {
    offsets.push(pdf.length);
    pdf += objs[i];
  }

  const xrefPos = pdf.length;

  pdf += "xref\n";
  pdf += `0 ${objs.length + 1}\n`;
  pdf += "0000000000 65535 f \n";

  for (let i = 1; i < offsets.length; i++) {
    const off = String(offsets[i]).padStart(10, "0");

    pdf += `${off} 00000 n \n`;
  }

  pdf += "trailer\n";
  pdf += `<< /Size ${objs.length + 1} /Root 1 0 R >>\n`;
  pdf += "startxref\n";
  pdf += `${xrefPos}\n`;
  pdf += "%%EOF\n";

  const buf = new ArrayBuffer(pdf.length);
  const u8 = new Uint8Array(buf);

  for (let i = 0; i < pdf.length; i++) {
    u8[i] = pdf.charCodeAt(i) & 0xff;
  }

  return u8;
}

function ensureFakeSeedPdfFilesForAdminEvents() {
  const fallback = {
    ok: false,
    paths: { intro: "", safety: "", nda: "" },
    localKeys: { intro: "seed:intro", safety: "seed:safety", nda: "seed:nda" }
  };

  if (!hasWxFs()) return fallback;

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/seed_safety_pdfs`;

  try {
    fs.mkdirSync(dir, true);
  } catch (_) {}

  const makeIfMissing = (name, lines) => {
    const filePath = `${dir}/${name}.pdf`;

    try {
      fs.accessSync(filePath);
      return filePath;
    } catch (_) {
      const bytes = buildFakeSeedPdfBytes(lines);

      fs.writeFileSync(filePath, bytes.buffer, "binary");

      return filePath;
    }
  };

  const intro = makeIfMissing("intro", ["Site Entry Notice", "Please follow staff instructions."]);
  const safety = makeIfMissing("safety", ["Safety Rules", "Wear PPE in restricted areas."]);
  const nda = makeIfMissing("nda", ["Confidentiality", "No photos without permission."]);

  return {
    ok: true,
    paths: { intro, safety, nda },
    localKeys: { intro: "seed:intro", safety: "seed:safety", nda: "seed:nda" }
  };
}

function resolveFakeSeedLocalPath(file) {
  const f = file || {};
  const localPathRaw = safeTrim(f.localPath || f.localFilePath);
  const localKey = safeTrim(f.localKey || f.cloudPath);

  if (localPathRaw) return localPathRaw;

  if (
    localKey === "seed:intro" ||
    localKey === "seed:safety" ||
    localKey === "seed:nda"
  ) {
    const seeded = ensureFakeSeedPdfFilesForAdminEvents();

    if (seeded && seeded.ok) {
      if (localKey === "seed:intro") return safeTrim(seeded.paths.intro);
      if (localKey === "seed:safety") return safeTrim(seeded.paths.safety);
      if (localKey === "seed:nda") return safeTrim(seeded.paths.nda);
    }
  }

  return "";
}

module.exports = {
  adminEventsList,
  adminEventGetDetail,
  adminEventReview
};