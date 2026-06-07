// cloudfunctions/app/handlers/admin_events.js
const { cloud } = require("../bootstrap");
const { TAB_STATUS, DB_CAP } = require("../constants");
const {
  db: cloudDb,
  genId,
  safeGetOneById,
  safeCountEventsBy,
  findMe
} = require("../db");
const { now, safeStr, safeTrim } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const { pickCloudRef, pickFileSmart } = require("./_filekit");

function getStore(db) {
  return db || cloudDb;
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

function withPlannedEntryDateFallback(ev) {
  if (!ev) return ev;

  const plannedEntryDate = readPlannedEntryDate(ev);

  if (!plannedEntryDate) return ev;
  if (ev.plannedEntryDate) return ev;

  return {
    ...ev,
    plannedEntryDate
  };
}

function isExpiredEntryPending(ev) {
  const st = safeTrim(ev && ev.status);
  const plannedEntryDate = readPlannedEntryDate(ev);
  const today = todayDateKey();

  return !!plannedEntryDate &&
    plannedEntryDate < today &&
    (st === "entry_pending" || st === "submitted");
}

async function autoCancelExpiredEntryPending(store, ev, actor) {
  if (!ev || !isExpiredEntryPending(ev)) {
    return withPlannedEntryDateFallback(ev);
  }

  const eventId = safeTrim(ev._id);
  if (!eventId) return withPlannedEntryDateFallback(ev);

  const oldStatus = safeTrim(ev.status || "entry_pending");
  const t = now();

  await store.collection("events").doc(eventId).update({
    data: {
      status: "cancelled",
      cancelReason: "expired_entry_pending",
      updated_at: t
    }
  });

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts: t,
      created_at: t,
      actor: actor || "system",
      action: "auto_cancel",
      msg: `AUTO_CANCEL: ${oldStatus} expired`
    }
  });

  return withPlannedEntryDateFallback({
    ...ev,
    status: "cancelled",
    cancelReason: "expired_entry_pending",
    updated_at: t
  });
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
  const res = await store.collection("basic_forms").limit(1000).get();
  const map = {};

  (res.data || []).forEach((bf) => {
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
  const res = await store.collection("visitor_lists").limit(1000).get();
  const map = {};

  (res.data || []).forEach((r) => {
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

  const docIds = Array.from(new Set(list.map((x) => safeTrim(x && x.docId)).filter(Boolean)));
  const verIds = Array.from(new Set(list.map((x) => safeTrim(x && x.versionId)).filter(Boolean)));

  const docMap = new Map();
  const verMap = new Map();

  if (docIds.length) {
    const BATCH = 20;

    for (let i = 0; i < docIds.length; i += BATCH) {
      const chunk = docIds.slice(i, i + BATCH);

      try {
        const r = await store.collection("safety_docs").where({ _id: store.command.in(chunk) }).get();

        (r.data || []).forEach((d) => {
          if (d && d._id) {
            docMap.set(String(d._id), d);
          }
        });
      } catch (_) {}
    }
  }

  if (verIds.length) {
    const BATCH = 20;

    for (let i = 0; i < verIds.length; i += BATCH) {
      const chunk = verIds.slice(i, i + BATCH);

      try {
        const r = await store.collection("safety_doc_versions").where({ _id: store.command.in(chunk) }).get();

        (r.data || []).forEach((v) => {
          if (v && v._id) {
            verMap.set(String(v._id), v);
          }
        });
      } catch (_) {}
    }
  }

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
    const snapshotCloudRef = pickCloudRef(item && item.cloudPath, item && item.localKey);
    const snapshotTempUrl = safeTrim(item && (item.tempFileURL || item.tempFileUrl || item.url));
    const snapshotLocalPath = safeTrim(item && (item.localPath || item.localFilePath));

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
      localPath: snapshotLocalPath
    };
  }).filter((x) => x.docId && x.versionId);
}

async function getTempUrlMapByFileIds(fileIds) {
  const ids = Array.from(new Set((fileIds || []).map((x) => safeTrim(x)).filter(Boolean)));
  const out = {};

  if (!ids.length) return out;

  try {
    const r = await cloud.getTempFileURL({ fileList: ids });
    const list = (r && r.fileList) || [];

    list.forEach((x) => {
      const fileId = safeTrim(x && (x.fileID || x.fileId || x.fileid));
      const tempUrl = safeTrim(x && (x.tempFileURL || x.tempFileUrl));
      const status = Number((x && x.status) || 0);
      const errMsg = safeTrim(x && (x.errMsg || x.errmsg));

      if (!fileId) return;

      out[fileId] = {
        tempFileURL: tempUrl,
        tempFileUrl: tempUrl,
        tempUrlStatus: status,
        tempUrlError: errMsg
      };
    });
  } catch (e) {
    console.error("[admin_events] getTempFileURL failed:", e);
  }

  return out;
}

function collectFileIdsDeep(value, out) {
  if (!value) return;

  if (Array.isArray(value)) {
    value.forEach((x) => collectFileIdsDeep(x, out));
    return;
  }

  if (typeof value !== "object") return;

  const direct = safeTrim(value.fileId || value.fileID);
  if (direct) out.push(direct);

  const sig = value.signature;
  if (sig && String(sig.type || "").trim() === "cloudFileID") {
    const sigId = safeTrim(sig.value || sig.fileId || sig.fileID);
    if (sigId) out.push(sigId);
  }

  Object.keys(value).forEach((k) => {
    collectFileIdsDeep(value[k], out);
  });
}

function attachTempUrlsDeep(value, tempMap) {
  if (!value) return value;

  if (Array.isArray(value)) {
    return value.map((x) => attachTempUrlsDeep(x, tempMap));
  }

  if (typeof value !== "object") return value;

  const out = { ...value };
  const fileId = safeTrim(out.fileId || out.fileID);
  const info = fileId ? tempMap[fileId] : null;

  if (info && info.tempFileURL) {
    out.tempFileURL = info.tempFileURL;
    out.tempFileUrl = info.tempFileUrl;
    out.tempUrlStatus = info.tempUrlStatus;
    out.tempUrlError = info.tempUrlError;
  }

  Object.keys(out).forEach((k) => {
    out[k] = attachTempUrlsDeep(out[k], tempMap);
  });

  return out;
}

function attachSignatureTempUrl(agreement, tempMap) {
  if (!agreement || !agreement.signature) return agreement;

  const sig = agreement.signature || {};

  if (String(sig.type || "").trim() !== "cloudFileID") return agreement;

  const fileId = safeTrim(sig.value || sig.fileId || sig.fileID);
  const info = fileId ? tempMap[fileId] : null;

  if (!info || !info.tempFileURL) return agreement;

  return {
    ...agreement,
    signature: {
      ...sig,
      tempFileURL: info.tempFileURL,
      tempFileUrl: info.tempFileUrl,
      tempUrlStatus: info.tempUrlStatus,
      tempUrlError: info.tempUrlError
    },
    signatureTempFileURL: info.tempFileURL
  };
}

async function adminEventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;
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

  const res = await store.collection("events").orderBy("created_at", "desc").limit(500).get();

  const rows = (res.data || []).filter((ev) => ev && allowedRoles.includes(ev.role));

  const normalized = [];

  for (const ev of rows) {
    normalized.push(await autoCancelExpiredEntryPending(store, ev, requesterOpenid));
  }

  let list = normalized
    .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
  if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  if (q) {
    const bfIds = Array.from(
      new Set(list.map((ev) => safeTrim(ev.basicFormId)).filter(Boolean))
    );

    const bfById = new Map();

    if (bfIds.length > 0) {
      const BATCH = 20;

      for (let i = 0; i < bfIds.length; i += BATCH) {
        const chunk = bfIds.slice(i, i + BATCH);

        try {
          const r = await store.collection("basic_forms").where({ _id: store.command.in(chunk) }).get();

          (r.data || []).forEach((bf) => {
            if (bf && bf._id) {
              bfById.set(String(bf._id), bf);
            }
          });
        } catch (_) {
          for (const id of chunk) {
            try {
              const bf = await safeGetOneById(db, "basic_forms", id);

              if (bf && bf._id) {
                bfById.set(String(bf._id), bf);
              }
            } catch (_) {}
          }
        }
      }
    }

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
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(await findMe(db, requesterOpenid));
  const id = String((data && data.id) || "").trim();
  const requestedLang = safeTrim(data && data.lang) || "eng";

  if (!id) throw new Error("Missing id");

  const allowedRoles = getAllowedRolesForAdmin(me);

  let ev = await safeGetOneById(db, "events", id);

  if (!ev) return { ok: true, event: null };
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  ev = await autoCancelExpiredEntryPending(getStore(db), ev, requesterOpenid);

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

  const fileIds = [];

  collectFileIdsDeep(basicForm, fileIds);
  collectFileIdsDeep(safetyAgreement, fileIds);
  collectFileIdsDeep(exitForm, fileIds);

  const tempMap = await getTempUrlMapByFileIds(fileIds);

  basicForm = attachTempUrlsDeep(basicForm, tempMap);
  safetyAgreement = attachTempUrlsDeep(safetyAgreement, tempMap);
  safetyAgreement = attachSignatureTempUrl(safetyAgreement, tempMap);
  exitForm = attachTempUrlsDeep(exitForm, tempMap);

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
    const store = getStore(db);
    const r = await store.collection("events").where({ openid: ev.openid }).limit(500).get();
    const arr = r.data || [];

    rejectedCount = arr.filter((x) => String(x.status || "").includes("rejected")).length;
  } catch (_) {
    rejectedCount = 0;
  }

  let auditTrail = [];

  try {
    const store = getStore(db);
    const tr = await store.collection("event_records").where({ event_id: id }).limit(200).get();
    const raw = tr.data || [];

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
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));

  const id = String((data && data.id) || "").trim();
  const act = String((data && data.action) || "").trim();
  const noteInput = String((data && data.note) || "").trim();

  if (!id) throw new Error("Missing id");
  if (!(act === "approve" || act === "reject")) throw new Error("Invalid action");

  const allowedRoles = getAllowedRolesForAdmin(me);

  let ev = await safeGetOneById(db, "events", id);

  if (!ev) throw new Error("Event not found");
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  ev = await autoCancelExpiredEntryPending(store, ev, requesterOpenid);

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

  await store.collection("events").doc(id).update({ data: updateData });

  if (isExit && writeNoteRecord) {
    await store.collection("event_records").add({
      data: {
        _id: genId("er"),
        event_id: id,
        ts: tnow,
        created_at: tnow,
        actor: requesterOpenid,
        action: "admin_exit_note",
        msg: "ADMIN_EXIT_NOTE: updated"
      }
    });
  }

  await store.collection("event_records").add({
    data: {
      _id: genId("er"),
      event_id: id,
      ts: tnow,
      created_at: tnow,
      actor: requesterOpenid,
      action: act,
      msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
    }
  });

  try {
    const count = await store.collection("event_records").count();
    const total = Number((count && count.total) || 0);

    if (total > DB_CAP.event_records) {
      const overflow = total - DB_CAP.event_records;

      if (overflow > 0) {
        const oldest = await store.collection("event_records").orderBy("created_at", "asc").limit(overflow).get();
        const rows = oldest.data || [];

        for (const row of rows) {
          if (!row || !row._id) continue;

          try {
            await store.collection("event_records").doc(row._id).remove();
          } catch (_) {}
        }
      }
    }
  } catch (_) {}

  return { ok: true, status: nextStatus };
}

module.exports = {
  adminEventsList,
  adminEventGetDetail,
  adminEventReview
};