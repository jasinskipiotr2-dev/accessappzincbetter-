// cloudfunctions/app/handlers/exit.js
const { db: cloudDb, safeGetOneById } = require("../db");
const { validateExitForm } = require("../validators");
const { now, ensureAllowedRole } = require("../utils");

function getStore(db) {
  return db || cloudDb;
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

  const ev = await safeGetOneById(db, "events", eventId);
  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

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

  const r = await store.collection("exit_forms").add({ data: record });

  await store.collection("events").doc(eventId).update({
    data: {
      exitFormId: r._id,
      updated_at: ts
    }
  });

  return { ok: true, id: r._id };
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

  return { ok: true, exitForm: doc };
}

async function eventExitSubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);
  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");
  if (st !== "entry_approved") throw new Error("Exit submit not allowed");

  const ts = now();

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = await safeGetOneById(db, "exit_forms", exitFormId);
    if (!xf || xf.openid !== requesterOpenid || xf.role !== role) {
      throw new Error("Exit form not found");
    }

    await store.collection("events").doc(eventId).update({
      data: {
        exitFormId,
        status: "exit_pending",
        updated_at: ts
      }
    });
  } else {
    await store.collection("events").doc(eventId).update({
      data: {
        status: "exit_pending",
        updated_at: ts
      }
    });
  }

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: requesterOpenid,
      action: "exit_submit",
      msg: "EXIT_SUBMIT: entry_approved -> exit_pending"
    }
  });

  return { ok: true, status: "exit_pending" };
}

async function eventExitResubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);
  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");
  if (st !== "exit_rejected") throw new Error("Exit resubmit not allowed");

  const ts = now();

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = await safeGetOneById(db, "exit_forms", exitFormId);
    if (!xf || xf.openid !== requesterOpenid || xf.role !== role) {
      throw new Error("Exit form not found");
    }

    await store.collection("events").doc(eventId).update({
      data: {
        exitFormId,
        status: "exit_pending",
        updated_at: ts
      }
    });
  } else {
    await store.collection("events").doc(eventId).update({
      data: {
        status: "exit_pending",
        updated_at: ts
      }
    });
  }

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: requesterOpenid,
      action: "exit_resubmit",
      msg: "EXIT_RESUBMIT: exit_rejected -> exit_pending"
    }
  });

  return { ok: true, status: "exit_pending" };
}

async function eventExitCancel(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById(db, "events", eventId);
  if (!ev || ev.openid !== requesterOpenid || ev.role !== role) {
    throw new Error("Event not found");
  }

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

  await store.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: requesterOpenid,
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