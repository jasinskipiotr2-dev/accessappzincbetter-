// miniprogram/cloud/fake/handlers/events_user.js
const { DB_CAP } = require("../constants");
const { genId } = require("../db");
const { ensureAllowedRole, now, deriveNamePlate } = require("../utils");

function getStore(db) {
  return db;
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

function ensurePlannedEntryDate(ev) {
  if (!ev) return false;
  if (ev.plannedEntryDate) return false;

  const plannedEntryDate = readPlannedEntryDate(ev);

  if (!plannedEntryDate) return false;

  ev.plannedEntryDate = plannedEntryDate;
  return true;
}

function isExpiredEntryPending(ev) {
  const st = safeStr(ev && ev.status);
  const plannedEntryDate = readPlannedEntryDate(ev);
  const today = todayDateKey();

  return !!plannedEntryDate &&
    plannedEntryDate < today &&
    (st === "entry_pending" || st === "submitted");
}

function autoCancelExpiredEntryPending(store, ev, actor) {
  if (!ev || !isExpiredEntryPending(ev)) return false;

  const oldStatus = safeStr(ev.status || "entry_pending");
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

function buildSummary(form, fallback = "") {
  const f = form || {};
  const raw = f.purpose || f.cargoInfo || f.visitPurpose || fallback || "";

  return String(raw || "").slice(0, 40);
}

async function eventCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const plannedEntryDate = normalizePlannedEntryDate(data && data.plannedEntryDate);
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!basicFormId || !safetyAgreementId) {
    throw new Error("Missing basicFormId or safetyAgreementId");
  }

  const bf = (store.basic_forms || []).find(
    (x) => x && x._id === basicFormId && x.openid === requesterOpenid && x.role === role
  );

  if (!bf) throw new Error("Basic form not found");

  const saById = (store.safety_agreements || []).find(
    (x) => x && x._id === safetyAgreementId
  );

  if (!saById) throw new Error("Safety agreement id does not exist");
  if (saById.openid !== requesterOpenid) throw new Error("Safety agreement openid mismatch");
  if (saById.role !== role) throw new Error(`Safety agreement role mismatch: expected ${role}, got ${saById.role}`);

  const t = now();
  const np = deriveNamePlate(role, bf.form || {});
  const summary = buildSummary(bf.form || "");

  const ev = {
    _id: genId("ev"),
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

  store.events = store.events || [];
  store.events.unshift(ev);
  store.events = store.events.slice(0, DB_CAP.events);

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: ev._id,
    ts: t,
    created_at: t,
    actor: requesterOpenid,
    action: "create",
    msg: "Created / submitted"
  });
  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  setDb(store);

  return {
    ok: true,
    id: ev._id
  };
}

async function eventsList(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");

  const limitRaw = Number((data && data.limit) || 10);
  const cursorRaw = Number((data && data.cursor) || 0);

  const limit = Math.max(1, Math.min(50, Number.isFinite(limitRaw) ? limitRaw : 10));
  const cursor = Math.max(0, Number.isFinite(cursorRaw) ? cursorRaw : 0);

  let changed = false;

  const all = (store.events || [])
    .filter((ev) => ev && ev.openid === requesterOpenid && ev.role === role)
    .map((ev) => {
      if (ensurePlannedEntryDate(ev)) changed = true;
      if (autoCancelExpiredEntryPending(store, ev, requesterOpenid)) changed = true;
      return ev;
    })
    .sort((a, b) => {
      const ad = readPlannedEntryDate(a);
      const bd = readPlannedEntryDate(b);

      if (ad && bd && ad !== bd) return bd > ad ? 1 : -1;
      if (ad && !bd) return -1;
      if (!ad && bd) return 1;

      return (b.created_at || 0) - (a.created_at || 0);
    });

  if (changed && setDb) {
    setDb(store);
  }

  const events = all.slice(cursor, cursor + limit);
  const nextCursor = cursor + events.length;
  const hasMore = nextCursor < all.length;

  return {
    ok: true,
    events,
    nextCursor,
    hasMore
  };
}

async function eventGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = (store.events || []).find(
    (x) => x && x._id === eventId && x.openid === requesterOpenid && x.role === role
  );

  if (!ev) throw new Error("Event not found");

  let changed = false;

  if (ensurePlannedEntryDate(ev)) changed = true;
  if (autoCancelExpiredEntryPending(store, ev, requesterOpenid)) changed = true;

  const st = String(ev.status || "");
  const hasEntry = !!(ev.entryApprovedAt || ev.entry_approved_at);
  const hasExit = !!(ev.exitApprovedAt || ev.exit_approved_at);

  if (
    (st === "entry_approved" || st === "exit_pending" || st === "exit_approved" || st === "exit_rejected") &&
    !hasEntry
  ) {
    ev.entryApprovedAt = Number(ev.updated_at || ev.created_at || now());
    changed = true;
  }

  if (st === "exit_approved" && !hasExit) {
    ev.exitApprovedAt = Number(ev.updated_at || now());
    changed = true;
  }

  if (changed) {
    ev.updated_at = now();
    setDb(store);
  }

  return {
    ok: true,
    event: ev
  };
}

async function eventCancel(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = (store.events || []).find(
    (x) => x && x._id === eventId && x.openid === requesterOpenid && x.role === role
  );

  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");

  if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
    throw new Error("This event cannot be cancelled");
  }

  const t = now();

  ev.status = "cancelled";
  ev.updated_at = t;

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts: t,
    created_at: t,
    actor: requesterOpenid,
    action: "cancel",
    msg: `CANCEL: ${st} -> cancelled`
  });
  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  setDb(store);

  return { ok: true };
}

async function eventResubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");
  if (!basicFormId || !safetyAgreementId) throw new Error("Missing basicFormId or safetyAgreementId");

  const ev = (store.events || []).find(
    (x) => x && x._id === eventId && x.openid === requesterOpenid && x.role === role
  );

  if (!ev) throw new Error("Event not found");

  if (ensurePlannedEntryDate(ev)) setDb(store);

  const st = String(ev.status || "");

  if (st !== "entry_rejected") {
    throw new Error("Resubmit is only allowed when entry is rejected");
  }

  const plannedEntryDate = readPlannedEntryDate(ev);
  if (plannedEntryDate && plannedEntryDate < todayDateKey()) {
    throw new Error("Entry date has expired");
  }

  const bf = (store.basic_forms || []).find(
    (x) => x && x._id === basicFormId && x.openid === requesterOpenid && x.role === role
  );

  if (!bf) throw new Error("Basic form not found");

  const sa = (store.safety_agreements || []).find(
    (x) => x && x._id === safetyAgreementId && x.openid === requesterOpenid && x.role === role
  );

  if (!sa) throw new Error("Safety agreement not found");

  const t = now();
  const np = deriveNamePlate(role, bf.form || {});
  const summary = buildSummary(bf.form || {}, ev.summary || "");

  ev.basicFormId = basicFormId;
  ev.safetyAgreementId = safetyAgreementId;
  ev.personName = np.name;
  ev.plateNumber = np.plate;
  ev.summary = summary;
  ev.status = "entry_pending";
  ev.updated_at = t;

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts: t,
    created_at: t,
    actor: requesterOpenid,
    action: "resubmit",
    msg: "RESUBMIT: entry_rejected -> entry_pending"
  });
  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  setDb(store);

  return { ok: true };
}

module.exports = {
  eventCreate,
  eventsList,
  eventGet,
  eventCancel,
  eventResubmit
};