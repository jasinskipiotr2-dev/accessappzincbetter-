// cloudfunctions/app/handlers/events_user.js
const { db: cloudDb, safeGetOneById } = require("../db");
const { now, ensureAllowedRole, deriveNamePlate } = require("../utils");

function getStore(db) {
  return db || cloudDb;
}

function buildSummary(form, fallback = "") {
  const f = form || {};
  const raw = f.purpose || f.cargoInfo || f.visitPurpose || fallback || "";

  return String(raw || "").slice(0, 40);
}

async function eventCreate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!basicFormId || !safetyAgreementId) {
    throw new Error("Missing basicFormId or safetyAgreementId");
  }

  const bf = await safeGetOneById(db, "basic_forms", basicFormId);

  if (!bf || bf.openid !== requesterOpenid || bf.role !== role) {
    throw new Error("Basic form not found");
  }

  const sa = await safeGetOneById(db, "safety_agreements", safetyAgreementId);

  if (!sa) throw new Error("Safety agreement id does not exist");
  if (sa.openid !== requesterOpenid) throw new Error("Safety agreement openid mismatch");
  if (sa.role !== role) throw new Error(`Safety agreement role mismatch: expected ${role}, got ${sa.role}`);

  const t = now();
  const np = deriveNamePlate(role, bf.form || {});
  const summary = buildSummary(bf.form || "");

  const ev = {
    created_at: t,
    updated_at: t,
    openid: requesterOpenid,
    role,
    status: "entry_pending",
    basicFormId,
    safetyAgreementId,
    personName: np.name,
    plateNumber: np.plate,
    summary
  };

  const r = await store.collection("events").add({
    data: ev
  });

  await store.collection("event_records").add({
    data: {
      event_id: r._id,
      ts: t,
      created_at: t,
      actor: requesterOpenid,
      action: "create",
      msg: "Created / submitted"
    }
  });

  return {
    ok: true,
    id: r._id
  };
}

async function eventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");

  const limitRaw = Number((data && data.limit) || 10);
  const cursorRaw = Number((data && data.cursor) || 0);

  const limit = Math.max(1, Math.min(50, Number.isFinite(limitRaw) ? limitRaw : 10));
  const cursor = Math.max(0, Number.isFinite(cursorRaw) ? cursorRaw : 0);
  const limitPlus = limit + 1;

  const res = await store
    .collection("events")
    .where({ openid: requesterOpenid, role })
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

async function eventGet(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);

  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");
  const hasEntry = !!(ev.entryApprovedAt || ev.entry_approved_at);
  const hasExit = !!(ev.exitApprovedAt || ev.exit_approved_at);

  let patch = null;

  if (
    (st === "entry_approved" || st === "exit_pending" || st === "exit_approved" || st === "exit_rejected") &&
    !hasEntry
  ) {
    patch = patch || {};
    patch.entryApprovedAt = Number(ev.updated_at || ev.created_at || now());
  }

  if (st === "exit_approved" && !hasExit) {
    patch = patch || {};
    patch.exitApprovedAt = Number(ev.updated_at || now());
  }

  if (patch) {
    const t = now();

    try {
      await store.collection("events").doc(eventId).update({
        data: {
          ...patch,
          updated_at: t
        }
      });

      Object.assign(ev, patch, { updated_at: t });
    } catch (_) {
      Object.assign(ev, patch);
    }
  }

  return {
    ok: true,
    event: ev
  };
}

async function eventCancel(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);

  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");

  if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
    throw new Error("This event cannot be cancelled");
  }

  const t = now();

  await store.collection("events").doc(eventId).update({
    data: {
      status: "cancelled",
      updated_at: t
    }
  });

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts: t,
      created_at: t,
      actor: requesterOpenid,
      action: "cancel",
      msg: `CANCEL: ${st} -> cancelled`
    }
  });

  return { ok: true };
}

async function eventResubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");
  if (!basicFormId || !safetyAgreementId) throw new Error("Missing basicFormId or safetyAgreementId");

  const ev = await safeGetOneById(db, "events", eventId);

  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");

  if (st !== "entry_rejected") {
    throw new Error("Resubmit is only allowed when entry is rejected");
  }

  const bf = await safeGetOneById(db, "basic_forms", basicFormId);

  if (!bf || bf.openid !== requesterOpenid || bf.role !== role) {
    throw new Error("Basic form not found");
  }

  const sa = await safeGetOneById(db, "safety_agreements", safetyAgreementId);

  if (!sa || sa.openid !== requesterOpenid || sa.role !== role) {
    throw new Error("Safety agreement not found");
  }

  const t = now();
  const np = deriveNamePlate(role, bf.form || {});
  const summary = buildSummary(bf.form || {}, ev.summary || "");

  await store.collection("events").doc(eventId).update({
    data: {
      basicFormId,
      safetyAgreementId,
      personName: np.name,
      plateNumber: np.plate,
      summary,
      status: "entry_pending",
      updated_at: t
    }
  });

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts: t,
      created_at: t,
      actor: requesterOpenid,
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