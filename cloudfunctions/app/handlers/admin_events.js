// cloudfunctions/app/handlers/admin_events.js
const { db, now } = require("../bootstrap");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");
const { safeGetOneById, safeCountEventsBy, findMe } = require("../db");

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

function matchByQ({ ev, basicForm, q }) {
  const qq = normLower(q);
  if (!qq) return true;

  const bfForm = (basicForm && basicForm.form) || {};
  const bfName = safeTrim(bfForm.name);
  const bfPhone = safeTrim(bfForm.phone);
  const bfPlate = pickPlateFromBasicForm(bfForm);

  const evId = safeTrim(ev && (ev._id || ev.id));
  const evName = safeTrim(ev && (ev.personName || ev.denorm_name));
  const evPlate = safeTrim(ev && (ev.plateNumber || ev.denorm_plate || ev.plate));

  const hay = normLower(
    [evId, bfName, bfPhone, bfPlate, evName, evPlate].filter(Boolean).join(" | ")
  );

  return hay.includes(qq);
}

async function adminEventsList({ openid, data }) {
  const me = requireAdmin(await findMe(openid));

  const payload = data || {};
  const tab = String(payload.tab || payload.statusGroup || "pending");
  const limit = Math.min(30, Math.max(1, Number(payload.limit || 10)));
  const cursor = Math.max(0, Number(payload.cursor || 0));

  const startTime = payload.startTime ? Number(payload.startTime) : null;
  const endTime = payload.endTime ? Number(payload.endTime) : null;

  // ✅ NEW: keyword query
  const q = safeTrim(payload.q || "");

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
  const res = await db.collection("events").orderBy("created_at", "desc").limit(500).get();

  let list = (res.data || [])
    .filter((ev) => allowedRoles.includes(ev.role))
    .filter((ev) => statusSet.includes(String(ev.status || "entry_pending")));

  if (startTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) >= startTime);
  if (endTime !== null) list = list.filter((ev) => Number(ev.created_at || 0) <= endTime);

  // 保持穩定排序
  list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  // ✅ NEW: q filter (needs basic_forms)
  if (q) {
    // 只抓本次 list 會用到的 basicFormId，避免掃整張表
    const bfIds = Array.from(
      new Set(list.map((ev) => safeTrim(ev.basicFormId)).filter(Boolean))
    );

    const bfById = new Map();
    if (bfIds.length > 0) {
      // ⚠️ 小程序云数据库 where 的 in 限制：通常一次最多 10/20（跟环境有关）
      // 所以这里用分批查询，保持兼容性
      const BATCH = 20;
      for (let i = 0; i < bfIds.length; i += BATCH) {
        const chunk = bfIds.slice(i, i + BATCH);
        try {
          const r = await db.collection("basic_forms").where({ _id: db.command.in(chunk) }).get();
          (r.data || []).forEach((bf) => {
            if (bf && bf._id) bfById.set(String(bf._id), bf);
          });
        } catch (e) {
          // 如果 in 不可用（某些环境），退化成逐笔 safeGetOneById
          for (const id of chunk) {
            try {
              const bf = await safeGetOneById("basic_forms", id);
              if (bf && bf._id) bfById.set(String(bf._id), bf);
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

async function adminEventGetDetail({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const allowedRoles = getAllowedRolesForAdmin(me);

  const ev = await safeGetOneById("events", id);
  if (!ev) return { ok: true, event: null };

  if (!allowedRoles.includes(ev.role)) throw new Error("Permission denied");

  const basicForm = ev.basicFormId ? await safeGetOneById("basic_forms", ev.basicFormId) : null;
  const safetyAgreement = ev.safetyAgreementId
    ? await safeGetOneById("safety_agreements", ev.safetyAgreementId)
    : null;
  const exitForm = ev.exitFormId ? await safeGetOneById("exit_forms", ev.exitFormId) : null;

  const adminMeta = {
    reviewedBy: ev.reviewed_by || "",
    reviewNote: ev.review_note || "",
    violationCount: Number(ev.violation_count || 0),
    hasRecord: !!ev.has_record
  };

  const totalByUser = await safeCountEventsBy({ openid: ev.openid });
  const totalByPlate = ev.plateNumber ? await safeCountEventsBy({ plateNumber: ev.plateNumber }) : 0;

  // rejectedCount（简化：取回近 500 笔同 user 再统计）
  let rejectedCount = 0;
  try {
    const r = await db.collection("events").where({ openid: ev.openid }).limit(500).get();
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
        .sort((a, b) => (a.ts || 0) - (a.ts || 0));
    }
  } catch (e) {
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

async function adminEventReview({ openid, data }) {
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

  const isExit = st === "exit_pending";
  const role = String(ev.role || "");
  const isSupplierOrVisitor = role === "supplier" || role === "visitor";

  // ✅ ONLY require note when approving EXIT for supplier/visitor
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

  // Build update payload
  const updateData = {
    status: nextStatus,
    updated_at: tnow,
    reviewed_by: openid
  };

  // ✅ save exit note only in exit flow AND when provided
  let writeNoteRecord = false;
  if (isExit && noteInput) {
    updateData.exitNote = noteInput;
    if (String(ev.exitNote || "") !== noteInput) writeNoteRecord = true;
  }

  // ✅ IMPORTANT: write approved timestamps on approve
  if (act === "approve") {
    if (!isExit) {
      if (!ev.entryApprovedAt && !ev.entry_approved_at) {
        updateData.entryApprovedAt = tnow;
      }
    } else {
      if (!ev.exitApprovedAt && !ev.exit_approved_at) {
        updateData.exitApprovedAt = tnow;
      }
      if (!ev.entryApprovedAt && !ev.entry_approved_at) {
        updateData.entryApprovedAt = Number(ev.updated_at || ev.created_at || tnow);
      }
    }
  }

  await db.collection("events").doc(id).update({ data: updateData });

  // ✅ optional record for note updates
  if (isExit && writeNoteRecord) {
    await db.collection("event_records").add({
      data: {
        event_id: id,
        ts: tnow,
        created_at: tnow,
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
      ts: tnow,
      created_at: tnow,
      actor: openid,
      action: act,
      msg: `${act.toUpperCase()}: ${st} -> ${nextStatus}`
    }
  });

  return { ok: true, status: nextStatus };
}

module.exports = {
  adminEventsList,
  adminEventGetDetail,
  adminEventReview
};
