// cloudfunctions/app/index.js
const cloud = require("wx-server-sdk");
const { PDFDocument, StandardFonts } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

const ALLOWED_ROLES = ["logistics", "supplier", "visitor"];

function now() {
  return Date.now();
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map((s) => String(s).trim()).filter(Boolean);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function requireRole(role) {
  assert(ALLOWED_ROLES.includes(role), "Invalid role");
}

function deriveNamePlate(role, form) {
  const f = form || {};
  if (role === "logistics") {
    const name = String(f.driverName || f.name || "").trim();
    const plate = String(
      f.plateNumberFull ||
        ((f.plateProvince || "") + (f.plateNumber || "")) ||
        f.plateNumber ||
        ""
    ).trim();
    return { name, plate };
  }

  const name = String(f.name || "").trim();
  const plate = String(f.plateNumberFull || f.plateNumber || f.plate || "").trim();
  return { name, plate };
}

// -------------------------
// Admin auth helpers
// -------------------------
async function findMe(openid) {
  const res = await db
    .collection("admin_users")
    .where({ openid, status: "active" })
    .limit(1)
    .get();
  return (res.data && res.data[0]) || null;
}

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  if (requesterRole === ROLE.SENIOR) return targetRole === ROLE.ADMIN;
  return false;
}

function requireAdmin(me) {
  if (!me) throw new Error("Permission denied");
  return me;
}

function requireAdminManage(me) {
  const scopes = me.scopes || [];
  if (!scopes.includes("admin_manage")) throw new Error("Permission denied");
}

function getAllowedRolesForAdmin(me) {
  let allowedRoles = ["logistics", "supplier", "visitor"];
  if (me.role === ROLE.ADMIN) {
    allowedRoles = allowedRoles.filter((r) => (me.scopes || []).includes(r));
    if (allowedRoles.length === 0) throw new Error("Permission denied");
  }
  return allowedRoles;
}

async function safeGetOneById(collection, id) {
  try {
    const r = await db.collection(collection).doc(id).get();
    return r.data || null;
  } catch (e) {
    // collection not exist / doc not exist -> null
    return null;
  }
}

async function safeCountEventsBy(filter) {
  try {
    const r = await db.collection("events").where(filter).count();
    return (r && r.total) || 0;
  } catch (e) {
    return 0;
  }
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  const action = String(event?.name || "").trim();
  const data = event?.data || {};

  try {
    switch (action) {
      // -------------------------
      // Auth
      // -------------------------
      case "authLogin": {
        try {
          const me = await findMe(openid);
          if (me) return { openid, isAdmin: true, role: me.role, scopes: me.scopes || [] };
          return { openid, isAdmin: false, role: ROLE.USER, scopes: [] };
        } catch (e) {
          const msg = String((e && (e.errMsg || e.message)) || "");
          console.error("[authLogin] error:", e);

          if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
            return { openid, isAdmin: false, role: ROLE.USER, scopes: [] };
          }
          throw e;
        }
      }

      // -------------------------
      // Basic Form
      // -------------------------
      case "basicSubmit": {
        const role = String(data.role || "").trim();
        requireRole(role);

        const form = data.form || {};
        assert(typeof form === "object", "Invalid form");

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          form
        };

        const r = await db.collection("basic_forms").add({ data: record });
        return { ok: true, id: r._id };
      }

      case "basicGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("basic_forms", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Basic form not found");
        return { ok: true, basicForm: doc };
      }

      // -------------------------
      // Safety Rules Content (configs)
      // -------------------------
      case "safetyGetContent": {
        const lang = String(data.lang || "").trim() || "eng";
        const cfg = await safeGetOneById("safety_rules", "default");
        const text = cfg ? String(cfg[lang] || "").trim() : "";
        return { ok: true, text };
      }

      // -------------------------
      // Safety Agreement
      // -------------------------
      case "safetySubmit": {
        const role = String(data.role || "").trim();
        requireRole(role);

        // ✅ 相容 fake 的 localTempPath，也支援未來的 cloud fileID
        const signatureLocalPath = String(data.signatureLocalPath || "").trim();
        const signatureFileId = String(data.signatureFileId || "").trim();

        assert(signatureLocalPath || signatureFileId, "Missing signature");

        const signature = signatureFileId
          ? { type: "cloudFileID", value: signatureFileId }
          : { type: "localTempPath", value: signatureLocalPath };

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          agree: true,
          rulesText: String(data.rulesText || ""),
          signature
        };

        const r = await db.collection("safety_agreements").add({ data: record });
        return { ok: true, id: r._id };
      }

      case "safetyGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("safety_agreements", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Safety agreement not found");
        return { ok: true, safetyAgreement: doc };
      }

      // -------------------------
      // Events (client history)
      // -------------------------
      case "eventCreate": {
        const role = String(data.role || "").trim();
        const basicFormId = String(data.basicFormId || "").trim();
        const safetyAgreementId = String(data.safetyAgreementId || "").trim();
        requireRole(role);
        assert(basicFormId && safetyAgreementId, "Missing basicFormId or safetyAgreementId");

        const bf = await safeGetOneById("basic_forms", basicFormId);
        if (!bf || bf.openid !== openid || bf.role !== role) throw new Error("Basic form not found");

        const sa = await safeGetOneById("safety_agreements", safetyAgreementId);
        if (!sa) throw new Error("Safety agreement id does not exist");
        if (sa.openid !== openid) throw new Error("Safety agreement openid mismatch");
        if (sa.role !== role) throw new Error(`Safety agreement role mismatch: expected ${role}, got ${sa.role}`);

        const np = deriveNamePlate(role, bf.form || {});
        const summary =
          bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
            ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
            : "";

        const ev = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          status: "entry_pending",
          basicFormId,
          safetyAgreementId,
          personName: np.name,
          plateNumber: np.plate,
          summary
        };

        const r = await db.collection("events").add({ data: ev });

        await db.collection("event_records").add({
          data: {
            event_id: r._id,
            ts: ev.created_at,
            created_at: ev.created_at,
            actor: openid,
            action: "create",
            msg: "Created / submitted"
          }
        });

        return { ok: true, id: r._id };
      }

      case "eventsList": {
        const role = String(data.role || "").trim();
        requireRole(role);

        const res = await db
          .collection("events")
          .where({ openid, role })
          .orderBy("created_at", "desc")
          .limit(200)
          .get();

        return { ok: true, events: res.data || [] };
      }

      case "eventGet": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        return { ok: true, event: ev };
      }

      case "eventResubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const basicFormId = String(data.basicFormId || "").trim();
        const safetyAgreementId = String(data.safetyAgreementId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");
        assert(basicFormId && safetyAgreementId, "Missing basicFormId or safetyAgreementId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        if (String(ev.status || "") !== "entry_rejected") throw new Error("Resubmit is only allowed when entry is rejected");

        const bf = await safeGetOneById("basic_forms", basicFormId);
        if (!bf || bf.openid !== openid || bf.role !== role) throw new Error("Basic form not found");

        const sa = await safeGetOneById("safety_agreements", safetyAgreementId);
        if (!sa || sa.openid !== openid || sa.role !== role) throw new Error("Safety agreement not found");

        const np = deriveNamePlate(role, bf.form || {});
        const summary =
          bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
            ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
            : (ev.summary || "");

        await db.collection("events").doc(eventId).update({
          data: {
            updated_at: now(),
            status: "entry_pending",
            basicFormId,
            safetyAgreementId,
            personName: np.name,
            plateNumber: np.plate,
            summary
          }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "resubmit",
            msg: "RESUBMIT: entry_rejected -> entry_pending"
          }
        });

        return { ok: true };
      }

      case "eventCancel": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
          throw new Error("This event cannot be cancelled");
        }

        await db.collection("events").doc(eventId).update({
          data: { status: "cancelled", updated_at: now() }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "cancel",
            msg: `CANCEL: ${st} -> cancelled`
          }
        });

        return { ok: true };
      }

      // -------------------------
      // Exit form (logistics only)
      // -------------------------
      case "exitFormSubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const form = data.form || {};
        requireRole(role);
        assert(eventId, "Missing eventId");
        if (role !== "logistics") throw new Error("Exit form not required for this role");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "entry_approved" || st === "exit_rejected")) {
          throw new Error("Exit form cannot be edited in current status");
        }

        const record = {
          created_at: now(),
          updated_at: now(),
          openid,
          role,
          eventId,
          form
        };

        const r = await db.collection("exit_forms").add({ data: record });

        await db.collection("events").doc(eventId).update({
          data: { exitFormId: r._id, updated_at: now() }
        });

        return { ok: true, id: r._id };
      }

      case "exitFormGet": {
        const role = String(data.role || "").trim();
        const id = String(data.id || "").trim();
        requireRole(role);
        assert(id, "Missing id");

        const doc = await safeGetOneById("exit_forms", id);
        if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Exit form not found");
        return { ok: true, exitForm: doc };
      }

      case "eventExitSubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const exitFormId = String(data.exitFormId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        if (String(ev.status || "") !== "entry_approved") throw new Error("Exit submit not allowed");

        if (role === "logistics") {
          assert(exitFormId, "Missing exitFormId");
          const xf = await safeGetOneById("exit_forms", exitFormId);
          if (!xf || xf.openid !== openid || xf.role !== role) throw new Error("Exit form not found");
          await db.collection("events").doc(eventId).update({
            data: { exitFormId, status: "exit_pending", updated_at: now() }
          });
        } else {
          await db.collection("events").doc(eventId).update({
            data: { status: "exit_pending", updated_at: now() }
          });
        }

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_submit",
            msg: "EXIT_SUBMIT: entry_approved -> exit_pending"
          }
        });

        return { ok: true, status: "exit_pending" };
      }

      case "eventExitResubmit": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        const exitFormId = String(data.exitFormId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");
        if (String(ev.status || "") !== "exit_rejected") throw new Error("Exit resubmit not allowed");

        if (role === "logistics") {
          assert(exitFormId, "Missing exitFormId");
          const xf = await safeGetOneById("exit_forms", exitFormId);
          if (!xf || xf.openid !== openid || xf.role !== role) throw new Error("Exit form not found");
          await db.collection("events").doc(eventId).update({
            data: { exitFormId, status: "exit_pending", updated_at: now() }
          });
        } else {
          await db.collection("events").doc(eventId).update({
            data: { status: "exit_pending", updated_at: now() }
          });
        }

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_resubmit",
            msg: "EXIT_RESUBMIT: exit_rejected -> exit_pending"
          }
        });

        return { ok: true, status: "exit_pending" };
      }

      case "eventExitCancel": {
        const role = String(data.role || "").trim();
        const eventId = String(data.eventId || "").trim();
        requireRole(role);
        assert(eventId, "Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

        const st = String(ev.status || "");
        if (!(st === "exit_pending" || st === "exit_rejected")) throw new Error("Exit cancel not allowed");

        await db.collection("events").doc(eventId).update({
          data: { status: "entry_approved", updated_at: now() }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "exit_cancel",
            msg: `EXIT_CANCEL: ${st} -> entry_approved`
          }
        });

        return { ok: true, status: "entry_approved" };
      }

      // -------------------------
      // Admin: events list/detail/review  (✅ 對齊 fake)
      // -------------------------
      case "adminEventsList": {
        const me = requireAdmin(await findMe(openid));

        const payload = data || {};
        const tab = String(payload.tab || payload.statusGroup || "pending");
        const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
        const cursor = Math.max(0, Number(payload.cursor || 0));

        const startTime = payload.startTime ? Number(payload.startTime) : null;
        const endTime = payload.endTime ? Number(payload.endTime) : null;

        const allowedRoles = getAllowedRolesForAdmin(me);

        const TAB_STATUS = {
          pending: ["entry_pending", "exit_pending", "submitted"],
          approved: ["entry_approved", "exit_approved"],
          rejected: ["entry_rejected", "exit_rejected"],
          cancelled: ["cancelled"]
        };
        const statusSet = TAB_STATUS[tab] || TAB_STATUS.pending;

        // ⚠️ 云数据库 where 不支持 in(list) 的通用写法，这里用取回后 filter（limit + 分页用 cursor 做）
        // 若你未来数据量大，再做“按 status 分多次查询再 merge”的优化。
        let res = await db
          .collection("events")
          .orderBy("created_at", "desc")
          .limit(500)
          .get();

        let list = (res.data || [])
          .filter((ev) => allowedRoles.includes(ev.role))
          .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

        if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
        if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

        // 已经 desc 了，但为安全再 sort
        list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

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

      case "adminEventGetDetail": {
        const me = requireAdmin(await findMe(openid));
        const id = String((data && data.id) || "").trim();
        if (!id) throw new Error("Missing id");

        const allowedRoles = getAllowedRolesForAdmin(me);

        const ev = await safeGetOneById("events", id);
        if (!ev) return { ok: true, event: null };

        if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

        const basicForm = ev.basicFormId ? await safeGetOneById("basic_forms", ev.basicFormId) : null;
        const safetyAgreement = ev.safetyAgreementId ? await safeGetOneById("safety_agreements", ev.safetyAgreementId) : null;
        const exitForm = ev.exitFormId ? await safeGetOneById("exit_forms", ev.exitFormId) : null;

        const adminMeta = {
          reviewedBy: ev.reviewed_by || "",
          reviewNote: ev.review_note || "",
          violationCount: Number(ev.violation_count || 0),
          hasRecord: !!ev.has_record
        };

        const totalByUser = await safeCountEventsBy({ openid: ev.openid });
        const totalByPlate = ev.plateNumber
          ? await safeCountEventsBy({ plateNumber: ev.plateNumber })
          : 0;

        // rejectedCount（简化：取回近 500 笔同 user 再统计）
        let rejectedCount = 0;
        try {
          const r = await db
            .collection("events")
            .where({ openid: ev.openid })
            .limit(500)
            .get();
          const arr = r.data || [];
          rejectedCount = arr.filter((x) => String(x.status || "").includes("rejected")).length;
        } catch (e) {
          rejectedCount = 0;
        }

        // audit trail
        let auditTrail = [];
        try {
          const tr = await db.collection("event_records").where({ event_id: id }).limit(200).get();
          const raw = tr.data || [];
          if (raw.length > 0) {
            auditTrail = raw
              .map((r) => ({
                ts: r.ts || r.created_at || now(),
                msg: r.msg || r.action || "Updated"
              }))
              .sort((a, b) => (a.ts || 0) - (b.ts || 0));
          }
        } catch (e) {
          auditTrail = [];
        }

        if (auditTrail.length === 0) {
          auditTrail = [{
            ts: ev.created_at || now(),
            msg: "Created / submitted"
          }];
        }

        const history = {
          totalByUser,
          totalByPlate,
          rejectedCount,
          auditTrail
        };

        // ✅ NEW: admin exit note (for supplier/visitor mainly)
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

      case "adminEventReview": {
        const me = requireAdmin(await findMe(openid));
      
        const id = String((data && data.id) || "").trim();
        const act = String((data && data.action) || "").trim();
        const noteInput = String((data && data.note) || "").trim();
      
        if (!id) throw new Error("Missing id");
        if (!(act === "approve" || act === "reject")) throw new Error("Invalid action");
      
        const allowedRoles = getAllowedRolesForAdmin(me);
      
        const ev = await safeGetOneById("events", id);
        if (!ev) throw new Error("Event not found");
        if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");
      
        const st = String(ev.status || "entry_pending");
        if (!(st === "entry_pending" || st === "exit_pending" || st === "submitted")) {
          throw new Error("This event cannot be reviewed");
        }
      
        const isExit = (st === "exit_pending");
        const role = String(ev.role || "");
        const isSupplierOrVisitor = (role === "supplier" || role === "visitor");
      
        // ✅ align with frontend: ONLY require note when approving EXIT for supplier/visitor
        if (isExit && act === "approve" && isSupplierOrVisitor) {
          if (!noteInput) throw new Error("Exit note is required before approving this exit request");
        }
      
        const nextStatus =
          act === "approve"
            ? (isExit ? "exit_approved" : "entry_approved")
            : (isExit ? "exit_rejected" : "entry_rejected");
      
        const updateData = {
          status: nextStatus,
          updated_at: now(),
          reviewed_by: openid
        };
      
        // ✅ save exit note only in exit flow AND when provided
        // - approve exit supplier/visitor: noteInput must exist -> will be stored
        // - reject exit: store only if admin typed something (optional)
        let writeNoteRecord = false;
        if (isExit && noteInput) {
          updateData.exitNote = noteInput;
          if (String(ev.exitNote || "") !== noteInput) writeNoteRecord = true;
        }
      
        await db.collection("events").doc(id).update({ data: updateData });
      
        // ✅ optional record for note updates
        if (isExit && writeNoteRecord) {
          await db.collection("event_records").add({
            data: {
              event_id: id,
              ts: now(),
              created_at: now(),
              actor: openid,
              action: "admin_exit_note",
              msg: "ADMIN_EXIT_NOTE: updated"
            }
          });
        }
      
        // review record
        await db.collection("event_records").add({
          data: {
            event_id: id,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: act,
            msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
          }
        });
      
        return { ok: true, status: nextStatus };
      }

      // -------------------------
      // Admin management (你原本)
      // -------------------------
      case "adminListUsers": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        let res = await db.collection("admin_users").limit(200).get();
        let users = res.data || [];

        if (me.role === ROLE.SENIOR) {
          users = users.filter((u) => u.role === ROLE.ADMIN || u.openid === me.openid);
        }
        return { users };
      }

      case "adminCreateUser": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const newUser = (data && data.newUser) || {};
        const targetOpenid = String(newUser.openid || "").trim();
        const targetRole = String(newUser.role || ROLE.ADMIN).trim();
        const targetScopes = normalizeScopes(newUser.scopes);

        assert(targetOpenid, "Missing newUser.openid");
        if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
        if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");

        const exists = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        if (exists.data && exists.data.length) throw new Error("Admin already exists");

        await db.collection("admin_users").add({
          data: {
            openid: targetOpenid,
            role: targetRole,
            scopes: targetScopes,
            status: "active",
            created_at: now(),
            created_by: me.openid
          }
        });

        return { ok: true };
      }

      case "adminDeleteUser": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        assert(targetOpenid, "Missing openid");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).remove();
        return { ok: true };
      }

      case "adminSetStatus": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        const targetStatus = String(data.status || "").trim();
        assert(targetOpenid, "Missing openid");
        if (!(targetStatus === "active" || targetStatus === "disabled")) throw new Error("Invalid status");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).update({
          data: { status: targetStatus }
        });
        return { ok: true };
      }

      case "adminUpdateScopes": {
        const me = requireAdmin(await findMe(openid));
        requireAdminManage(me);

        const targetOpenid = String(data.openid || "").trim();
        assert(targetOpenid, "Missing openid");

        const q = await db.collection("admin_users").where({ openid: targetOpenid }).limit(1).get();
        const target = (q.data && q.data[0]) || null;
        if (!target) throw new Error("User not found");
        if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
        if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

        await db.collection("admin_users").doc(target._id).update({
          data: { scopes: normalizeScopes(data.scopes) }
        });
        return { ok: true };
      }

      // -------------------------
      // Templates: waybill (PDF AcroForm template)
      // -------------------------
      case "waybillTemplateGet": {
        // 1) 读 cloudfunction 内置模板（随部署一起带上）
        const rel = "templates/waybill_template.pdf";
        const abs = path.join(__dirname, rel);

        if (!fs.existsSync(abs)) {
          throw new Error(`Template not found: ${rel}`);
        }

        const buf = fs.readFileSync(abs);

        // 2) 上传到云存储（Cloud Storage）
        // cloudPath 是“云端路径”，不是本地路径
        // 用时间戳避免缓存问题；你也可以改成固定路径以便覆盖更新
        const cloudPath = `templates/waybill_template_v1_${now()}.pdf`;

        const up = await cloud.uploadFile({
          cloudPath,
          fileContent: buf
        });

        const fileID = up.fileID;

        // 3) 给前端一个临时可下载/预览链接（有效期由微信云控制）
        const tmp = await cloud.getTempFileURL({
          fileList: [fileID]
        });

        const tempFileURL =
          tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
            ? tmp.fileList[0].tempFileURL
            : "";

        return {
          ok: true,
          fileID,
          tempFileURL,
          cloudPath
        };
      }

      // -------------------------
      // Waybill: generate PDF (B1: pdf-lib write text)
      // -------------------------
      case "waybillGenerate": {
        const eventId = String((data && (data.eventId || data.id)) || "").trim();
        if (!eventId) throw new Error("Missing eventId");

        const ev = await safeGetOneById("events", eventId);
        if (!ev) throw new Error("Event not found");

        // ✅ allow: event owner OR admin who can manage this role
        let isAllowed = false;

        // owner
        if (String(ev.openid || "") === String(openid || "")) {
          isAllowed = true;
        } else {
          // admin path
          const me = await findMe(openid);
          if (me) {
            const allowedRoles = getAllowedRolesForAdmin(me);
            if (allowedRoles.includes(ev.role)) isAllowed = true;
          }
        }

        if (!isAllowed) throw new Error("Permission denied");

        // ✅ only generate when exit approved
        const st = String(ev.status || "");
        if (st !== "exit_approved") {
          return { ok: true, ready: false, reason: "NOT_APPROVED_YET" };
        }

        // gather data
        const exitForm = ev.exitFormId ? await safeGetOneById("exit_forms", ev.exitFormId) : null;
        const form = (exitForm && exitForm.form) || {};

        const trackingNumber = String(form.waybillNo || form.trackingNumber || "").trim();
        const cargoOutInfo = String(form.cargoOutInfo || form.cargoDesc || "").trim();

        const existing = ev.waybill || {};
        if (existing.fileID) {
          // 重新取 temp URL，避免旧链接过期
          const tmp = await cloud.getTempFileURL({ fileList: [existing.fileID] });
          const tempFileURL =
            tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
              ? tmp.fileList[0].tempFileURL
              : "";

          // 若拿到新 url，就回写一次（可选）
          if (tempFileURL && tempFileURL !== existing.tempFileURL) {
            await db.collection("events").doc(eventId).update({
              data: {
                updated_at: now(),
                "waybill.tempFileURL": tempFileURL
              }
            });
          }

          return {
            ok: true,
            ready: true,
            fileID: existing.fileID,
            cloudPath: existing.cloudPath || "",
            tempFileURL: tempFileURL || existing.tempFileURL || "",
            generated_at: existing.generated_at || 0
          };
        }

        // Create PDF
        const pdfDoc = await PDFDocument.create();
        let page = pdfDoc.addPage([595.28, 841.89]); // A4
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

        const drawLine = (y) => {
          page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1 });
        };

        const newPage = () => {
          page = pdfDoc.addPage([595.28, 841.89]);
          return 800;
        };

        let y = 800;
        page.drawText("Waybill (Generated)", { x: 40, y, size: 18, font });
        y -= 20;
        page.drawText(`Event ID: ${eventId}`, { x: 40, y, size: 10, font });
        y -= 12;
        page.drawText(`Generated At: ${new Date().toISOString()}`, { x: 40, y, size: 10, font });

        y -= 20;
        drawLine(y);
        y -= 18;

        const kv = [
          ["Role", String(ev.role || "")],
          ["Person", String(ev.personName || "")],
          ["Plate", String(ev.plateNumber || "")],
          ["Tracking No", trackingNumber || "-"],
          ["Cargo Out", cargoOutInfo || "-"],
          ["Admin Exit Note", String(ev.exitNote || "") || "-"]
        ];

        kv.forEach(([k, v]) => {
          if (y < 80) y = newPage();
          page.drawText(`${k}:`, { x: 40, y, size: 12, font });
          page.drawText(String(v).slice(0, 120), { x: 160, y, size: 12, font });
          y -= 18;
        });

        const bytes = await pdfDoc.save();
        const buf = Buffer.from(bytes);

        const cloudPath = `generated/waybills/waybill_${eventId}_${now()}.pdf`;
        const up = await cloud.uploadFile({ cloudPath, fileContent: buf });
        const fileID = up.fileID;

        const tmp = await cloud.getTempFileURL({ fileList: [fileID] });
        const tempFileURL =
          tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
            ? tmp.fileList[0].tempFileURL
            : "";

        await db.collection("events").doc(eventId).update({
          data: {
            updated_at: now(),
            waybill: {
              fileID,
              cloudPath,
              tempFileURL,
              generated_at: now()
            }
          }
        });

        await db.collection("event_records").add({
          data: {
            event_id: eventId,
            ts: now(),
            created_at: now(),
            actor: openid,
            action: "waybill_generate",
            msg: "WAYBILL_GENERATE: created"
          }
        });

        return { ok: true, ready: true, fileID, tempFileURL, cloudPath };
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "Unknown error");
    console.error(`[app] action=${action} openid=${openid} error=`, e);
    throw new Error(msg);
  }
};
