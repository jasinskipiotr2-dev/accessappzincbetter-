// cloudfunctions/app/handlers/exit.js
const { db, now } = require("../bootstrap");
const { requireRole } = require("../validators");
const { assert } = require("../utils");
const { safeGetOneById } = require("../db");

async function exitFormSubmit({ openid, data }) {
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

async function exitFormGet({ openid, data }) {
  const role = String(data.role || "").trim();
  const id = String(data.id || "").trim();
  requireRole(role);
  assert(id, "Missing id");

  const doc = await safeGetOneById("exit_forms", id);
  if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Exit form not found");
  return { ok: true, exitForm: doc };
}

async function eventExitSubmit({ openid, data }) {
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

async function eventExitResubmit({ openid, data }) {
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

async function eventExitCancel({ openid, data }) {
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

module.exports = {
  exitFormSubmit,
  exitFormGet,
  eventExitSubmit,
  eventExitResubmit,
  eventExitCancel
};
