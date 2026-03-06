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
 * ✅ NEW: visitor list helpers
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

export async function adminEventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const payload = data || {};
  const tab = String(payload.tab || payload.statusGroup || "pending");
  const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
  const cursor = Math.max(0, Number(payload.cursor || 0));

  // ✅ 日期範圍（你前端送的是 startTime/endTime；是「日」的 00:00~23:59:59.999 轉成 ms）
  const startTime = payload.startTime ? Number(payload.startTime) : null;
  const endTime = payload.endTime ? Number(payload.endTime) : null;

  // ✅ 關鍵字（name/phone/plate/eventId）
  const q = safeTrim(payload.q || "");

  const allowedRoles = resolveAllowedRolesForAdmin(me);
  const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

  // 1) 先用 role/status/date 篩選（這些不用 basic_forms 就能做）
  let list = (db.events || [])
    .filter((ev) => ev && allowedRoles.includes(ev.role))
    .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
  if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

  // 2) 排序（維持你原本：新到舊）
  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  // 3) q 過濾（需要 basic_forms）
  //    ✅ 這裡刻意放在排序後、分頁前，確保 cursor/hasMore 對「過濾後」結果一致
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

  // ✅ NEW: 將 visitor list status 掛到每筆 event
  const basicByOpenid = getLatestBasicFormByOpenid(db);
  const listMap = getVisitorListMap(db);
  list = list.map((ev) => attachVisitorListStatusToEvent(db, ev, basicByOpenid, listMap));

  // 4) 分頁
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
  if (!id) throw new Error("Missing id");

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const ev = (db.events || []).find((x) => x && x._id === id);
  if (!ev) return { ok: true, event: null };

  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const basicForm = (db.basic_forms || []).find((x) => x && x._id === ev.basicFormId) || null;
  const safetyAgreement =
    (db.safety_agreements || []).find((x) => x && x._id === ev.safetyAgreementId) || null;

  // ✅ real: exitForm 不限 role（只要有 exitFormId 就抓）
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

  // ✅ real: auditTrail 取 event_records 並依 ts 升冪排序；沒有就 fallback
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

  // ✅ real: exitNote 直接回傳字串
  const exitNote = String(ev.exitNote || "");

  // ✅ NEW: 單筆 detail 也掛上 visitor list status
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

  // ✅ real: ONLY require note when approving EXIT for supplier/visitor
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

  // ✅ real: update payload
  let writeNoteRecord = false;
  if (isExit && noteInput) {
    if (String(ev.exitNote || "") !== noteInput) writeNoteRecord = true;
    ev.exitNote = noteInput;
  }

  // ✅ real: approved timestamps only on approve AND only if missing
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

  // ✅ real: optional record for note updates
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

  // review record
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
