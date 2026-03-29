// miniprogram/cloud/fake/handlers/exit.js
import { DB_CAP } from "../constants";
import { genId } from "../db";
import { ensureAllowedRole, now } from "../utils";
import { validateExitForm } from "../validators";

export async function exitFormSubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const form = payload.form || {};

  if (!eventId) throw new Error("Missing eventId");
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const ev = (db.events || []).find(
    (x) =>
      x &&
      x._id === eventId &&
      x.openid === requesterOpenid &&
      x.role === role
  );
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (!(st === "entry_approved" || st === "exit_rejected")) {
    throw new Error("Exit form cannot be edited in current status");
  }

  validateExitForm(role, form);

  db.exit_forms = db.exit_forms || [];

  const ts = now();
  const record = {
    _id: genId("xf"),
    created_at: ts,
    updated_at: ts,
    openid: requesterOpenid,
    role,
    eventId,
    form
  };

  db.exit_forms.unshift(record);
  db.exit_forms = db.exit_forms.slice(0, DB_CAP.exit_forms);

  ev.exitFormId = record._id;
  ev.updated_at = ts;

  setDb(db);
  return { ok: true, id: record._id };
}

export async function exitFormGet(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const id = String(payload.id || "").trim();
  if (!id) throw new Error("Missing id");

  const rec = (db.exit_forms || []).find(
    (x) =>
      x &&
      x._id === id &&
      x.openid === requesterOpenid &&
      x.role === role
  );
  if (!rec) throw new Error("Exit form not found");

  return { ok: true, exitForm: rec };
}

export async function eventExitSubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = (db.events || []).find(
    (x) =>
      x &&
      x._id === eventId &&
      x.openid === requesterOpenid &&
      x.role === role
  );
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (st !== "entry_approved") throw new Error("Exit submit not allowed");

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = (db.exit_forms || []).find(
      (x) =>
        x &&
        x._id === exitFormId &&
        x.openid === requesterOpenid &&
        x.role === role
    );
    if (!xf) throw new Error("Exit form not found");

    ev.exitFormId = exitFormId;
  }

  const ts = now();
  ev.status = "exit_pending";
  ev.updated_at = ts;

  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts,
    created_at: ts,
    actor: requesterOpenid,
    action: "exit_submit",
    msg: "EXIT_SUBMIT: entry_approved -> exit_pending"
  });
  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true, status: ev.status };
}

export async function eventExitResubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  const exitFormId = String(payload.exitFormId || "").trim();

  if (!eventId) throw new Error("Missing eventId");

  const ev = (db.events || []).find(
    (x) =>
      x &&
      x._id === eventId &&
      x.openid === requesterOpenid &&
      x.role === role
  );
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (st !== "exit_rejected") throw new Error("Exit resubmit not allowed");

  if (role === "logistics") {
    if (!exitFormId) throw new Error("Missing exitFormId");

    const xf = (db.exit_forms || []).find(
      (x) =>
        x &&
        x._id === exitFormId &&
        x.openid === requesterOpenid &&
        x.role === role
    );
    if (!xf) throw new Error("Exit form not found");

    ev.exitFormId = exitFormId;
  }

  const ts = now();
  ev.status = "exit_pending";
  ev.updated_at = ts;

  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts,
    created_at: ts,
    actor: requesterOpenid,
    action: "exit_resubmit",
    msg: "EXIT_RESUBMIT: exit_rejected -> exit_pending"
  });
  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true, status: ev.status };
}

export async function eventExitCancel(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const eventId = String(payload.eventId || "").trim();
  if (!eventId) throw new Error("Missing eventId");

  const ev = (db.events || []).find(
    (x) =>
      x &&
      x._id === eventId &&
      x.openid === requesterOpenid &&
      x.role === role
  );
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (!(st === "exit_pending" || st === "exit_rejected")) {
    throw new Error("Exit cancel not allowed");
  }

  const ts = now();
  ev.status = "entry_approved";
  ev.updated_at = ts;

  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: genId("er"),
    event_id: eventId,
    ts,
    created_at: ts,
    actor: requesterOpenid,
    action: "exit_cancel",
    msg: `EXIT_CANCEL: ${st} -> entry_approved`
  });
  db.event_records = db.event_records.slice(0, DB_CAP.event_records);

  setDb(db);
  return { ok: true, status: ev.status };
}