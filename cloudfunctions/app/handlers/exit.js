// cloudfunctions/app/handlers/exit.js
const { db: cloudDb, safeGetOneById } = require("../db");
const { validateExitForm } = require("../validators");
const { now, ensureAllowedRole } = require("../utils");

function getStore(db) {
  return db || cloudDb;
}

async function assertOwnedEvent(db, eventId, requesterOpenid, role) {
  const ev = await safeGetOneById(db, "events", eventId);

  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  return ev;
}

async function assertOwnedExitForm(db, exitFormId, requesterOpenid, role) {
  const xf = await safeGetOneById(db, "exit_forms", exitFormId);

  if (!xf || xf.openid !== requesterOpenid || xf.role !== role) {
    throw new Error("Exit form not found");
  }

  return xf;
}

async function writeEventRecord(store, eventId, ts, actor, action, msg) {
  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor,
      action,
      msg
    }
  });
}

async function exitFormSubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const form = payload.form || {};

  if (!eventId) throw new Error("Missing eventId");
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const ev = await assertOwnedEvent(db, eventId, requesterOpenid, role);
  const st = String(ev.status || "");

  if (!(st === "entry_approved" || st === "exit_rejected")) {
    throw new Error("Exit form cannot be edited in current status");
  }

  validateExitForm(role, form);

  const ts = now();
  const record = {
    created_at: ts,
    updated_at: ts,
    openid: requesterOpenid,
    role,
    eventId,
    form
  };

  const r = await store.collection("exit_forms").add({
    data: record
  });

  await store.collection("events").doc(eventId).update({
    data: {
      exitFormId: r._id,
      updated_at: ts
    }
  });

  return {
    ok: true,
    id: r._id
  };
}

async function exitFormGet(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const id = String(payload.id || "").trim();

  if (!id) throw new Error("Missing id");

  const doc = await safeGetOneById(db, "exit_forms", id);

  if (!doc || doc.openid !== requesterOpenid || doc.role !== role) {
    throw new Error("Exit form not found");
  }

  return {
    ok: true,
    exitForm: doc
  };
}

async function eventExitSubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await assertOwnedEvent(db, eventId, requesterOpenid, role);
  const st = String(ev.status || "");

  if (st !== "entry_approved") throw new Error("Exit submit not allowed");

  const ts = now();
  const updateData = {
    status: "exit_pending",
    updated_at: ts
  };

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    await assertOwnedExitForm(db, exitFormId, requesterOpenid, role);

    updateData.exitFormId = exitFormId;
  }

  await store.collection("events").doc(eventId).update({
    data: updateData
  });

  await writeEventRecord(
    store,
    eventId,
    ts,
    requesterOpenid,
    "exit_submit",
    "EXIT_SUBMIT: entry_approved -> exit_pending"
  );

  return {
    ok: true,
    status: "exit_pending"
  };
}

async function eventExitResubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await assertOwnedEvent(db, eventId, requesterOpenid, role);
  const st = String(ev.status || "");

  if (st !== "exit_rejected") throw new Error("Exit resubmit not allowed");

  const ts = now();
  const updateData = {
    status: "exit_pending",
    updated_at: ts
  };

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    await assertOwnedExitForm(db, exitFormId, requesterOpenid, role);

    updateData.exitFormId = exitFormId;
  }

  await store.collection("events").doc(eventId).update({
    data: updateData
  });

  await writeEventRecord(
    store,
    eventId,
    ts,
    requesterOpenid,
    "exit_resubmit",
    "EXIT_RESUBMIT: exit_rejected -> exit_pending"
  );

  return {
    ok: true,
    status: "exit_pending"
  };
}

async function eventExitCancel(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await assertOwnedEvent(db, eventId, requesterOpenid, role);
  const st = String(ev.status || "");

  if (!(st === "exit_pending" || st === "exit_rejected")) {
    throw new Error("Exit cancel not allowed");
  }

  const ts = now();

  await store.collection("events").doc(eventId).update({
    data: {
      status: "entry_approved",
      updated_at: ts
    }
  });

  await writeEventRecord(
    store,
    eventId,
    ts,
    requesterOpenid,
    "exit_cancel",
    `EXIT_CANCEL: ${st} -> entry_approved`
  );

  return {
    ok: true,
    status: "entry_approved"
  };
}

module.exports = {
  exitFormSubmit,
  exitFormGet,
  eventExitSubmit,
  eventExitResubmit,
  eventExitCancel
};