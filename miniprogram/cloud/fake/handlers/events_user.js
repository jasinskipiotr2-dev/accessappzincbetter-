// miniprogram/cloud/fake/handlers/events_user.js
import { DB_CAP } from "../constants";
import { ensureAllowedRole, now, deriveNamePlate } from "../utils";
import { genId } from "../db";

export async function eventsList(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");

  const list = (db.events || [])
    .filter(ev => ev.openid === requesterOpenid && ev.role === role)
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  return { ok: true, events: list };
}

export async function eventGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();
  if (!eventId) throw new Error("Missing eventId");

  const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
  if (!ev) throw new Error("Event not found");

  // ✅ DEMO compatibility patch:
  // If approved timestamps are missing, infer from updated_at as a fallback.
  // This keeps UI meaningful for events created before you added the new fields.
  const st = String(ev.status || "");
  let changed = false;

  if ((st === "entry_approved" || st === "exit_pending" || st === "exit_approved" || st === "exit_rejected") && !ev.entryApprovedAt) {
    ev.entryApprovedAt = Number(ev.updated_at || ev.created_at || now());
    changed = true;
  }

  if ((st === "exit_approved") && !ev.exitApprovedAt) {
    ev.exitApprovedAt = Number(ev.updated_at || now());
    changed = true;
  }

  if (changed) {
    ev.updated_at = now();
    setDb(db);
  }

  return { ok: true, event: ev };
}

export async function eventCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!basicFormId || !safetyAgreementId) {
    throw new Error("Missing basicFormId or safetyAgreementId");
  }

  const bf = (db.basic_forms || []).find(
    x => x._id === basicFormId && x.openid === requesterOpenid && x.role === role
  );
  if (!bf) throw new Error("Basic form not found");

  const saById = (db.safety_agreements || []).find(x => x._id === safetyAgreementId);
  if (!saById) throw new Error("Safety agreement id does not exist");

  if (saById.openid !== requesterOpenid) {
    throw new Error("Safety agreement openid mismatch");
  }
  if (saById.role !== role) {
    throw new Error(`Safety agreement role mismatch: expected ${role}, got ${saById.role}`);
  }

  const np = deriveNamePlate(role, bf.form || {});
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
    summary:
      bf.form && (bf.form.purpose || bf.form.cargoInfo || "")
        ? String(bf.form.purpose || bf.form.cargoInfo || "").slice(0, 40)
        : ""
  };

  db.events = db.events || [];
  db.events.unshift(ev);
  db.events = db.events.slice(0, DB_CAP.events);

  setDb(db);
  return { ok: true, id: ev._id };
}

export async function eventResubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();
  const basicFormId = String((data && data.basicFormId) || "").trim();
  const safetyAgreementId = String((data && data.safetyAgreementId) || "").trim();

  if (!eventId) throw new Error("Missing eventId");
  if (!basicFormId || !safetyAgreementId) throw new Error("Missing basicFormId or safetyAgreementId");

  const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (st !== "entry_rejected") {
    throw new Error("Resubmit is only allowed when entry is rejected");
  }

  const bf = (db.basic_forms || []).find(x => x._id === basicFormId && x.openid === requesterOpenid && x.role === role);
  if (!bf) throw new Error("Basic form not found");

  const sa = (db.safety_agreements || []).find(x => x._id === safetyAgreementId && x.openid === requesterOpenid && x.role === role);
  if (!sa) throw new Error("Safety agreement not found");

  const np = deriveNamePlate(role, bf.form || {});
  ev.personName = np.name;
  ev.plateNumber = np.plate;

  ev.basicFormId = basicFormId;
  ev.safetyAgreementId = safetyAgreementId;
  ev.updated_at = now();
  ev.status = "entry_pending";
  ev.summary = bf.form && (bf.form.purpose || bf.form.cargoInfo || "")
    ? String(bf.form.purpose || bf.form.cargoInfo || "").slice(0, 40)
    : (ev.summary || "");

  setDb(db);
  return { ok: true };
}

export async function eventCancel(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const eventId = String((data && data.eventId) || "").trim();
  if (!eventId) throw new Error("Missing eventId");

  const ev = (db.events || []).find(x => x._id === eventId && x.openid === requesterOpenid && x.role === role);
  if (!ev) throw new Error("Event not found");

  const st = String(ev.status || "");
  if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
    throw new Error("This event cannot be cancelled");
  }

  ev.status = "cancelled";
  ev.updated_at = now();

  setDb(db);
  return { ok: true };
}
