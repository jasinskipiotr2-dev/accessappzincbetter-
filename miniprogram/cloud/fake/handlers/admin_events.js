// miniprogram/cloud/fake/handlers/admin_events.js
import { TAB_STATUS, DB_CAP } from "../constants";
import {
  now,
  resolveAllowedRolesForAdmin,
  requireAdmin,
  deriveNamePlate
} from "../utils";
import { genId } from "../db";

export async function adminEventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const payload = data || {};
  const tab = String(payload.tab || payload.statusGroup || "pending");
  const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
  const cursor = Math.max(0, Number(payload.cursor || 0));

  const startTime = payload.startTime ? Number(payload.startTime) : null;
  const endTime = payload.endTime ? Number(payload.endTime) : null;

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

  let list = (db.events || [])
    .filter(ev => allowedRoles.includes(ev.role))
    .filter(ev => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) list = list.filter(ev => Number(ev.created_at || 0) >= startTime);
  if (endTime !== null) list = list.filter(ev => Number(ev.created_at || 0) <= endTime);

  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  const slice = list.slice(cursor, cursor + limit);

  const events = slice.map(ev => {
    if (ev.personName || ev.plateNumber) return ev;

    const bf = (db.basic_forms || []).find(x => x._id === ev.basicFormId);
    const np = deriveNamePlate(ev.role, (bf && bf.form) || {});
    return {
      ...ev,
      personName: ev.personName || np.name,
      plateNumber: ev.plateNumber || np.plate
    };
  });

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

  const ev = (db.events || []).find(x => x._id === id);
  if (!ev) return { ok: true, event: null };

  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const basicForm = (db.basic_forms || []).find(x => x._id === ev.basicFormId) || null;
  const safetyAgreement = (db.safety_agreements || []).find(x => x._id === ev.safetyAgreementId) || null;

  const adminMeta = {
    reviewedBy: ev.reviewed_by || "",
    reviewNote: ev.review_note || "",
    violationCount: Number(ev.violation_count || 0),
    hasRecord: !!ev.has_record
  };

  const sameUser = (db.events || []).filter(x => x.openid === ev.openid);
  const samePlate = (db.events || []).filter(x =>
    String(x.plateNumber || "") === String(ev.plateNumber || "") && String(ev.plateNumber || "").trim() !== ""
  );
  const rejectedCount = sameUser.filter(x => String(x.status || "").includes("rejected")).length;

  const rawTrail = (db.event_records || []).filter(r => r && r.event_id === id);
  const auditTrail = (rawTrail.length > 0)
    ? rawTrail.map(r => ({
        ts: r.ts || r.created_at || now(),
        msg: r.msg || r.action || "Updated"
      }))
    : [{
        ts: ev.created_at || now(),
        msg: "Created / submitted"
      }];

  const history = {
    totalByUser: sameUser.length,
    totalByPlate: samePlate.length,
    rejectedCount,
    auditTrail
  };

  const exitForm = (ev.role === "logistics" && ev.exitFormId)
    ? ((db.exit_forms || []).find(x => x._id === ev.exitFormId) || null)
    : null;

  // ✅ NEW: admin exit note (mainly for supplier/visitor in exit_pending)
  const exitNote = String(ev.exitNote || "");

  return {
    ok: true,
    event: ev,
    basicForm,
    safetyAgreement,
    exitForm,
    exitNote,
    adminMeta,
    history
  };
}

// ✅ NEW: admin saves exit note (for supplier/visitor, and allowed also for logistics)
export async function adminExitNoteSave(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const id = String((data && data.id) || "").trim();
  const note = String((data && data.note) || "").trim();

  if (!id) throw new Error("Missing id");

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const ev = (db.events || []).find(x => x._id === id);
  if (!ev) throw new Error("Event not found");
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const st = String(ev.status || "");
  if (st !== "exit_pending") throw new Error("Exit note can only be edited in exit_pending");

  // supplier/visitor: must provide note
  if ((ev.role === "supplier" || ev.role === "visitor") && !note) {
    throw new Error("Exit note is required for supplier/visitor");
  }

  ev.exitNote = note;
  ev.updated_at = now();

  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: genId("er"),
    event_id: id,
    ts: now(),
    created_at: now(),
    actor: requesterOpenid,
    action: "admin_exit_note",
    msg: "ADMIN_EXIT_NOTE: updated"
  });
  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true };
}

export async function adminEventReview(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);

  const id = String((data && data.id) || "").trim();
  const action = String((data && data.action) || "").trim();
  const noteInput = String((data && data.note) || "").trim();
  if (!id) throw new Error("Missing id");
  if (!(action === "approve" || action === "reject")) throw new Error("Invalid action");

  const allowedRoles = resolveAllowedRolesForAdmin(me);

  const ev = (db.events || []).find(x => x._id === id);
  if (!ev) throw new Error("Event not found");
  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const st = String(ev.status || "entry_pending");
  if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
    throw new Error("This event cannot be reviewed");
  }

  const isExit = (st === "exit_pending");
  const isSupplierOrVisitor = (ev.role === "supplier" || ev.role === "visitor");

  // ✅ ONLY require note when approving exit for supplier/visitor
  if (isExit && action === "approve" && isSupplierOrVisitor) {
    if (!noteInput) throw new Error("Exit note is required for supplier/visitor before approving exit");
  }

  // ✅ store note into event in exit flow (optional on reject)
  let wroteNote = false;
  if (isExit && noteInput) {
    if (String(ev.exitNote || "") !== noteInput) wroteNote = true;
    ev.exitNote = noteInput;
  }

  const nextStatus = (action === "approve")
    ? (isExit ? "exit_approved" : "entry_approved")
    : (isExit ? "exit_rejected" : "entry_rejected");

  const tnow = now();

  // ✅ record approved timestamps
  // approve entry: set entryApprovedAt
  if (!isExit && action === "approve") {
    if (!ev.entryApprovedAt && !ev.entry_approved_at) {
      ev.entryApprovedAt = tnow;
    }
  }
  
  // approve exit: set exitApprovedAt
  if (isExit && action === "approve") {
    if (!ev.exitApprovedAt && !ev.exit_approved_at) {
      ev.exitApprovedAt = tnow;
    }
  }

  ev.status = nextStatus;
  ev.updated_at = now();
  ev.reviewed_by = requesterOpenid;

  // ✅ NEW: store approve timestamps
  if (action === "approve") {
    if (!isExit) {
      ev.entryApprovedAt = now();
    } else {
      ev.exitApprovedAt = now();
    }
  }

  db.event_records = db.event_records || [];

  if (isExit && wroteNote) {
    db.event_records.unshift({
      _id: genId("er"),
      event_id: id,
      ts: now(),
      created_at: now(),
      actor: requesterOpenid,
      action: "admin_exit_note",
      msg: "ADMIN_EXIT_NOTE: updated"
    });
  }

  db.event_records.unshift({
    _id: genId("er"),
    event_id: id,
    ts: now(),
    created_at: now(),
    actor: requesterOpenid,
    action,
    msg: `${action.toUpperCase()}: ${st} -> ${nextStatus}`
  });

  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true, status: nextStatus };
}
