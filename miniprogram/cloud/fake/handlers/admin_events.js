// miniprogram/cloud/fake/handlers/admin_events.js
import { TAB_STATUS, DB_CAP } from "../constants";
import { now, resolveAllowedRolesForAdmin, requireAdmin } from "../utils";
import { genId } from "../db";

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function normLower(v) {
  return safeTrim(v).toLowerCase();
}

// ✅ basic_form plate 相容：新 schema 用 plate；舊 schema 用 plateProvince + plateNumber
function pickPlateFromBasicForm(form) {
  const f = form || {};

  // new: single field
  const p = safeTrim(f.plate);
  if (p) return p;

  // legacy: split fields
  const p1 = safeTrim(f.plateProvince);
  const p2 = safeTrim(f.plateNumber);
  const joined = safeTrim(`${p1}${p2}`);
  if (joined) return joined;

  // legacy fallback keys (if any)
  const p3 = safeTrim(f.plateNumberFull);
  if (p3) return p3;

  return "";
}

// ✅ 用 q 過濾：包含 basic_form 的 name/phone/plate + eventId + event.personName/plateNumber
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

/* =========================
 * ✅ visitor list helpers
 * ========================= */
function getLatestBasicFormByOpenid(db) {
  const map = {};
  (db.basic_forms || []).forEach((bf) => {
    if (!bf) return;
    const oid = safeTrim(bf.openid);
    if (!oid) return;

    const ts = Number(bf.updated_at || bf.created_at || 0);
    const prev = map[oid];
    const prevTs = prev ? Number(prev.updated_at || prev.created_at || 0) : 0;

    if (!prev || ts >= prevTs) map[oid] = bf;
  });
  return map;
}

function getVisitorListMap(db) {
  const map = {};
  (db.visitor_lists || []).forEach((r) => {
    if (!r) return;
    const pk = safeTrim(r.personKey);
    if (!pk) return;
    map[pk] = r;
  });
  return map;
}

function resolvePersonKey(ev, basicForm) {
  const f = (basicForm && (basicForm.form || basicForm.data || basicForm)) || {};
  const phone = safeTrim(f.phone) || safeTrim(f.mobile) || safeTrim(f.tel);
  return phone || safeTrim(ev.openid) || safeTrim(ev._openid) || "unknown";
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

/* =========================
 * ✅ safety agreement helpers
 * ========================= */

function filePresent(f) {
  const ff = f || {};
  return !!safeTrim(ff.fileId || ff.fileID || ff.localPath || ff.localFilePath);
}

function pickFirstLex(langs) {
  const arr = (langs || []).map((x) => safeTrim(x)).filter(Boolean);
  arr.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  return arr[0] || "";
}

function pickSafetyFile(ver, lang) {
  const files = (ver && ver.filesByLang) || {};
  const want = safeTrim(lang);
  const def = safeTrim(ver && ver.defaultLang);

  if (want && filePresent(files[want])) return { langUsed: want, file: files[want] };
  if (def && filePresent(files[def])) return { langUsed: def, file: files[def] };
  if (filePresent(files.eng)) return { langUsed: "eng", file: files.eng };

  const exist = Object.keys(files).filter((k) => filePresent(files[k]));
  const first = pickFirstLex(exist);
  if (first && filePresent(files[first])) return { langUsed: first, file: files[first] };

  return { langUsed: want || def || "eng", file: {} };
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

function resolveSafetyDocsSnapshot(db, snapshot, requestedLang) {
  const list = Array.isArray(snapshot) ? snapshot : [];
  if (!list.length) return [];

  const verMap = new Map();
  (db.safety_doc_versions || []).forEach((v) => {
    if (v && v._id) verMap.set(String(v._id), v);
  });

  const docMap = new Map();
  (db.safety_docs || []).forEach((d) => {
    if (d && d._id) docMap.set(String(d._id), d);
  });

  const wantLang = safeTrim(requestedLang);

  return list.map((item) => {
    const docId = safeTrim(item && item.docId);
    const versionId = safeTrim(item && item.versionId);

    const doc = docMap.get(docId) || null;
    const ver = verMap.get(versionId) || null;

    const picked = pickSafetyFile(ver, wantLang);
    const file = picked.file || {};
    const langUsed = picked.langUsed || wantLang || safeTrim(ver && ver.defaultLang) || "eng";
    const title = pickSafetyTitle(doc, ver, wantLang, langUsed);

    return {
      docId,
      versionId,
      lang: langUsed,
      langUsed,
      title: title || "",
      fileId: safeTrim(file.fileId || file.fileID),
      fileName: safeTrim(file.fileName),
      fileHash: safeTrim(file.fileHash),
      localPath: safeTrim(file.localPath || file.localFilePath || "")
    };
  }).filter((x) => x.docId && x.versionId);
}

export async function adminEventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const payload = data || {};
  const tab = String(payload.tab || payload.statusGroup || "pending");
  const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
  const cursor = Math.max(0, Number(payload.cursor || 0));

  const startTime = payload.startTime ? Number(payload.startTime) : null;
  const endTime = payload.endTime ? Number(payload.endTime) : null;
  const q = safeTrim(payload.q || "");

  const allowedRoles = resolveAllowedRolesForAdmin(me);
  const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

  let list = (db.events || [])
    .filter((ev) => ev && allowedRoles.includes(ev.role))
    .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
  if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  if (q) {
    const bfById = new Map();
    (db.basic_forms || []).forEach((bf) => {
      if (bf && bf._id) bfById.set(String(bf._id), bf);
    });

    list = list.filter((ev) => {
      const bf = bfById.get(String(ev.basicFormId || "")) || null;
      return matchByQ({ ev, basicForm: bf, q });
    });
  }

  const basicByOpenid = getLatestBasicFormByOpenid(db);
  const listMap = getVisitorListMap(db);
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

export async function adminEventGetDetail(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const me = requireAdmin(db, requesterOpenid);
  const id = String((data && data.id) || "").trim();
  const requestedLang = safeTrim(data && data.lang) || "eng";
  if (!id) throw new Error("Missing id");

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const ev = (db.events || []).find((x) => x && x._id === id);
  if (!ev) return { ok: true, event: null };

  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const basicForm = (db.basic_forms || []).find((x) => x && x._id === ev.basicFormId) || null;

  let safetyAgreement =
    (db.safety_agreements || []).find((x) => x && x._id === ev.safetyAgreementId) || null;

  if (safetyAgreement) {
    safetyAgreement = {
      ...safetyAgreement,
      resolvedDocs: resolveSafetyDocsSnapshot(
        db,
        safetyAgreement.docsSnapshot || [],
        requestedLang
      )
    };
  }

  const exitForm = ev.exitFormId
    ? (db.exit_forms || []).find((x) => x && x._id === ev.exitFormId) || null
    : null;

  const adminMeta = {
    reviewedBy: ev.reviewed_by || "",
    reviewNote: ev.review_note || "",
    violationCount: Number(ev.violation_count || 0),
    hasRecord: !!ev.has_record
  };

  const sameUser = (db.events || []).filter((x) => x && x.openid === ev.openid);

  const totalByPlate = String(ev.plateNumber || "").trim()
    ? (db.events || []).filter(
        (x) =>
          x &&
          String(x.plateNumber || "") === String(ev.plateNumber || "") &&
          String(ev.plateNumber || "").trim() !== ""
      ).length
    : 0;

  const rejectedCount = sameUser.filter((x) => String(x.status || "").includes("rejected")).length;

  const rawTrail = (db.event_records || []).filter((r) => r && r.event_id === id);
  let auditTrail = [];

  if (rawTrail.length > 0) {
    auditTrail = rawTrail
      .map((r) => ({
        ts: r.ts || r.created_at || now(),
        msg: r.msg || r.action || "Updated"
      }))
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
  } else {
    auditTrail = [
      {
        ts: ev.created_at || now(),
        msg: "Created / submitted"
      }
    ];
  }

  const history = {
    totalByUser: sameUser.length,
    totalByPlate,
    rejectedCount,
    auditTrail
  };

  const exitNote = String(ev.exitNote || "");

  const basicByOpenid = getLatestBasicFormByOpenid(db);
  const listMap = getVisitorListMap(db);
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

export async function adminEventReview(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const id = String((data && data.id) || "").trim();
  const act = String((data && data.action) || "").trim();
  const noteInput = String((data && data.note) || "").trim();

  if (!id) throw new Error("Missing id");
  if (!(act === "approve" || act === "reject")) throw new Error("Invalid action");

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const ev = (db.events || []).find((x) => x && x._id === id);
  if (!ev) throw new Error("Event not found");
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const st = String(ev.status || "entry_pending");
  if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
    throw new Error("This event cannot be reviewed");
  }

  const isExit = st === "exit_pending";
  const role = String(ev.role || "");
  const isSupplierOrVisitor = role === "supplier" || role === "visitor";

  if (isExit && act === "approve" && isSupplierOrVisitor) {
    if (!noteInput) throw new Error("Exit note is required before approving this exit request");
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

  let writeNoteRecord = false;
  if (isExit && noteInput) {
    if (String(ev.exitNote || "") !== noteInput) writeNoteRecord = true;
    ev.exitNote = noteInput;
  }

  if (act === "approve" && !isExit) {
    if (!ev.entryApprovedAt && !ev.entry_approved_at) {
      ev.entryApprovedAt = tnow;
    }
  }

  if (act === "approve" && isExit) {
    if (!ev.exitApprovedAt && !ev.exit_approved_at) {
      ev.exitApprovedAt = tnow;
    }
    if (!ev.entryApprovedAt && !ev.entry_approved_at) {
      ev.entryApprovedAt = Number(ev.updated_at || ev.created_at || tnow);
    }
  }

  ev.status = nextStatus;
  ev.updated_at = tnow;
  ev.reviewed_by = requesterOpenid;

  db.event_records = db.event_records || [];

  if (isExit && writeNoteRecord) {
    db.event_records.unshift({
      _id: genId("er"),
      event_id: id,
      ts: tnow,
      created_at: tnow,
      actor: requesterOpenid,
      action: "admin_exit_note",
      msg: "ADMIN_EXIT_NOTE: updated"
    });
  }

  db.event_records.unshift({
    _id: genId("er"),
    event_id: id,
    ts: tnow,
    created_at: tnow,
    actor: requesterOpenid,
    action: act,
    msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
  });

  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true, status: nextStatus };
}
