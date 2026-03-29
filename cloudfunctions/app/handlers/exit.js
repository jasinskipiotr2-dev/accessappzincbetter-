// cloudfunctions/app/handlers/exit.js
import { db } from "../bootstrap";
import { safeGetOneById } from "../db";
import { requireRole, validateExitForm } from "../validators";
import { now } from "../utils";

export async function exitFormSubmit({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const eventId = String(payload.eventId || "").trim();
  const form = payload.form || {};

  requireRole(role);
  if (!eventId) throw new Error("Missing eventId");
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) {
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
    openid,
    role,
    eventId,
    form
  };

  const r = await db.collection("exit_forms").add({ data: record });

  await db.collection("events").doc(eventId).update({
    data: {
      exitFormId: r._id,
      updated_at: ts
    }
  });

  return { ok: true, id: r._id };
}

export async function exitFormGet({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const id = String(payload.id || "").trim();

  requireRole(role);
  if (!id) throw new Error("Missing id");

  const doc = await safeGetOneById("exit_forms", id);
  if (!doc || doc.openid !== openid || doc.role !== role) {
    throw new Error("Exit form not found");
  }

  return { ok: true, exitForm: doc };
}

export async function eventExitSubmit({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  requireRole(role);
  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) {
    throw new Error("Event not found");
  }
  if (String(ev.status || "") !== "entry_approved") {
    throw new Error("Exit submit not allowed");
  }

  const ts = now();

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = await safeGetOneById("exit_forms", exitFormId);
    if (!xf || xf.openid !== openid || xf.role !== role) {
      throw new Error("Exit form not found");
    }

    await db.collection("events").doc(eventId).update({
      data: {
        exitFormId,
        status: "exit_pending",
        updated_at: ts
      }
    });
  } else {
    await db.collection("events").doc(eventId).update({
      data: {
        status: "exit_pending",
        updated_at: ts
      }
    });
  }

  await db.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: openid,
      action: "exit_submit",
      msg: "EXIT_SUBMIT: entry_approved -> exit_pending"
    }
  });

  return { ok: true, status: "exit_pending" };
}

export async function eventExitResubmit({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  requireRole(role);
  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) {
    throw new Error("Event not found");
  }
  if (String(ev.status || "") !== "exit_rejected") {
    throw new Error("Exit resubmit not allowed");
  }

  const ts = now();

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = await safeGetOneById("exit_forms", exitFormId);
    if (!xf || xf.openid !== openid || xf.role !== role) {
      throw new Error("Exit form not found");
    }

    await db.collection("events").doc(eventId).update({
      data: {
        exitFormId,
        status: "exit_pending",
        updated_at: ts
      }
    });
  } else {
    await db.collection("events").doc(eventId).update({
      data: {
        status: "exit_pending",
        updated_at: ts
      }
    });
  }

  await db.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: openid,
      action: "exit_resubmit",
      msg: "EXIT_RESUBMIT: exit_rejected -> exit_pending"
    }
  });

  return { ok: true, status: "exit_pending" };
}

export async function eventExitCancel({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const eventId = String(payload.eventId || "").trim();

  requireRole(role);
  if (!eventId) throw new Error("Missing eventId");

  const ev = await safeGetOneById("events", eventId);
  if (!ev || ev.openid !== openid || ev.role !== role) {
    throw new Error("Event not found");
  }

  const st = String(ev.status || "");
  if (!(st === "exit_pending" || st === "exit_rejected")) {
    throw new Error("Exit cancel not allowed");
  }

  const ts = now();

  await db.collection("events").doc(eventId).update({
    data: {
      status: "entry_approved",
      updated_at: ts
    }
  });

  await db.collection("event_records").add({
    data: {
      event_id: eventId,
      ts,
      created_at: ts,
      actor: openid,
      action: "exit_cancel",
      msg: `EXIT_CANCEL: ${st} -> entry_approved`
    }
  });

  return { ok: true, status: "entry_approved" };
}