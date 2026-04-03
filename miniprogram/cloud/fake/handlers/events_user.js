// miniprogram/cloud/fake/handlers/events_user.js
const { DB_CAP } = require("../constants");
const { genId } = require("../db");
const { ensureAllowedRole, now, deriveNamePlate } = require("../utils");

function getStore(db) {
  return db;
}

async function eventCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!basicFormId || !safetyAgreementId) {
    throw new Error("Missing basicFormId or safetyAgreementId");
  }

  const bf = (store.basic_forms || []).find(
    (x) => x && x._id === basicFormId && x.openid === requesterOpenid && x.role === role
  );
  if (!bf) throw new Error("Basic form not found");

  const saById = (store.safety_agreements || []).find((x) => x && x._id === safetyAgreementId);
  if (!saById) throw new Error("Safety agreement id does not exist");
  if (saById.openid !== requesterOpenid) throw new Error("Safety agreement openid mismatch");
  if (saById.role !== role) {
    throw new Error(`Safety agreement role mismatch: expected ${role}, got ${saById.role}`);
  }

  const np = deriveNamePlate(role, bf.form || {});
  const summary =
    bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
      ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
      : "";

  const ev = {
    _id: genId("ev"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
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
    ts: ev.created_at,
    created_at: ev.created_at,
    actor: requesterOpenid,
    action: "create",
    msg: "Created / submitted"
  });
  store.event_records = store.event_records.slice(0, DB_CAP.event_records);

  setDb(store);
  return { ok: true, id: ev._id };
}

async function eventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");

  const limitRaw = Number((data && data.limit) || 10);
  const cursorRaw = Number((data && data.cursor) || 0);

  const limit = Math.max(1, Math.min(50, Number.isFinite(limitRaw) ? limitRaw : 10));
  const cursor = Math.max(0, Number.isFinite(cursorRaw) ? cursorRaw : 0);

  const all = (store.events || [])
    .filter((ev) => ev && ev.openid === requesterOpenid && ev.role === role)
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  const slice = all.slice(cursor, cursor + limit);
  const nextCursor = cursor + slice.length;
  const hasMore = nextCursor < all.length;

  return {
    ok: true,
    events: slice,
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

  const st = String(ev.status || "");
  const hasEntry = !!(ev.entryApprovedAt || ev.entry_approved_at);
  const hasExit = !!(ev.exitApprovedAt || ev.exit_approved_at);

  let changed = false;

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

  return { ok: true, event: ev };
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

  ev.status = "cancelled";
  ev.updated_at = now();

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts: now(),
    created_at: now(),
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

  const st = String(ev.status || "");
  if (st !== "entry_rejected") {
    throw new Error("Resubmit is only allowed when entry is rejected");
  }

  const bf = (store.basic_forms || []).find(
    (x) => x && x._id === basicFormId && x.openid === requesterOpenid && x.role === role
  );
  if (!bf) throw new Error("Basic form not found");

  const sa = (store.safety_agreements || []).find(
    (x) => x && x._id === safetyAgreementId && x.openid === requesterOpenid && x.role === role
  );
  if (!sa) throw new Error("Safety agreement not found");

  const np = deriveNamePlate(role, bf.form || {});
  const summary =
    bf.form && (bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "")
      ? String(bf.form.purpose || bf.form.cargoInfo || bf.form.visitPurpose || "").slice(0, 40)
      : ev.summary || "";

  ev.basicFormId = basicFormId;
  ev.safetyAgreementId = safetyAgreementId;
  ev.personName = np.name;
  ev.plateNumber = np.plate;
  ev.summary = summary;
  ev.status = "entry_pending";
  ev.updated_at = now();

  store.event_records = store.event_records || [];
  store.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts: now(),
    created_at: now(),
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