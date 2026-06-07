// cloudfunctions/app/handlers/events_user.js
const { db: cloudDb, safeGetOneById } = require("../db");
const { now, ensureAllowedRole, deriveNamePlate } = require("../utils");

function getStore(db) {
  return db || cloudDb;
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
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

function isDateKey(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
}

function normalizePlannedEntryDate(v) {
  const s = safeStr(v);
  const today = todayDateKey();

  if (!s) return today;
  if (!isDateKey(s)) throw new Error("Invalid plannedEntryDate");
  if (s < today) throw new Error("plannedEntryDate cannot be earlier than today");

  return s;
}

function readPlannedEntryDate(ev) {
  const direct = safeStr(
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
  const st = safeStr(ev && ev.status);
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

  const eventId = String(ev._id || "").trim();
  if (!eventId) return withPlannedEntryDateFallback(ev);

  const oldStatus = String(ev.status || "entry_pending");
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

function buildSummary(form, fallback = "") {
  const f = form || {};
  const raw = f.purpose || f.cargoInfo || f.visitPurpose || fallback || "";

  return String(raw || "").slice(0, 40);
}

async function eventCreate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const plannedEntryDate = normalizePlannedEntryDate(data && data.plannedEntryDate);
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
    plannedEntryDate,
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
  const selected = hasMore ? rows.slice(0, limit) : rows;

  const events = [];
  for (const row of selected) {
    events.push(await autoCancelExpiredEntryPending(store, row, requesterOpenid));
  }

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

  let ev = await safeGetOneById(db, "events", eventId);

  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  ev = await autoCancelExpiredEntryPending(store, ev, requesterOpenid);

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
    event: withPlannedEntryDateFallback(ev)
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

  const plannedEntryDate = readPlannedEntryDate(ev);
  if (plannedEntryDate && plannedEntryDate < todayDateKey()) {
    throw new Error("Entry date has expired");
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