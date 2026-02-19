// cloudfunctions/app/handlers/events_user.js
const { db, now } = require("../bootstrap");
const { requireRole } = require("../validators");
const { assert, deriveNamePlate } = require("../utils");
const { safeGetOneById } = require("../db");

async function eventCreate({ openid, data }) {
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

async function eventsList({ openid, data }) {
  const role = String((data && data.role) || "").trim();
  requireRole(role);

  // pagination params (offset-based)
  const limitRaw = Number((data && data.limit) || 10);
  const cursorRaw = Number((data && data.cursor) || 0);

  const limit = Math.max(1, Math.min(50, Number.isFinite(limitRaw) ? limitRaw : 10));
  const cursor = Math.max(0, Number.isFinite(cursorRaw) ? cursorRaw : 0);

  // fetch one extra to know if hasMore (avoid extra count query)
  const limitPlus = limit + 1;

  const res = await db
    .collection("events")
    .where({ openid, role })
    .orderBy("created_at", "desc")
    .skip(cursor)
    .limit(limitPlus)
    .get();

  const rows = (res && res.data) ? res.data : [];
  const hasMore = rows.length > limit;
  const events = hasMore ? rows.slice(0, limit) : rows;

  const nextCursor = cursor + events.length;

  return {
    ok: true,
    events,
    hasMore,
    nextCursor
  };
}

async function eventGet({ openid, data }) {
  const role = String(data.role || "").trim();
  const eventId = String(data.eventId || "").trim();
  requireRole(role);
  assert(eventId, "Missing eventId");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

  // ✅ Compatibility patch (same spirit as fake):
  // If approved timestamps are missing, infer from updated_at / created_at.
  // This keeps UI meaningful for old events created before you added these fields.
  const st = String(ev.status || "");
  const hasEntry = !!(ev.entryApprovedAt || ev.entry_approved_at);
  const hasExit = !!(ev.exitApprovedAt || ev.exit_approved_at);

  let patch = null;

  // Entry-approved-ish states: entry_approved / exit_pending / exit_approved / exit_rejected
  if (
    (st === "entry_approved" || st === "exit_pending" || st === "exit_approved" || st === "exit_rejected") &&
    !hasEntry
  ) {
    patch = patch || {};
    patch.entryApprovedAt = Number(ev.updated_at || ev.created_at || now());
  }

  // Exit approved
  if (st === "exit_approved" && !hasExit) {
    patch = patch || {};
    patch.exitApprovedAt = Number(ev.updated_at || now());
  }

  // Optional: persist back so next time you don't need fallback.
  if (patch) {
    try {
      await db.collection("events").doc(eventId).update({
        data: { ...patch, updated_at: now() }
      });
      Object.assign(ev, patch, { updated_at: now() });
    } catch (e) {
      Object.assign(ev, patch);
    }
  }

  return { ok: true, event: ev };
}

async function eventCancel({ openid, data }) {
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

async function eventResubmit({ openid, data }) {
  const role = String(data.role || "").trim();
  const eventId = String(data.eventId || "").trim();
  const basicFormId = String(data.basicFormId || "").trim();
  const safetyAgreementId = String(data.safetyAgreementId || "").trim();

  requireRole(role);
  assert(eventId, "Missing eventId");
  assert(basicFormId && safetyAgreementId, "Missing basicFormId or safetyAgreementId");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (st !== "entry_rejected") {
    throw new Error("Resubmit is only allowed when entry is rejected");
  }

  const bf = await safeGetOneById("basic_forms", basicFormId);
  if (!bf || bf.openid !== openid || bf.role !== role) throw new Error("Basic form not found");

  const sa = await safeGetOneById("safety_agreements", safetyAgreementId);
  if (!sa || sa.openid !== openid || sa.role !== role) throw new Error("Safety agreement not found");

  const np = deriveNamePlate(role, bf.form || {});
  const summary =
    bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
      ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
      : ev.summary || "";

  await db.collection("events").doc(eventId).update({
    data: {
      basicFormId,
      safetyAgreementId,
      personName: np.name,
      plateNumber: np.plate,
      summary,
      status: "entry_pending",
      updated_at: now()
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

module.exports = {
  eventCreate,
  eventsList,
  eventGet,
  eventCancel,
  eventResubmit
};
